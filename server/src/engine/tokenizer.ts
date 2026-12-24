import type { TokenCountResult } from '../types.js';

/**
 * Deterministic BPE-inspired token estimator.
 * Always clearly labeled as `source: 'estimated'` — never presented as provider-confirmed.
 */
export function estimateTokens(text: string): TokenCountResult {
  if (!text) {
    return {
      count: 0,
      source: 'estimated',
      method: 'ilovetokens-bpe-heuristic-v1',
      breakdown: {
        words: 0,
        codeTokens: 0,
        numbers: 0,
        punctuation: 0,
        whitespaceOverhead: 0,
        chars: 0,
        lines: 0,
      },
    };
  }

  let words = 0;
  let codeTokens = 0;
  let numbers = 0;
  let punctuation = 0;
  let total = 0;

  // Extract fenced code blocks to apply slightly higher token density (camelCase, symbols)
  const codeBlockRegex = /```[\s\S]*?```/g;
  const segments: Array<{ text: string; isCode: boolean }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), isCode: false });
    }
    segments.push({ text: match[0], isCode: true });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), isCode: false });
  }

  for (const seg of segments) {
    // Split into words, numbers, punctuation clusters, or non-ASCII runs
    const matches = seg.text.match(/[A-Za-z]+|\d+|[^\x00-\x7F]+|[^\sA-Za-z\d]/g) ?? [];
    for (const chunk of matches) {
      if (/^\d+$/.test(chunk)) {
        // LLMs typically tokenize 1–3 digits per token
        const tok = Math.max(1, Math.ceil(chunk.length / 2.6));
        numbers += tok;
        total += tok;
      } else if (/^[A-Za-z]+$/.test(chunk)) {
        let tok: number;
        if (chunk.length <= 4) {
          tok = 1;
        } else if (seg.isCode) {
          // camelCase / PascalCase splits more frequently
          const humps = chunk.match(/[A-Z]?[a-z]+|[A-Z]+/g) ?? [chunk];
          tok = humps.reduce((acc, h) => acc + Math.max(1, Math.ceil(h.length / 5.2)), 0);
        } else {
          // English words average ~1.3 tokens for longer words
          tok = Math.max(1, Math.ceil(chunk.length / 4.8));
          if (chunk.length >= 11) tok = Math.ceil(chunk.length / 4.2);
        }
        if (seg.isCode) {
          codeTokens += tok;
        } else {
          words += tok;
        }
        total += tok;
      } else if (/^[^\x00-\x7F]+$/.test(chunk)) {
        const tok = Math.max(1, Math.ceil(chunk.length * 1.15));
        words += tok;
        total += tok;
      } else {
        punctuation += seg.isCode ? 0.85 : 0.72;
        total += seg.isCode ? 0.85 : 0.72;
      }
    }
  }

  // Indentation & newline overhead (multiple spaces / blank lines still consume tokens)
  const newlines = (text.match(/\n/g) ?? []).length;
  const multiSpaceRuns = (text.match(/ {2,}/g) ?? []).reduce(
    (acc, run) => acc + Math.floor(run.length / 4),
    0,
  );
  const whitespaceOverhead = Math.round((newlines * 0.45 + multiSpaceRuns * 0.55) * 10) / 10;
  total += whitespaceOverhead;

  const finalCount = Math.max(1, Math.round(total));
  return {
    count: finalCount,
    source: 'estimated',
    method: 'ilovetokens-bpe-heuristic-v1',
    breakdown: {
      words: Math.round(words),
      codeTokens: Math.round(codeTokens),
      numbers: Math.round(numbers),
      punctuation: Math.round(punctuation),
      whitespaceOverhead: Math.round(whitespaceOverhead),
      chars: text.length,
      lines: text.split('\n').length,
    },
  };
}
