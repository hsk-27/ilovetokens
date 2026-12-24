import type { DiffHighlight } from '../types.js';

interface DetectedExample {
  index: number;
  start: number;
  end: number;
  text: string;
  label: string;
  tokenSet: Set<string>;
  infoDensity: number;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'to', 'of', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that', 'these', 'those',
  'it', 'as', 'at', 'by', 'from', 'input', 'output', 'example', 'user', 'assistant',
]);

function tokenizeForSimilarity(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9_]+/g) ?? []).filter(
    (t) => t.length > 1 && !STOPWORDS.has(t),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter++;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Computes structural similarity using normalized template shape (ignores literal words/numbers).
 */
function structuralSimilarity(a: string, b: string): number {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\b\d+\b/g, 'NUM')
      .replace(/"[^"]*"/g, 'STR')
      .replace(/\s+/g, ' ')
      .trim();
  const na = new Set(norm(a).split(' ').filter((w) => w.length > 1));
  const nb = new Set(norm(b).split(' ').filter((w) => w.length > 1));
  return jaccard(na, nb);
}

function detectExampleBlocks(text: string): DetectedExample[] {
  const patterns: RegExp[] = [
    // Example 1: ... (until next Example or double blank line / header)
    /(?:^|\n)((?:###?\s*)?Example\s*\d+\s*[:\-][\s\S]*?)(?=(?:\n(?:###?\s*)?Example\s*\d+\s*[:\-]|\n#{1,3}\s+[A-Z]|\n\n[A-Z][^\n:]{0,40}:|$))/gi,
    // <example>...</example>
    /(<example[\s\S]*?<\/example>)/gi,
    // Input: ... Output: ...
    /(?:^|\n)(Input\s*:[\s\S]*?Output\s*:[^\n]*(?:\n(?!(?:Input\s*:|#{1,3}\s|Note:|Task:|Rules?:|Constraints?:))[^\n]+)*)/gi,
    // User: ... Assistant: ...
    /(?:^|\n)(User\s*:[\s\S]*?Assistant\s*:[^\n]*(?:\n(?!(?:User\s*:|#{1,3}\s|Note:|Task:|Rules?:|Constraints?:))[^\n]+)*)/gi,
    // Q: ... A: ...
    /(?:^|\n)(Q\s*:[\s\S]*?A\s*:[^\n]*(?:\n(?!(?:Q\s*:|#{1,3}\s|Note:|Task:|Rules?:|Constraints?:))[^\n]+)*)/gi,
  ];

  let best: DetectedExample[] = [];

  for (const pattern of patterns) {
    const found: DetectedExample[] = [];
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(text)) !== null) {
      const rawBlock = m[1];
      const offsetInMatch = m[0].indexOf(rawBlock);
      const start = m.index + offsetInMatch;
      const end = start + rawBlock.length;
      const tokens = tokenizeForSimilarity(rawBlock);
      const uniqueTokens = new Set(tokens);
      const infoDensity =
        tokens.length > 0 ? (uniqueTokens.size / tokens.length) * Math.log2(uniqueTokens.size + 2) : 0;
      const firstLine = rawBlock.split('\n')[0].trim().slice(0, 48);
      found.push({
        index: found.length,
        start,
        end,
        text: rawBlock,
        label: firstLine || `Example ${found.length + 1}`,
        tokenSet: uniqueTokens,
        infoDensity,
      });
    }
    if (found.length >= 2 && found.length > best.length) {
      best = found;
    }
  }

  return best;
}

export interface FewShotPruneResult {
  text: string;
  totalExamples: number;
  keptExamples: number;
  prunedExamples: number;
  highlights: DiffHighlight[];
  details: Array<{
    label: string;
    kept: boolean;
    reason: string;
    infoDensity: number;
    maxSimilarity: number;
  }>;
}

export function applyFewShotPruning(
  input: string,
  maxExamples = 2,
  similarityThreshold = 0.45,
): FewShotPruneResult {
  const examples = detectExampleBlocks(input);
  if (examples.length <= 1) {
    return {
      text: input,
      totalExamples: examples.length,
      keptExamples: examples.length,
      prunedExamples: 0,
      highlights: [],
      details: [],
    };
  }

  // Always preserve at least 1 highest-density example
  const targetMax = Math.max(1, maxExamples);
  const keptIndices = new Set<number>();
  const details: FewShotPruneResult['details'] = [];

  // Rank candidates by info density descending (preferring richer & first canonical example)
  const ranked = [...examples].sort((a, b) => {
    const scoreA = a.infoDensity + (a.index === 0 ? 0.15 : 0);
    const scoreB = b.infoDensity + (b.index === 0 ? 0.15 : 0);
    return scoreB - scoreA;
  });

  const decisionMap = new Map<number, { kept: boolean; reason: string; maxSim: number }>();

  for (const ex of ranked) {
    if (keptIndices.size === 0) {
      keptIndices.add(ex.index);
      decisionMap.set(ex.index, {
        kept: true,
        reason: 'Highest information density anchor example',
        maxSim: 0,
      });
      continue;
    }

    let maxSim = 0;
    for (const kIdx of keptIndices) {
      const other = examples[kIdx];
      const lexSim = jaccard(ex.tokenSet, other.tokenSet);
      const structSim = structuralSimilarity(ex.text, other.text);
      // Favor semantic/lexical diversity so examples sharing the same output schema
      // but covering different classes/inputs are preserved.
      const combined = lexSim * 0.78 + structSim * 0.22;
      if (combined > maxSim) maxSim = combined;
    }

    if (keptIndices.size >= targetMax) {
      decisionMap.set(ex.index, {
        kept: false,
        reason: `Exceeded max few-shot budget (${targetMax})`,
        maxSim: Math.round(maxSim * 100) / 100,
      });
    } else if (maxSim >= similarityThreshold) {
      decisionMap.set(ex.index, {
        kept: false,
        reason: `Redundant with kept example (similarity ${Math.round(maxSim * 100)}%)`,
        maxSim: Math.round(maxSim * 100) / 100,
      });
    } else {
      keptIndices.add(ex.index);
      decisionMap.set(ex.index, {
        kept: true,
        reason: `Adds diversity (max similarity ${Math.round(maxSim * 100)}%)`,
        maxSim: Math.round(maxSim * 100) / 100,
      });
    }
  }

  // Only rewrite if at least one example was pruned
  const prunedCount = examples.length - keptIndices.size;
  for (const ex of examples) {
    const dec = decisionMap.get(ex.index)!;
    details.push({
      label: ex.label,
      kept: dec.kept,
      reason: dec.reason,
      infoDensity: Math.round(ex.infoDensity * 100) / 100,
      maxSimilarity: dec.maxSim,
    });
  }

  if (prunedCount === 0) {
    return {
      text: input,
      totalExamples: examples.length,
      keptExamples: keptIndices.size,
      prunedExamples: 0,
      highlights: [],
      details,
    };
  }

  // Remove pruned spans from end to start
  const toRemove = examples
    .filter((ex) => !keptIndices.has(ex.index))
    .sort((a, b) => b.start - a.start);

  let output = input;
  const highlights: DiffHighlight[] = [];

  for (const ex of toRemove) {
    const before = output.slice(0, ex.start);
    const after = output.slice(ex.end);
    output = before.replace(/\n{2,}$/, '\n') + after.replace(/^\n{2,}/, '\n');
    const dec = decisionMap.get(ex.index)!;
    highlights.push({
      kind: 'removed',
      original: ex.text.trim().slice(0, 140) + (ex.text.length > 140 ? '…' : ''),
      replacement: '',
      reason: dec.reason,
      start: ex.start,
      end: ex.end,
    });
  }

  output = output.replace(/\n{3,}/g, '\n\n').trim();

  return {
    text: output,
    totalExamples: examples.length,
    keptExamples: keptIndices.size,
    prunedExamples: prunedCount,
    highlights: highlights.reverse(),
    details,
  };
}
