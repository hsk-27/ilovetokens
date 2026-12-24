export interface Range {
  start: number;
  end: number;
}

export interface ProtectedElements {
  codeBlockRanges: Range[];
  inlineCodeRanges: Range[];
  quotedRanges: Range[];
  protectedForTrie: Range[];
  constraints: string[];
  numbers: string[];
  formats: string[];
  codeIdentifiers: string[];
  negations: string[];
}

const CONSTRAINT_KEYWORDS =
  /\b(must|never|always|required|mandatory|shall|strictly|exactly|only|forbid|forbidden|prohibited|do not|don't|cannot|can't|without|at least|at most|no more than|no fewer than|minimum|maximum|max|min|limit|ensure|guarantee|verify|avoid)\b/gi;

const FORMAT_KEYWORDS =
  /\b(json|yaml|yml|xml|csv|tsv|sql|markdown|html|schema|array|object|table|bullet|bullets|numbered list|key-value|plain text|strict json|valid json|rfc\s*\d+|iso[-\s]?\d+|snake_case|camelCase|pascalcase|uuid)\b/gi;

const NEGATION_WORDS =
  /\b(not|never|no|none|nothing|neither|nor|without|don't|do not|doesn't|didn't|won't|wouldn't|shouldn't|couldn't|can't|cannot|mustn't|must not|avoid|exclude|except|unless|omit|skip|prevent|forbid)\b/gi;

export function findCodeBlockRanges(text: string): Range[] {
  const ranges: Range[] = [];
  const regex = /```[\s\S]*?```/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length });
  }
  return ranges;
}

export function findInlineCodeRanges(text: string, codeBlockRanges: Range[]): Range[] {
  const ranges: Range[] = [];
  const regex = /`[^`\n]+`/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const insideBlock = codeBlockRanges.some((r) => m!.index >= r.start && m!.index < r.end);
    if (!insideBlock) {
      ranges.push({ start: m.index, end: m.index + m[0].length });
    }
  }
  return ranges;
}

export function findQuotedRanges(text: string, excludeRanges: Range[]): Range[] {
  const ranges: Range[] = [];
  const regex = /"[^"\n]{2,140}"/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const inside = excludeRanges.some((r) => m!.index >= r.start && m!.index < r.end);
    if (!inside) {
      ranges.push({ start: m.index, end: m.index + m[0].length });
    }
  }
  return ranges;
}

function uniqueLowerPreserve(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export function extractProtectedElements(text: string): ProtectedElements {
  const codeBlockRanges = findCodeBlockRanges(text);
  const inlineCodeRanges = findInlineCodeRanges(text, codeBlockRanges);
  const quotedRanges = findQuotedRanges(text, [...codeBlockRanges, ...inlineCodeRanges]);

  // Also protect URLs & JSON-like key specs from Trie
  const urlRanges: Range[] = [];
  const urlRegex = /https?:\/\/[^\s)]+/g;
  let m: RegExpExecArray | null;
  while ((m = urlRegex.exec(text)) !== null) {
    urlRanges.push({ start: m.index, end: m.index + m[0].length });
  }

  const protectedForTrie: Range[] = [
    ...codeBlockRanges,
    ...inlineCodeRanges,
    ...quotedRanges,
    ...urlRanges,
  ];

  // Constraints: unique normalized imperative words + short context clause
  const constraintMatches = text.match(CONSTRAINT_KEYWORDS) ?? [];
  const constraints = uniqueLowerPreserve(constraintMatches).slice(0, 24);

  // Numbers with optional units/symbols/versions (ignore single bullet numbers like "1.")
  const numberRegex =
    /(?:<=|>=|<|>|~|\$)?\b\d+(?:[.,]\d+)*(?:%|ms|s|sec|min|hr|hrs|h|KB|MB|GB|TB|px|em|rem|tok|tokens|k|M|x|USD|EUR)?\b/g;
  const rawNumbers: string[] = [];
  while ((m = numberRegex.exec(text)) !== null) {
    const before = text.slice(Math.max(0, m.index - 3), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 2);
    // Ignore markdown numbered list prefix like "\n1. " or "Example 1:"
    if (/(?:^|\n)\s*$/.test(before) && /^\.\s/.test(after)) continue;
    if (/example\s*$/i.test(text.slice(Math.max(0, m.index - 9), m.index))) continue;
    rawNumbers.push(m[0]);
  }
  const numbers = uniqueLowerPreserve(rawNumbers).slice(0, 30);

  // Output format cues
  const formatMatches = text.match(FORMAT_KEYWORDS) ?? [];
  // Also catch explicit JSON keys like "summary": or `"status"`
  const keyMatches = (text.match(/"[a-zA-Z_][a-zA-Z0-9_]{1,28}"\s*:/g) ?? []).map((k) =>
    k.replace(/:\s*$/, ''),
  );
  const formats = uniqueLowerPreserve([...formatMatches, ...keyMatches]).slice(0, 24);

  // Code identifiers (backticked, camelCase, snake_case, CLI flags, function calls)
  const idCandidates: string[] = [];
  const backtickIds = text.match(/`([A-Za-z_$][A-Za-z0-9_$.-]{1,40})`/g) ?? [];
  for (const b of backtickIds) {
    idCandidates.push(b.slice(1, -1));
  }
  const snakeIds = text.match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g) ?? [];
  const camelIds = text.match(/\b[a-z]+[A-Z][A-Za-z0-9]*\b/g) ?? [];
  const flagIds = text.match(/--[a-z][a-z0-9-]+/g) ?? [];
  idCandidates.push(...snakeIds, ...camelIds, ...flagIds);
  const codeIdentifiers = uniqueLowerPreserve(idCandidates).slice(0, 24);

  // Negations (critical for semantic polarity)
  const negationMatches = text.match(NEGATION_WORDS) ?? [];
  const negations = uniqueLowerPreserve(negationMatches).slice(0, 20);

  return {
    codeBlockRanges,
    inlineCodeRanges,
    quotedRanges,
    protectedForTrie,
    constraints,
    numbers,
    formats,
    codeIdentifiers,
    negations,
  };
}

export function isCriticalText(text: string): { isCritical: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (/\b(must|never|always|required|mandatory|shall|strictly|do not|don't|cannot|forbid|prohibited|exactly)\b/i.test(text)) {
    reasons.push('Hard constraint');
  }
  if (/\b(json|yaml|xml|csv|sql|markdown|schema|output format|return format|response format|format:)\b/i.test(text)) {
    reasons.push('Output format');
  }
  if (/```[\s\S]*```/.test(text)) {
    reasons.push('Code block');
  }
  if (/(?:<=|>=|<|>)\s*\d|\b\d+(?:\.\d+)?%|\$\d+|\b\d+(?:ms|KB|MB|GB|tokens?)\b/i.test(text)) {
    reasons.push('Numeric threshold');
  }
  if (/\b(error|security|auth|token|api key|deadline|timeout|retry|limit|budget)\b/i.test(text)) {
    reasons.push('Operational rule');
  }
  return {
    isCritical: reasons.length > 0,
    reasons,
  };
}
