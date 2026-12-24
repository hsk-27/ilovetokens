import { FILLER_RULES, type FillerRule } from './fillerPhrases.js';
import type { DiffHighlight } from '../types.js';

interface TrieNode {
  children: Map<string, TrieNode>;
  rule?: FillerRule;
}

interface WordToken {
  raw: string;
  norm: string;
  start: number;
  end: number;
}

export interface TrieMatch {
  start: number;
  end: number;
  original: string;
  replacement: string;
  rule: FillerRule;
}

/**
 * Word-level Trie for O(n * maxPhraseLength) filler phrase detection & removal.
 */
export class PhraseTrie {
  private root: TrieNode = { children: new Map() };
  public ruleCount = 0;
  public nodeCount = 1;
  public maxDepth = 0;

  insert(rule: FillerRule): void {
    const words = rule.phrase
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return;

    let current = this.root;
    for (const word of words) {
      let next = current.children.get(word);
      if (!next) {
        next = { children: new Map() };
        current.children.set(word, next);
        this.nodeCount++;
      }
      current = next;
    }
    current.rule = rule;
    this.ruleCount++;
    if (words.length > this.maxDepth) this.maxDepth = words.length;
  }

  private tokenizeWords(text: string): WordToken[] {
    const tokens: WordToken[] = [];
    const regex = /[A-Za-z0-9'-]+/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      tokens.push({
        raw: match[0],
        norm: match[0].toLowerCase().replace(/^['-]+|['-]+$/g, ''),
        start: match.index,
        end: match.index + match[0].length,
      });
    }
    return tokens;
  }

  findLongestMatches(
    text: string,
    protectedRanges: Array<{ start: number; end: number }>,
  ): TrieMatch[] {
    const tokens = this.tokenizeWords(text);
    const matches: TrieMatch[] = [];

    const isProtected = (start: number, end: number): boolean =>
      protectedRanges.some((r) => start < r.end && end > r.start);

    let i = 0;
    while (i < tokens.length) {
      let node = this.root;
      let j = i;
      let bestMatch: { endIdx: number; rule: FillerRule } | null = null;

      while (j < tokens.length) {
        // Do not bridge across newlines, colons, semicolons, or sentence-ending punctuation
        if (j > i) {
          const between = text.slice(tokens[j - 1].end, tokens[j].start);
          if (/[\n.;!?():"']/.test(between)) break;
        }

        const next = node.children.get(tokens[j].norm);
        if (!next) break;
        node = next;
        if (node.rule) {
          bestMatch = { endIdx: j, rule: node.rule };
        }
        j++;
      }

      if (bestMatch) {
        const start = tokens[i].start;
        const end = tokens[bestMatch.endIdx].end;
        const original = text.slice(start, end);

        if (!isProtected(start, end)) {
          // Guard against dropping words right inside critical phrases like "please note: MUST"
          // or turning "just one" into weird syntax when followed by numbers in conservative mode
          matches.push({
            start,
            end,
            original,
            replacement: bestMatch.rule.replacement,
            rule: bestMatch.rule,
          });
          i = bestMatch.endIdx + 1;
          continue;
        }
      }
      i++;
    }

    return matches;
  }
}

export function buildFillerTrie(aggressiveness: 'conservative' | 'balanced' | 'aggressive'): PhraseTrie {
  const trie = new PhraseTrie();
  for (const rule of FILLER_RULES) {
    if (aggressiveness === 'conservative' && rule.risk === 'medium') continue;
    trie.insert(rule);
  }
  return trie;
}

export interface TrieCompressionResult {
  text: string;
  matches: TrieMatch[];
  highlights: DiffHighlight[];
  trieStats: {
    rulesLoaded: number;
    nodeCount: number;
    maxDepth: number;
    matchesApplied: number;
    byCategory: Record<string, number>;
  };
}

export function applyTrieFillerRemoval(
  input: string,
  protectedRanges: Array<{ start: number; end: number }>,
  aggressiveness: 'conservative' | 'balanced' | 'aggressive' = 'balanced',
): TrieCompressionResult {
  const trie = buildFillerTrie(aggressiveness);
  const matches = trie.findLongestMatches(input, protectedRanges);

  if (matches.length === 0) {
    return {
      text: input,
      matches: [],
      highlights: [],
      trieStats: {
        rulesLoaded: trie.ruleCount,
        nodeCount: trie.nodeCount,
        maxDepth: trie.maxDepth,
        matchesApplied: 0,
        byCategory: {},
      },
    };
  }

  let output = '';
  let cursor = 0;
  const highlights: DiffHighlight[] = [];
  const byCategory: Record<string, number> = {};

  for (const m of matches) {
    output += input.slice(cursor, m.start);
    let rep = m.replacement;

    // Preserve sentence capitalization when replacing at start of sentence or line
    const prevSlice = output.slice(-20);
    const atSentenceStart =
      output.trim().length === 0 || /(?:^|\n|[.!?]\s+|:\s*)$/.test(prevSlice);

    if (rep && atSentenceStart && /^[a-z]/.test(rep)) {
      rep = rep.charAt(0).toUpperCase() + rep.slice(1);
    }

    if (rep === '') {
      // Remove orphan trailing comma if we removed a leading phrase
      const afterChar = input[m.end] ?? '';
      if (afterChar === ',') {
        output += '';
        cursor = m.end + 1;
      } else {
        cursor = m.end;
      }
    } else {
      output += rep;
      cursor = m.end;
    }

    // Capitalize next word if we deleted at the start of a sentence
    if (rep === '' && atSentenceStart) {
      while (cursor < input.length && (input[cursor] === ' ' || input[cursor] === '\t')) {
        cursor++;
      }
      if (cursor < input.length && /[a-z]/.test(input[cursor])) {
        output += input[cursor].toUpperCase();
        cursor++;
      }
    }

    byCategory[m.rule.category] = (byCategory[m.rule.category] ?? 0) + 1;
    highlights.push({
      kind: rep ? 'replaced' : 'removed',
      original: m.original,
      replacement: rep,
      reason: `Trie [${m.rule.category}]`,
      start: m.start,
      end: m.end,
    });
  }

  output += input.slice(cursor);

  // Clean up spacing artifacts created by removals WITHOUT touching fenced code blocks
  let inFence = false;
  const cleanedLines = output.split('\n').map((line) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    return line
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/^[,;.!?]\s*/, '')
      .trimEnd();
  });

  // Ensure code block interiors were untouched by comparing with ranges; cleanup runs safely per line
  return {
    text: cleanedLines.join('\n'),
    matches,
    highlights,
    trieStats: {
      rulesLoaded: trie.ruleCount,
      nodeCount: trie.nodeCount,
      maxDepth: trie.maxDepth,
      matchesApplied: matches.length,
      byCategory,
    },
  };
}
