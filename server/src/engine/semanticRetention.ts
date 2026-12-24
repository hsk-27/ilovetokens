import { extractProtectedElements } from './protection.js';
import type { MissingRetentionItem, RetentionReport } from '../types.js';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'to', 'of', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that', 'these', 'those',
  'it', 'as', 'at', 'by', 'from', 'please', 'kindly', 'really', 'just', 'very', 'could',
  'would', 'should', 'thank', 'thanks', 'advance', 'hope', 'well', 'order', 'fact', 'due',
]);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsToken(haystackLower: string, item: string): boolean {
  const norm = item.toLowerCase().trim();
  if (!norm) return true;
  if (/^[a-z0-9_]+$/.test(norm)) {
    return new RegExp(`\\b${escapeRegex(norm)}\\b`, 'i').test(haystackLower);
  }
  return haystackLower.includes(norm);
}

function findSnippet(text: string, term: string): string {
  const idx = text.toLowerCase().indexOf(term.toLowerCase());
  if (idx === -1) return term;
  const start = Math.max(0, idx - 26);
  const end = Math.min(text.length, idx + term.length + 34);
  return (start > 0 ? '…' : '') + text.slice(start, end).replace(/\s+/g, ' ').trim() + (end < text.length ? '…' : '');
}

function lexicalSet(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[a-z0-9_]{3,}/g) ?? []).filter((w) => !STOPWORDS.has(w)),
  );
}

/**
 * Evaluates whether optimization preserved critical instructions, constraints,
 * numbers, output formats, code identifiers, and negation polarity.
 */
export function evaluateSemanticRetention(
  originalPrompt: string,
  optimizedPrompt: string,
): RetentionReport {
  const orig = extractProtectedElements(originalPrompt);
  const optLower = optimizedPrompt.toLowerCase();
  const missingItems: MissingRetentionItem[] = [];
  const warnings: string[] = [];

  const checkCategory = (
    items: string[],
    category: MissingRetentionItem['category'],
    severity: MissingRetentionItem['severity'],
    label: string,
  ): { kept: number; total: number; score: number } => {
    if (items.length === 0) return { kept: 0, total: 0, score: 100 };
    let kept = 0;
    for (const item of items) {
      if (containsToken(optLower, item)) {
        kept++;
      } else {
        missingItems.push({
          category,
          severity,
          value: item,
          context: findSnippet(originalPrompt, item),
          message: `Missing ${label}: "${item}"`,
        });
      }
    }
    return { kept, total: items.length, score: Math.round((kept / items.length) * 100) };
  };

  const constraints = checkCategory(orig.constraints, 'constraint', 'high', 'constraint keyword');
  const numbers = checkCategory(orig.numbers, 'number', 'high', 'number/threshold');
  const formats = checkCategory(orig.formats, 'format', 'high', 'output format spec');
  const codeIds = checkCategory(orig.codeIdentifiers, 'code_identifier', 'medium', 'code identifier');
  const negations = checkCategory(orig.negations, 'negation', 'high', 'negation/polarity marker');

  // Content word coverage
  const origWords = lexicalSet(originalPrompt);
  const optWords = lexicalSet(optimizedPrompt);
  let covered = 0;
  for (const w of origWords) {
    if (optWords.has(w)) covered++;
  }
  const lexicalCoverage =
    origWords.size === 0 ? 100 : Math.min(100, Math.round((covered / origWords.size) * 100));

  // Detect changed meaning / structural anomalies
  if (orig.codeBlockRanges.length > 0) {
    const optFences = (optimizedPrompt.match(/```/g) ?? []).length;
    const origFences = (originalPrompt.match(/```/g) ?? []).length;
    if (optFences < origFences) {
      warnings.push('One or more fenced code blocks were removed or altered.');
    }
  }

  if (negations.total > 0 && negations.kept < negations.total) {
    warnings.push(
      `Negation polarity changed: ${negations.total - negations.kept} negation marker(s) missing — verify constraints weren't inverted.`,
    );
  }

  if (numbers.total > 0 && numbers.kept < numbers.total) {
    warnings.push(
      `${numbers.total - numbers.kept} numeric literal(s) or threshold(s) were dropped.`,
    );
  }

  if (formats.total > 0 && formats.kept < formats.total) {
    warnings.push(
      `${formats.total - formats.kept} output format directive(s) are no longer present.`,
    );
  }

  const ratio = optimizedPrompt.length / Math.max(1, originalPrompt.length);
  if (ratio < 0.25 && originalPrompt.length > 150) {
    warnings.push('Aggressive compression removed >75% of characters — manually inspect meaning.');
  }

  // Weighted composite retention score (prioritizes hard constraints, numbers, formats, negations)
  const weights: Array<{ score: number; weight: number }> = [
    { score: constraints.score, weight: orig.constraints.length > 0 ? 0.26 : 0.05 },
    { score: numbers.score, weight: orig.numbers.length > 0 ? 0.22 : 0.05 },
    { score: formats.score, weight: orig.formats.length > 0 ? 0.18 : 0.05 },
    { score: codeIds.score, weight: orig.codeIdentifiers.length > 0 ? 0.12 : 0.05 },
    { score: negations.score, weight: orig.negations.length > 0 ? 0.12 : 0.05 },
    { score: lexicalCoverage, weight: 0.18 },
  ];
  const weightSum = weights.reduce((acc, w) => acc + w.weight, 0);
  const rawScore = weights.reduce((acc, w) => acc + w.score * w.weight, 0) / weightSum;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  const status: RetentionReport['status'] =
    score >= 85 && missingItems.filter((m) => m.severity === 'high').length === 0
      ? 'pass'
      : score >= 68
        ? 'warning'
        : 'fail';

  const summary =
    status === 'pass'
      ? `Strong semantic retention (${score}/100). Critical constraints, numbers, and formats are intact.`
      : status === 'warning'
        ? `Moderate retention (${score}/100). Review ${missingItems.length} flagged item(s) before shipping.`
        : `Low retention (${score}/100). Important instructions or polarity markers were lost.`;

  return {
    score,
    status,
    subscores: {
      constraints: constraints.score,
      numbers: numbers.score,
      formats: formats.score,
      codeIdentifiers: codeIds.score,
      negations: negations.score,
      lexicalCoverage,
    },
    totals: {
      constraints: { original: constraints.total, kept: constraints.kept },
      numbers: { original: numbers.total, kept: numbers.kept },
      formats: { original: formats.total, kept: formats.kept },
      codeIdentifiers: { original: codeIds.total, kept: codeIds.kept },
      negations: { original: negations.total, kept: negations.kept },
    },
    missingItems: missingItems.slice(0, 24),
    warnings,
    summary,
  };
}
