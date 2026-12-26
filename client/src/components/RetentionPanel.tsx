import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { RetentionReport } from '../types';
import { StatusPill } from './ui';

const SUBSCORE_LABELS: Array<{
  key: keyof RetentionReport['subscores'];
  label: string;
  totalKey?: keyof RetentionReport['totals'];
}> = [
  { key: 'constraints', label: 'Constraints (MUST / NEVER)', totalKey: 'constraints' },
  { key: 'numbers', label: 'Numbers & Thresholds', totalKey: 'numbers' },
  { key: 'formats', label: 'Output Formats & Keys', totalKey: 'formats' },
  { key: 'codeIdentifiers', label: 'Code Identifiers', totalKey: 'codeIdentifiers' },
  { key: 'negations', label: 'Negation Polarity', totalKey: 'negations' },
  { key: 'lexicalCoverage', label: 'Lexical Coverage' },
];

export function RetentionPanel({ retention }: { retention: RetentionReport }) {
  const tone =
    retention.status === 'pass' ? 'success' : retention.status === 'warning' ? 'warn' : 'danger';

  return (
    <div className="space-y-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 ${
          tone === 'success'
            ? 'border-accent-line bg-accent-soft'
            : tone === 'warn'
              ? 'border-warn-line bg-warn-soft'
              : 'border-danger-line bg-danger-soft'
        }`}
      >
        <div className="flex items-start gap-3">
          {retention.status === 'pass' ? (
            <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          ) : (
            <ShieldAlert
              aria-hidden="true"
              className={`mt-0.5 h-5 w-5 shrink-0 ${tone === 'warn' ? 'text-warn' : 'text-danger'}`}
            />
          )}
          <div>
            <div className="text-sm font-semibold text-ink tabular-nums">
              Semantic Retention Score: {retention.score} / 100
            </div>
            <p className="mt-0.5 text-xs text-ink-secondary">{retention.summary}</p>
          </div>
        </div>
        <StatusPill tone={tone}>{retention.status.toUpperCase()}</StatusPill>
      </div>

      {/* Hairline-divided category scorecard */}
      <div className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 lg:grid-cols-3">
        {SUBSCORE_LABELS.map((item) => {
          const score = retention.subscores[item.key];
          const totals = item.totalKey ? retention.totals[item.totalKey] : null;
          const barColor =
            score >= 90 ? 'bg-accent' : score >= 70 ? 'bg-warn' : 'bg-danger';
          return (
            <div
              key={item.key}
              className="border-line p-4 sm:odd:border-r lg:border-r lg:nth-[3n]:border-r-0"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink">{item.label}</span>
                <span className="font-mono font-bold text-ink tabular-nums">{score}%</span>
              </div>
              <div
                role="meter"
                aria-label={`${item.label} retention`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={score}
                className="mt-2.5 h-2 w-full overflow-hidden rounded-sm bg-surface-muted"
              >
                <div
                  className={`h-full transition-[width] duration-300 ${barColor}`}
                  style={{ width: `${score}%` }}
                />
              </div>
              <div className="mt-1.5 text-[11px] text-ink-muted tabular-nums">
                {totals
                  ? totals.original === 0
                    ? 'None detected in original prompt'
                    : `${totals.kept} of ${totals.original} preserved`
                  : 'Meaningful content words retained'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Warnings */}
      {retention.warnings.length > 0 && (
        <div
          role="alert"
          className="space-y-1.5 rounded-lg border border-warn-line bg-warn-soft p-3.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-warn">
            <AlertTriangle aria-hidden="true" className="h-4 w-4" />
            Changed-meaning warnings
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-ink">
            {retention.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Missing items */}
      {retention.missingItems.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-ink-secondary">
            Flagged / Missing Elements ({retention.missingItems.length})
          </div>
          <div className="max-h-60 divide-y divide-line overflow-auto rounded-lg border border-line bg-surface">
            {retention.missingItems.map((m, idx) => (
              <div key={idx} className="px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{m.message}</span>
                  <StatusPill
                    tone={
                      m.severity === 'high'
                        ? 'danger'
                        : m.severity === 'medium'
                          ? 'warn'
                          : 'neutral'
                    }
                  >
                    {m.severity.toUpperCase()}
                  </StatusPill>
                </div>
                <div className="mt-1 font-mono text-[11.5px] text-ink-secondary">{m.context}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-subtle p-3.5 text-xs font-medium text-accent">
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
          No critical instructions, numbers, formats, or negations were lost.
        </div>
      )}
    </div>
  );
}
