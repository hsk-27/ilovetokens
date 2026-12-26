import { useMemo, useState } from 'react';
import { Columns2, Rows3 } from 'lucide-react';

interface DiffToken {
  type: 'equal' | 'removed' | 'added';
  text: string;
}

/**
 * Word-level LCS diff with line-level fallback for very large prompts.
 */
function computeWordDiff(original: string, optimized: string): DiffToken[] {
  const splitTokens = (s: string) => s.match(/\s+|\S+/g) ?? [];
  const a = splitTokens(original);
  const b = splitTokens(optimized);

  if (a.length * b.length > 350_000) {
    const la = original.split('\n');
    const lb = new Set(optimized.split('\n'));
    return la.map((line) => ({ type: lb.has(line) ? 'equal' : 'removed', text: line + '\n' }));
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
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

  const merged: DiffToken[] = [];
  for (const tok of result) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === tok.type) prev.text += tok.text;
    else merged.push({ ...tok });
  }
  return merged;
}

export function DiffView({ original, optimized }: { original: string; optimized: string }) {
  const [viewMode, setViewMode] = useState<'inline' | 'split'>('inline');
  const tokens = useMemo(() => computeWordDiff(original, optimized), [original, optimized]);

  const counts = useMemo(() => {
    let removedWords = 0;
    let addedWords = 0;
    for (const tok of tokens) {
      const wc = (tok.text.match(/\S+/g) ?? []).length;
      if (tok.type === 'removed') removedWords += wc;
      if (tok.type === 'added') addedWords += wc;
    }
    return { removedWords, addedWords };
  }, [tokens]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm border border-danger-line bg-danger-soft"
            />
            <span className="font-mono font-semibold text-danger">-{counts.removedWords}</span>{' '}
            removed words
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm border border-accent-line bg-accent-soft"
            />
            <span className="font-mono font-semibold text-accent">+{counts.addedWords}</span>{' '}
            replaced words
          </span>
        </div>

        <div
          role="group"
          aria-label="Diff display mode"
          className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'inline'}
            onClick={() => setViewMode('inline')}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'inline'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Rows3 aria-hidden="true" className="h-3.5 w-3.5" />
            Inline
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'split'}
            onClick={() => setViewMode('split')}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'split'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Columns2 aria-hidden="true" className="h-3.5 w-3.5" />
            Split
          </button>
        </div>
      </div>

      {viewMode === 'inline' ? (
        <div className="max-h-[440px] overflow-auto rounded-lg border border-line bg-surface-subtle p-4 font-mono text-[12.5px] leading-[1.7] whitespace-pre-wrap text-ink">
          {tokens.map((tok, idx) => {
            if (tok.type === 'removed') {
              return (
                <del
                  key={idx}
                  className="rounded-xs bg-danger-soft px-0.5 text-danger line-through decoration-danger/70"
                >
                  {tok.text}
                </del>
              );
            }
            if (tok.type === 'added') {
              return (
                <ins
                  key={idx}
                  className="rounded-xs bg-accent-soft px-0.5 font-medium text-accent underline decoration-accent/45 underline-offset-2"
                >
                  {tok.text}
                </ins>
              );
            }
            return <span key={idx}>{tok.text}</span>;
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-lg border border-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="bg-surface-subtle">
            <div className="border-b border-line px-3.5 py-2 text-[11px] font-semibold text-danger">
              Original (removals highlighted)
            </div>
            <div className="max-h-[420px] overflow-auto p-4 font-mono text-[12.5px] leading-[1.65] whitespace-pre-wrap text-ink">
              {tokens
                .filter((t) => t.type !== 'added')
                .map((tok, idx) =>
                  tok.type === 'removed' ? (
                    <del
                      key={idx}
                      className="rounded-xs bg-danger-soft px-0.5 text-danger line-through decoration-danger/70"
                    >
                      {tok.text}
                    </del>
                  ) : (
                    <span key={idx}>{tok.text}</span>
                  ),
                )}
            </div>
          </div>
          <div className="bg-surface">
            <div className="border-b border-line px-3.5 py-2 text-[11px] font-semibold text-accent">
              Optimized (replacements highlighted)
            </div>
            <div className="max-h-[420px] overflow-auto p-4 font-mono text-[12.5px] leading-[1.65] whitespace-pre-wrap text-ink">
              {tokens
                .filter((t) => t.type !== 'removed')
                .map((tok, idx) =>
                  tok.type === 'added' ? (
                    <ins
                      key={idx}
                      className="rounded-xs bg-accent-soft px-0.5 font-medium text-accent underline decoration-accent/45 underline-offset-2"
                    >
                      {tok.text}
                    </ins>
                  ) : (
                    <span key={idx}>{tok.text}</span>
                  ),
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
