import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { RetentionReport } from '../types';

const SUBSCORE_LABELS: Array<{
  key: keyof RetentionReport['subscores'];
  label: string;
  totalKey?: keyof RetentionReport['totals'];
}> = [
  { key: 'constraints', label: 'Constraints (MUST/NEVER)', totalKey: 'constraints' },
  { key: 'numbers', label: 'Numbers & Thresholds', totalKey: 'numbers' },
  { key: 'formats', label: 'Output Formats & Keys', totalKey: 'formats' },
  { key: 'codeIdentifiers', label: 'Code Identifiers', totalKey: 'codeIdentifiers' },
  { key: 'negations', label: 'Negation Polarity', totalKey: 'negations' },
  { key: 'lexicalCoverage', label: 'Lexical Coverage' },
];

export function RetentionPanel({ retention }: { retention: RetentionReport }) {
  return (
    <div className="space-y-4">
      <div
        className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 ${
          retention.status === 'pass'
            ? 'border-emerald-200 bg-emerald-50/70'
            : retention.status === 'warning'
              ? 'border-amber-200 bg-amber-50/70'
              : 'border-rose-200 bg-rose-50/70'
        }`}
      >
        <div className="flex items-start gap-3">
          {retention.status === 'pass' ? (
            <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-600" />
          ) : (
            <ShieldAlert
              className={`mt-0.5 h-5 w-5 ${retention.status === 'warning' ? 'text-amber-600' : 'text-rose-600'}`}
            />
          )}
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Semantic Retention Score: {retention.score}/100
            </div>
            <p className="mt-0.5 text-xs text-slate-700">{retention.summary}</p>
          </div>
        </div>
      </div>

      {/* Category subscores */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SUBSCORE_LABELS.map((item) => {
          const score = retention.subscores[item.key];
          const totals = item.totalKey ? retention.totals[item.totalKey] : null;
          const barColor =
            score >= 90 ? 'bg-emerald-500' : score >= 70 ? 'bg-amber-500' : 'bg-rose-500';
          return (
            <div key={item.key} className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{item.label}</span>
                <span className="font-mono font-bold text-slate-900">{score}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${score}%` }} />
              </div>
              <div className="mt-1.5 text-[11px] text-slate-500">
                {totals
                  ? totals.original === 0
                    ? 'None detected in original'
                    : `${totals.kept} / ${totals.original} preserved`
                  : 'Meaningful content words retained'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Warnings */}
      {retention.warnings.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <AlertTriangle className="h-4 w-4" />
            Changed-meaning warnings
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">
            {retention.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Missing items */}
      {retention.missingItems.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600">
            Flagged / Missing Elements ({retention.missingItems.length})
          </div>
          <div className="max-h-60 space-y-2 overflow-auto pr-1">
            {retention.missingItems.map((m, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{m.message}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      m.severity === 'high'
                        ? 'bg-rose-50 text-rose-700'
                        : m.severity === 'medium'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {m.severity}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500">{m.context}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          No critical instructions, numbers, formats, or negations were lost.
        </div>
      )}
    </div>
  );
}
