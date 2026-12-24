import { useMemo } from 'react';

interface DiffToken {
  type: 'equal' | 'removed' | 'added';
  text: string;
}

/**
 * Simple word-level LCS diff suitable for prompts up to a few thousand words.
 */
function computeWordDiff(original: string, optimized: string): DiffToken[] {
  const splitTokens = (s: string) => s.match(/\s+|\S+/g) ?? [];
  const a = splitTokens(original);
  const b = splitTokens(optimized);

  // Guard very large prompts with a line-level fallback
  if (a.length * b.length > 350_000) {
    const la = original.split('\n');
    const lb = new Set(optimized.split('\n'));
    const out: DiffToken[] = [];
    for (const line of la) {
      out.push({ type: lb.has(line) ? 'equal' : 'removed', text: line + '\n' });
    }
    return out;
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'equal', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      result.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) result.push({ type: 'removed', text: a[i++] });
  while (j < n) result.push({ type: 'added', text: b[j++] });

  // Merge adjacent equal runs
  const merged: DiffToken[] = [];
  for (const tok of result) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === tok.type) {
      prev.text += tok.text;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}

export function DiffView({ original, optimized }: { original: string; optimized: string }) {
  const tokens = useMemo(() => computeWordDiff(original, optimized), [original, optimized]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-200 ring-1 ring-rose-300" />
          Removed / pruned
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-200 ring-1 ring-emerald-300" />
          Replaced / compacted
        </span>
      </div>
      <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-200 bg-slate-50/70 p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-slate-800">
        {tokens.map((tok, idx) => {
          if (tok.type === 'removed') {
            return (
              <mark
                key={idx}
                className="rounded bg-rose-100 px-0.5 text-rose-800 line-through decoration-rose-400"
              >
                {tok.text}
              </mark>
            );
          }
          if (tok.type === 'added') {
            return (
              <mark key={idx} className="rounded bg-emerald-100 px-0.5 font-medium text-emerald-900">
                {tok.text}
              </mark>
            );
          }
          return <span key={idx}>{tok.text}</span>;
        })}
      </div>
    </div>
  );
}
