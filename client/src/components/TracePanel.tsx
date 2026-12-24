import { useState } from 'react';
import { ChevronDown, ChevronRight, GitCommit, RefreshCw, RotateCcw, Undo2 } from 'lucide-react';
import type { LoopIteration, TraceStep } from '../types';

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          <button
            onClick={() => setSubTab('trace')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
              subTab === 'trace' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Transformation Trace ({steps.length})
          </button>
          <button
            onClick={() => setSubTab('loop')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
              subTab === 'loop' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Plan → Act → Observe → Reflect ({loopHistory.length})
          </button>
        </div>

        {disabledTechniques.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
            <Undo2 className="h-3 w-3" />
            {disabledTechniques.length} step(s) reversed
          </span>
        )}
      </div>

      {subTab === 'trace' ? (
        <div className="space-y-2.5">
          {steps.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No transformations were applied for this prompt.
            </div>
          ) : (
            steps.map((step, idx) => {
              const isOpen = expanded === idx;
              const isDisabled = disabledTechniques.includes(step.technique);
              const isRolledBack = Boolean(step.metadata?.rolledBack);
              return (
                <div
                  key={`${step.technique}-${idx}`}
                  className={`overflow-hidden rounded-xl border transition ${
                    isRolledBack
                      ? 'border-amber-200 bg-amber-50/40'
                      : step.applied && !isDisabled
                        ? 'border-slate-200 bg-white'
                        : 'border-slate-200 bg-slate-50 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <button
                      onClick={() => setExpanded(isOpen ? null : idx)}
                      className="flex flex-1 items-center gap-2.5 text-left"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{step.label}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 uppercase">
                            {step.phase}
                          </span>
                          {isRolledBack && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Auto rolled back
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-slate-500">{step.description}</div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                          step.tokensDelta > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {step.tokensDelta > 0 ? `-${step.tokensDelta}` : step.tokensDelta} tok
                      </span>

                      {step.reversible && !isRolledBack && step.technique !== 'sentence_override' && (
                        <button
                          disabled={busy}
                          onClick={() => onToggleTechnique(step.technique, step.id, !step.applied)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {step.applied && !isDisabled ? 'Reverse' : 'Re-apply'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                        <span>
                          Tokens: <strong className="font-mono">{step.tokensBefore}</strong> →{' '}
                          <strong className="font-mono">{step.tokensAfter}</strong>
                        </span>
                        {typeof step.metadata?.retentionScore === 'number' && (
                          <span>
                            Retention after step:{' '}
                            <strong className="font-mono">{step.metadata.retentionScore}/100</strong>
                          </span>
                        )}
                      </div>

                      {step.diffHighlights.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-600">
                            Changes ({step.diffHighlights.length})
                          </div>
                          <div className="max-h-48 space-y-1 overflow-auto pr-1">
                            {step.diffHighlights.slice(0, 30).map((h, hi) => (
                              <div
                                key={hi}
                                className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                              >
                                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 line-through">
                                  {h.original}
                                </span>
                                <span className="text-slate-400">→</span>
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                                  {h.replacement || '(removed)'}
                                </span>
                                <span className="ml-auto font-sans text-[10px] text-slate-400">
                                  {h.reason}
                                </span>
                              </div>
                            ))}
                          </div>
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
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No loop iterations recorded yet.
            </div>
          ) : (
            loopHistory.map((it) => (
              <div
                key={it.iteration}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <RefreshCw className="h-4 w-4 text-indigo-500" />
                    <span className="text-sm font-bold text-slate-900">
                      Iteration {it.iteration}
                    </span>
                    <span className="text-xs text-slate-500">· {it.plan.candidate}</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      it.reflect.decision === 'commit'
                        ? 'bg-emerald-50 text-emerald-700'
                        : it.reflect.decision === 'rollback'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {it.reflect.decision}
                  </span>
                </div>

                <div className="grid gap-2.5 md:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                      1. Plan
                    </div>
                    <div className="mt-1 text-xs text-slate-700">{it.plan.reason}</div>
                    <div className="mt-1 font-mono text-[10px] text-slate-500">
                      {it.plan.currentTokens} → target ≤ {it.plan.targetTokens}
                    </div>
                  </div>

                  <div className="rounded-lg bg-indigo-50/50 p-2.5">
                    <div className="text-[10px] font-bold tracking-wide text-indigo-500 uppercase">
                      2. Act
                    </div>
                    <div className="mt-1 text-xs text-slate-700">{it.act.summary}</div>
                    <div className="mt-1 font-mono text-[10px] text-indigo-700">
                      {it.act.tokensBefore} → {it.act.tokensAfter} tok
                    </div>
                  </div>

                  <div className="rounded-lg bg-cyan-50/50 p-2.5">
                    <div className="text-[10px] font-bold tracking-wide text-cyan-600 uppercase">
                      3. Observe
                    </div>
                    <div className="mt-1 font-mono text-xs font-semibold text-slate-800">
                      Δ {it.observe.tokensDelta} tok ({it.observe.reductionPct}% total)
                    </div>
                    <div className="mt-1 text-[10px] text-slate-600">
                      Retention: <strong>{it.observe.retentionScore}/100</strong> ({it.observe.retentionStatus})
                    </div>
                  </div>

                  <div className="rounded-lg bg-emerald-50/50 p-2.5">
                    <div className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-emerald-700 uppercase">
                      <GitCommit className="h-3 w-3" /> 4. Reflect
                    </div>
                    <div className="mt-1 text-xs text-slate-700">{it.reflect.reason}</div>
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
