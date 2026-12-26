import { useState } from 'react';
import { ChevronDown, ChevronRight, GitCommit, RefreshCw, RotateCcw, Undo2 } from 'lucide-react';
import type { LoopIteration, TraceStep } from '../types';
import { StatusPill } from './ui';

interface TracePanelProps {
  steps: TraceStep[];
  loopHistory: LoopIteration[];
  disabledTechniques: string[];
  onToggleTechnique: (technique: string, stepId?: string, nextApplied?: boolean) => void;
  busy?: boolean;
}

export function TracePanel({
  steps,
  loopHistory,
  disabledTechniques,
  onToggleTechnique,
  busy,
}: TracePanelProps) {
  const [subTab, setSubTab] = useState<'trace' | 'loop'>('trace');
  const [expanded, setExpanded] = useState<number | null>(0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Trace view"
          className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'trace'}
            onClick={() => setSubTab('trace')}
            className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              subTab === 'trace'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Transformation Trace ({steps.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'loop'}
            onClick={() => setSubTab('loop')}
            className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              subTab === 'loop'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Plan → Act → Observe → Reflect ({loopHistory.length})
          </button>
        </div>

        {disabledTechniques.length > 0 && (
          <StatusPill tone="warn">
            <Undo2 aria-hidden="true" className="h-3 w-3" />
            {disabledTechniques.length} step(s) reversed
          </StatusPill>
        )}
      </div>

      {subTab === 'trace' ? (
        <div className="space-y-2.5">
          {steps.length === 0 ? (
            <div className="rounded-lg border border-line bg-surface-subtle p-6 text-center text-xs text-ink-muted">
              No transformations were applied for this prompt.
            </div>
          ) : (
            steps.map((step, idx) => {
              const isOpen = expanded === idx;
              const isDisabled = disabledTechniques.includes(step.technique);
              const isRolledBack = Boolean(step.metadata?.rolledBack);
              const detailId = `trace-step-detail-${idx}`;

              return (
                <div
                  key={`${step.technique}-${idx}`}
                  className={`overflow-hidden rounded-lg border transition-colors ${
                    isRolledBack
                      ? 'border-warn-line bg-warn-soft/50'
                      : step.applied && !isDisabled
                        ? 'border-line bg-surface'
                        : 'border-line bg-surface-subtle'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={detailId}
                      onClick={() => setExpanded(isOpen ? null : idx)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      {isOpen ? (
                        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted" />
                      ) : (
                        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted" />
                      )}
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-bold tabular-nums ${
                          step.applied && !isDisabled
                            ? 'border-accent-line bg-accent-soft text-accent'
                            : 'border-line bg-surface-muted text-ink-secondary'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold text-ink">{step.label}</span>
                          <span className="rounded border border-line bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary uppercase">
                            {step.phase}
                          </span>
                          {isRolledBack && <StatusPill tone="warn">Auto rolled back</StatusPill>}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-ink-secondary">
                          {step.description}
                        </span>
                      </span>
                    </button>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                          step.tokensDelta > 0
                            ? 'border-accent-line bg-accent-soft text-accent'
                            : 'border-line bg-surface-muted text-ink-secondary'
                        }`}
                      >
                        {step.tokensDelta > 0 ? `-${step.tokensDelta}` : step.tokensDelta} tok
                      </span>

                      {step.reversible && !isRolledBack && step.technique !== 'sentence_override' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onToggleTechnique(step.technique, step.id, !step.applied)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink disabled:opacity-50"
                        >
                          <RotateCcw aria-hidden="true" className="h-3 w-3" />
                          {step.applied && !isDisabled ? 'Reverse' : 'Re-apply'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div
                      id={detailId}
                      className="space-y-3 border-t border-line bg-surface-subtle p-4"
                    >
                      <div className="flex flex-wrap gap-4 text-xs text-ink-secondary tabular-nums">
                        <span>
                          Tokens:{' '}
                          <strong className="font-mono text-ink">{step.tokensBefore}</strong> →{' '}
                          <strong className="font-mono text-ink">{step.tokensAfter}</strong>
                        </span>
                        {typeof step.metadata?.retentionScore === 'number' && (
                          <span>
                            Retention after step:{' '}
                            <strong className="font-mono text-ink">
                              {step.metadata.retentionScore}/100
                            </strong>
                          </span>
                        )}
                      </div>

                      {step.diffHighlights.length > 0 ? (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-ink-secondary">
                            Changes ({step.diffHighlights.length})
                          </div>
                          <div className="max-h-52 space-y-1.5 overflow-auto pr-1">
                            {step.diffHighlights.slice(0, 30).map((h, hi) => (
                              <div
                                key={hi}
                                className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-[11.5px]"
                              >
                                <del className="rounded-xs bg-danger-soft px-1.5 py-0.5 text-danger line-through">
                                  {h.original}
                                </del>
                                <span aria-hidden="true" className="text-ink-muted">
                                  →
                                </span>
                                <ins className="rounded-xs bg-accent-soft px-1.5 py-0.5 text-accent no-underline">
                                  {h.replacement || '(removed)'}
                                </ins>
                                <span className="ml-auto font-sans text-[11px] text-ink-muted">
                                  {h.reason}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-ink-muted">
                          No individual span diff recorded for this step.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {loopHistory.length === 0 ? (
            <div className="rounded-lg border border-line bg-surface-subtle p-6 text-center text-xs text-ink-muted">
              No loop iterations recorded yet.
            </div>
          ) : (
            loopHistory.map((it) => (
              <div key={it.iteration} className="overflow-hidden rounded-lg border border-line bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 text-ai" />
                    <span className="text-xs font-bold text-ink">Iteration {it.iteration}</span>
                    <span className="text-xs text-ink-secondary">· {it.plan.candidate}</span>
                  </div>
                  <StatusPill
                    tone={
                      it.reflect.decision === 'commit'
                        ? 'success'
                        : it.reflect.decision === 'rollback'
                          ? 'warn'
                          : 'neutral'
                    }
                  >
                    {it.reflect.decision.toUpperCase()}
                  </StatusPill>
                </div>

                <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-4 md:divide-x md:divide-y-0">
                  <div className="p-3.5">
                    <div className="text-[11px] font-semibold tracking-[0.03em] text-ink-muted uppercase">
                      1. Plan
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {it.plan.reason}
                    </p>
                    <div className="mt-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                      {it.plan.currentTokens} → target ≤ {it.plan.targetTokens}
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-semibold tracking-[0.03em] text-ai uppercase">
                      2. Act
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {it.act.summary}
                    </p>
                    <div className="mt-1.5 font-mono text-[11px] font-medium text-ink tabular-nums">
                      {it.act.tokensBefore} → {it.act.tokensAfter} tok
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-semibold tracking-[0.03em] text-ink-muted uppercase">
                      3. Observe
                    </div>
                    <div className="mt-1 font-mono text-xs font-semibold text-ink tabular-nums">
                      Δ {it.observe.tokensDelta} tok ({it.observe.reductionPct}% total)
                    </div>
                    <div className="mt-1 text-xs text-ink-secondary tabular-nums">
                      Retention: <strong className="text-ink">{it.observe.retentionScore}/100</strong>{' '}
                      ({it.observe.retentionStatus})
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="flex items-center gap-1 text-[11px] font-semibold tracking-[0.03em] text-accent uppercase">
                      <GitCommit aria-hidden="true" className="h-3.5 w-3.5" />
                      4. Reflect
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {it.reflect.reason}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
