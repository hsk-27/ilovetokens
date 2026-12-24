import type { OverrideAction, SentenceEdge, SentenceGraph, SentenceNode, SentenceRole } from '../types.js';
import { estimateTokens } from './tokenizer.js';
import { isCriticalText } from './protection.js';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'where', 'while',
  'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'about', 'into', 'from', 'as',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'should', 'could', 'can', 'may', 'might',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their', 'you',
  'your', 'we', 'our', 'i', 'me', 'my', 'he', 'she', 'his', 'her', 'so', 'very',
  'just', 'also', 'too', 'more', 'most', 'some', 'any', 'all', 'each', 'no', 'not',
  'please', 'kindly', 'really', 'actually', 'basically', 'note',
]);

interface RawSegment {
  text: string;
  startChar: number;
  endChar: number;
  isCodeBlock: boolean;
}

/**
 * Splits a prompt into atomic sentence/block segments while keeping fenced code blocks intact.
 */
export function splitIntoSentences(text: string): RawSegment[] {
  const segments: RawSegment[] = [];
  const fenceRegex = /```[\s\S]*?```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushProseChunk = (chunk: string, baseOffset: number) => {
    const lines = chunk.split('\n');
    let lineOffset = baseOffset;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.length > 0) {
        // Keep headers, bullets, key:value specs as single segments; split longer prose paragraphs into sentences
        const isHeaderOrBullet =
          /^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|[A-Z][A-Za-z\s]{1,24}:\s)/.test(trimmed);

        if (isHeaderOrBullet || trimmed.length <= 110) {
          const leading = line.indexOf(trimmed);
          segments.push({
            text: trimmed,
            startChar: lineOffset + leading,
            endChar: lineOffset + leading + trimmed.length,
            isCodeBlock: false,
          });
        } else {
          // Sentence boundary split on . ! ? followed by whitespace and uppercase/quote
          const sentRegex = /[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g;
          let sm: RegExpExecArray | null;
          while ((sm = sentRegex.exec(line)) !== null) {
            const st = sm[0].trim();
            if (!st) continue;
            const localStart = sm.index + sm[0].indexOf(st);
            segments.push({
              text: st,
              startChar: lineOffset + localStart,
              endChar: lineOffset + localStart + st.length,
              isCodeBlock: false,
            });
          }
        }
      }
      lineOffset += line.length + 1;
    }
  };

  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushProseChunk(text.slice(lastIndex, match.index), lastIndex);
    }
    segments.push({
      text: match[0],
      startChar: match.index,
      endChar: match.index + match[0].length,
      isCodeBlock: true,
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    pushProseChunk(text.slice(lastIndex), lastIndex);
  }

  return segments;
}

function tokenizeTerms(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9_]+/g) ?? []).filter(
    (w) => w.length > 2 && !STOPWORDS.has(w),
  );
}

function classifyRole(text: string, isCodeBlock: boolean): SentenceRole {
  if (isCodeBlock) return 'code';
  if (/\b(must|never|always|required|mandatory|do not|don't|cannot|forbid|prohibited|strictly|at least|at most|maximum|minimum)\b/i.test(text)) {
    return 'constraint';
  }
  if (/\b(json|yaml|xml|csv|markdown|schema|output format|return only|format:|table|response format)\b/i.test(text)) {
    return 'format';
  }
  if (/^(?:example\s*\d*|input:|output:|user:|assistant:|q:|a:)|<example/i.test(text)) {
    return 'example';
  }
  const hasTaskVerb =
    /\b(you are|act as|task:|goal:|objective:|analyze|summarize|generate|write|extract|review|classify|translate|compare|build|create|list|explain|return|provide|output|check|verify|include|exclude|keep|use|identify|find|audit|inspect|format|rank|score|convert|parse)\b/i.test(
      text,
    );
  if (
    /^(?:thank you|thanks in advance|i hope you|i would really appreciate|feel free to|as you may already know|needless to say|just to be clear|with that being said)/i.test(
      text,
    ) ||
    (!hasTaskVerb && text.length < 40 && /\b(please|kindly|thanks|thank you|hope|great)\b/i.test(text))
  ) {
    return 'filler';
  }
  if (
    /^(?:you are|act as|task:|goal:|objective:|analyze|summarize|generate|write|extract|review|classify|translate|compare|build|create|list|explain|return|provide)\b/i.test(
      text,
    )
  ) {
    return 'instruction';
  }
  return 'context';
}

export function buildSentenceGraph(
  text: string,
  manualOverrides: Record<string, OverrideAction> = {},
  aggressiveness: 'conservative' | 'balanced' | 'aggressive' = 'balanced',
): SentenceGraph {
  const segments = splitIntoSentences(text);
  const n = segments.length;
  const dampingFactor = 0.85;
  const edgeThreshold = 0.08;

  if (n === 0) {
    return {
      nodes: [],
      edges: [],
      iterations: 0,
      dampingFactor,
      threshold: edgeThreshold,
    };
  }

  // Compute TF-IDF vectors for every segment
  const docTokens = segments.map((s) => tokenizeTerms(s.text));
  const df = new Map<string, number>();
  for (const tokens of docTokens) {
    const uniq = new Set(tokens);
    for (const term of uniq) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const vectors: Array<Map<string, number>> = docTokens.map((tokens) => {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const vec = new Map<string, number>();
    for (const [term, count] of tf.entries()) {
      const idf = Math.log((n + 1) / ((df.get(term) ?? 0) + 1)) + 1;
      vec.set(term, (count / Math.max(1, tokens.length)) * idf);
    }
    return vec;
  });

  const norms = vectors.map((vec) => {
    let sum = 0;
    for (const v of vec.values()) sum += v * v;
    return Math.sqrt(sum);
  });

  // Build weighted undirected similarity graph
  const adj: Array<Array<{ to: number; weight: number }>> = Array.from({ length: n }, () => []);
  const edges: SentenceEdge[] = [];

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let dot = 0;
      const shared: string[] = [];
      if (norms[i] > 0 && norms[j] > 0) {
        for (const [term, valI] of vectors[i].entries()) {
          const valJ = vectors[j].get(term);
          if (valJ !== undefined) {
            dot += valI * valJ;
            shared.push(term);
          }
        }
      }
      let cosine = norms[i] > 0 && norms[j] > 0 ? dot / (norms[i] * norms[j]) : 0;

      // Subtle positional adjacency bonus to capture discourse continuity
      if (j === i + 1 && cosine > 0) {
        cosine = Math.min(1, cosine + 0.05);
      }

      if (cosine >= edgeThreshold && shared.length > 0) {
        const rounded = Math.round(cosine * 1000) / 1000;
        adj[i].push({ to: j, weight: rounded });
        adj[j].push({ to: i, weight: rounded });
        edges.push({
          source: `s-${i}`,
          target: `s-${j}`,
          weight: rounded,
          sharedTerms: shared.slice(0, 5),
        });
      }
    }
  }

  // PageRank power iteration
  let ranks = Array<number>(n).fill(1 / n);
  const weightSums = adj.map((neighbors) => neighbors.reduce((acc, e) => acc + e.weight, 0));
  let iterations = 0;
  const maxIter = 100;
  const epsilon = 1e-5;

  for (let iter = 0; iter < maxIter; iter++) {
    iterations++;
    const next = Array<number>(n).fill((1 - dampingFactor) / n);
    let danglingMass = 0;
    for (let i = 0; i < n; i++) {
      if (weightSums[i] === 0) danglingMass += ranks[i];
    }
    const danglingShare = (dampingFactor * danglingMass) / n;
    for (let i = 0; i < n; i++) next[i] += danglingShare;

    for (let i = 0; i < n; i++) {
      if (weightSums[i] === 0) continue;
      for (const edge of adj[i]) {
        next[edge.to] += dampingFactor * ranks[i] * (edge.weight / weightSums[i]);
      }
    }

    let delta = 0;
    for (let i = 0; i < n; i++) delta += Math.abs(next[i] - ranks[i]);
    ranks = next;
    if (delta < epsilon) break;
  }

  // Normalize scores 0..1 while adding a small structural boost for instructions/constraints/formats
  const roles = segments.map((s) => classifyRole(s.text, s.isCodeBlock));
  const boosted = ranks.map((r, i) => {
    const role = roles[i];
    const crit = isCriticalText(segments[i].text);
    let mult = 1;
    if (role === 'constraint' || role === 'format') mult = 1.45;
    else if (role === 'instruction' || role === 'code') mult = 1.25;
    else if (role === 'filler') mult = 0.45;
    if (crit.isCritical) mult = Math.max(mult, 1.35);
    return r * mult;
  });

  const maxRank = Math.max(...boosted, 1e-6);
  const minRank = Math.min(...boosted, 0);
  const span = Math.max(maxRank - minRank, 1e-6);

  const pruneThreshold =
    aggressiveness === 'conservative' ? 0.16 : aggressiveness === 'balanced' ? 0.28 : 0.4;

  const nodes: SentenceNode[] = segments.map((seg, i) => {
    const id = `s-${i}`;
    const role = roles[i];
    const crit = isCriticalText(seg.text);
    const normalizedScore = Math.round(((boosted[i] - minRank) / span) * 100) / 100;
    const isFiller = role === 'filler';

    let recommendedAction: 'keep' | 'compress' | 'prune' = 'keep';
    if (isFiller && !crit.isCritical) {
      recommendedAction = 'prune';
    } else if (!crit.isCritical && role === 'context' && normalizedScore < pruneThreshold) {
      recommendedAction = 'prune';
    } else if (!crit.isCritical && role !== 'code' && normalizedScore < pruneThreshold + 0.16) {
      recommendedAction = 'compress';
    }

    const override: OverrideAction = manualOverrides[id] ?? 'auto';
    const included =
      override === 'keep' ? true : override === 'remove' ? false : recommendedAction !== 'prune';

    return {
      id,
      index: i,
      text: seg.text,
      tokens: estimateTokens(seg.text).count,
      score: n === 1 ? 1 : normalizedScore,
      rawScore: Math.round(ranks[i] * 10000) / 10000,
      role,
      isCritical: crit.isCritical,
      criticalReasons: crit.reasons,
      recommendedAction,
      override,
      included,
      degree: adj[i].length,
      startChar: seg.startChar,
      endChar: seg.endChar,
    };
  });

  return {
    nodes,
    edges,
    iterations,
    dampingFactor,
    threshold: edgeThreshold,
  };
}

export function applyTextRankPruning(
  text: string,
  graph: SentenceGraph,
  onlyAuto = true,
): { text: string; removedNodes: SentenceNode[]; keptNodes: SentenceNode[] } {
  const removedNodes: SentenceNode[] = [];
  const keptNodes: SentenceNode[] = [];

  for (const node of graph.nodes) {
    const shouldInclude = onlyAuto
      ? node.override === 'keep' || (node.override === 'auto' && node.recommendedAction !== 'prune')
      : node.included;
    if (shouldInclude) {
      keptNodes.push(node);
    } else {
      removedNodes.push(node);
    }
  }

  if (removedNodes.length === 0 || keptNodes.length === 0) {
    return { text, removedNodes: [], keptNodes: graph.nodes };
  }

  // Reconstruct preserving paragraph breaks loosely where original text had blank lines
  const parts: string[] = [];
  for (let i = 0; i < keptNodes.length; i++) {
    const curr = keptNodes[i];
    if (i > 0) {
      const prev = keptNodes[i - 1];
      const gap = text.slice(prev.endChar, curr.startChar);
      if (/\n\s*\n/.test(gap) || curr.role === 'code' || prev.role === 'code' || /^#{1,6}\s/.test(curr.text)) {
        parts.push('\n\n');
      } else if (gap.includes('\n')) {
        parts.push('\n');
      } else {
        parts.push(' ');
      }
    }
    parts.push(curr.text);
  }

  return {
    text: parts.join('').replace(/\n{3,}/g, '\n\n').trim(),
    removedNodes,
    keptNodes,
  };
}
