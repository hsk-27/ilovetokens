import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Coins,
  Gauge,
  Layers,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import { api } from '../api';
import type { DashboardData } from '../types';
import { SectionHeader, StatusPill } from './ui';

const TECHNIQUE_LABELS: Record<string, string> = {
  trie_filler_removal: 'Trie Filler Removal',
  code_compression: 'Code Compression',
  few_shot_pruning: 'Few-Shot Pruning',
  textrank_pruning: 'TextRank Pruning',
  whitespace_folding: 'Whitespace Folding',
  sentence_override: 'Manual Overrides',
  gemini_distillation: 'Gemini Distillation',
};

export function DashboardView({
  refreshKey,
  onOpenRun,
}: {
  refreshKey: number;
  onOpenRun?: (runId: string) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.dashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, refreshKey]);

  if (loading) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
        <SectionHeader
          title="Optimization Dashboard"
          description="Loading aggregate metrics from PostgreSQL…"
        />
        <div className="panel-surface grid grid-cols-2 gap-4 p-5 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <div className="skeleton-bar h-3 w-28" />
              <div className="skeleton-bar h-7 w-20" />
              <div className="skeleton-bar h-3 w-36" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="panel-surface h-64 p-5">
            <div className="skeleton-bar h-full w-full" />
          </div>
          <div className="panel-surface h-64 p-5">
            <div className="skeleton-bar h-full w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-5">
        <SectionHeader title="Optimization Dashboard" />
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn-line bg-warn-soft p-5 text-sm text-warn"
        >
          <span className="flex items-center gap-2">
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
            {error || 'Dashboard data unavailable — ensure PostgreSQL is running.'}
          </span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="min-h-[38px] rounded-lg border border-warn-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { summary, techniqueBreakdown, activitySeries, recentRuns } = data;
  const maxDaySaved = Math.max(...activitySeries.map((d) => d.tokensSaved), 1);
  const totalTechSaved = Math.max(
    techniqueBreakdown.reduce((acc, t) => acc + t.tokensSaved, 0),
    1,
  );
  const maxTechSaved = Math.max(...techniqueBreakdown.map((t) => t.tokensSaved), 1);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Optimization Dashboard"
        description={`Aggregated from PostgreSQL · ${summary.confirmedRunsCount} provider-confirmed, ${summary.estimatedRunsCount} estimated run(s).`}
        actions={
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {/* Unified hairline-divided KPI telemetry strip */}
      <section
        aria-label="Key optimization metrics"
        className="panel-surface grid grid-cols-1 divide-y divide-line overflow-hidden sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0"
      >
        <div className="flex flex-col justify-between gap-2 p-5 sm:border-r sm:border-line lg:border-r-0">
          <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
            <span>Total Tokens Saved</span>
            <TrendingDown aria-hidden="true" className="h-4 w-4 text-accent" />
          </div>
          <div className="font-mono text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
            {summary.totalTokensSaved.toLocaleString()}
          </div>
          <div className="text-xs font-medium text-accent tabular-nums">
            Avg {summary.avgReductionPct}% reduction · {summary.totalRuns} run(s)
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
            <span>Est. Savings / 10k Calls</span>
            <Coins aria-hidden="true" className="h-4 w-4 text-ink-muted" />
          </div>
          <div className="font-mono text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
            ${summary.totalCostSavedPer10k.toFixed(2)}
          </div>
          <div className="text-xs text-ink-secondary tabular-nums">
            {summary.savedPromptCount} saved prompt template(s)
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 p-5 sm:border-r sm:border-line lg:border-r-0">
          <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
            <span>Avg Semantic Retention</span>
            <ShieldCheck aria-hidden="true" className="h-4 w-4 text-accent" />
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="font-mono text-3xl font-bold tracking-[-0.03em] text-ink">
              {summary.avgRetentionScore}
            </span>
            <span className="font-mono text-sm text-ink-muted">/ 100</span>
          </div>
          <div className="text-xs text-ink-secondary">Constraints, numbers &amp; formats</div>
        </div>

        <div className="flex flex-col justify-between gap-2 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
            <span>Avg Latency Saved</span>
            <Gauge aria-hidden="true" className="h-4 w-4 text-ink-muted" />
          </div>
          <div className="font-mono text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
            -{summary.avgLatencySavedMs}
            <span className="ml-1 text-sm font-medium text-ink-muted">ms</span>
          </div>
          <div className="text-xs text-ink-secondary tabular-nums">
            Engine avg: {summary.avgOptimizationTimeMs} ms
          </div>
        </div>
      </section>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Calibrated Bar Chart */}
        <section className="panel-surface flex flex-col p-5" aria-label="Tokens saved over time">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Activity aria-hidden="true" className="h-4 w-4 text-accent" />
              Tokens Saved Over Time
            </h2>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              Peak: {maxDaySaved.toLocaleString()} tok
            </span>
          </div>

          {activitySeries.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-line text-xs text-ink-muted">
              No optimization activity recorded yet.
            </div>
          ) : (
            <div className="relative flex h-56 gap-3 pt-4">
              {/* Y-axis scale */}
              <div
                aria-hidden="true"
                className="flex h-full flex-col justify-between pb-6 text-right font-mono text-[10px] text-ink-muted tabular-nums"
              >
                <span>{maxDaySaved}</span>
                <span>{Math.round(maxDaySaved / 2)}</span>
                <span>0</span>
              </div>

              {/* Plot area */}
              <div className="relative flex flex-1 flex-col">
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
                  <span className="border-t border-dashed border-line" />
                  <span className="border-t border-dashed border-line" />
                  <span className="border-t border-line-strong" />
                </div>

                <div
                  role="img"
                  aria-label={`Bar chart showing tokens saved across ${activitySeries.length} active day(s)`}
                  className="relative flex flex-1 items-end gap-2.5 pb-6"
                >
                  {activitySeries.map((day) => {
                    const heightPct = Math.max(8, (day.tokensSaved / maxDaySaved) * 100);
                    return (
                      <div
                        key={day.date}
                        className="group relative flex h-full flex-1 flex-col items-center justify-end"
                      >
                        <div className="flex h-full w-full flex-col items-center justify-end">
                          <span className="mb-1 font-mono text-[11px] font-semibold text-ink tabular-nums">
                            {day.tokensSaved}
                          </span>
                          <div
                            className="w-full max-w-[64px] rounded-t-md bg-accent transition-colors group-hover:bg-accent-hover"
                            style={{ height: `${Math.min(82, heightPct * 0.82)}%` }}
                            title={`${day.date}: ${day.tokensSaved} tokens saved across ${day.runs} run(s)`}
                          />
                        </div>
                        <span className="absolute -bottom-6 font-mono text-[11px] text-ink-secondary tabular-nums">
                          {day.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Savings by Technique */}
        <section className="panel-surface flex flex-col p-5" aria-label="Savings by technique">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Layers aria-hidden="true" className="h-4 w-4 text-ai" />
              Savings by Technique
            </h2>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              Share of total
            </span>
          </div>

          {techniqueBreakdown.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-line text-xs text-ink-muted">
              No applied transformation steps recorded yet.
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-center space-y-4">
              {techniqueBreakdown.map((t) => {
                const widthPct = Math.max(4, (t.tokensSaved / maxTechSaved) * 100);
                const sharePct = Math.round((t.tokensSaved / totalTechSaved) * 100);
                return (
                  <div key={t.technique} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">
                        {TECHNIQUE_LABELS[t.technique] ?? t.technique}
                      </span>
                      <span className="font-mono text-ink-secondary tabular-nums">
                        <strong className="text-ink">{t.tokensSaved.toLocaleString()}</strong> tok ·{' '}
                        {sharePct}% · {t.count}×
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-sm bg-surface-muted">
                      <div
                        className="h-full bg-ai transition-[width] duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Runs table */}
      <section className="panel-surface overflow-hidden" aria-label="Recent optimization runs">
        <div className="flex items-center justify-between border-b border-line bg-surface-subtle px-5 py-3">
          <h2 className="text-sm font-semibold text-ink">Recent Optimization Runs</h2>
          {onOpenRun && recentRuns.length > 0 && (
            <span className="text-[11px] text-ink-muted">Select a row to open in Studio</span>
          )}
        </div>
        {recentRuns.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-muted">No runs persisted yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-line bg-surface text-[11px] font-semibold tracking-[0.03em] text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3">Run Title</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Tokens</th>
                  <th className="px-4 py-3">Saved</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Retention</th>
                  {onOpenRun && <th className="px-4 py-3 text-right"><span className="sr-only">Action</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentRuns.map((r) => (
                  <tr
                    key={r.id}
                    onClick={onOpenRun ? () => onOpenRun(r.id) : undefined}
                    className={`transition-colors hover:bg-surface-subtle ${onOpenRun ? 'cursor-pointer' : ''}`}
                  >
                    <td className="max-w-[260px] truncate px-5 py-3.5 font-semibold text-ink">
                      {r.title}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11.5px] text-ink-secondary">
                      {r.modelId}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-ink-secondary tabular-nums">
                      {r.originalTokens} → <span className="text-ink">{r.optimizedTokens}</span>
                    </td>
                    <td className="px-4 py-3.5 font-mono font-semibold text-accent tabular-nums">
                      -{r.tokensSaved} ({r.reductionPct}%)
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill
                        tone={r.tokenSource === 'provider_confirmed' ? 'success' : 'warn'}
                      >
                        {r.tokenSource === 'provider_confirmed' ? 'Confirmed' : 'Estimated'}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-ink tabular-nums">
                      {r.retentionScore}/100
                    </td>
                    {onOpenRun && (
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenRun(r.id);
                          }}
                          aria-label={`Open run ${r.title} in Studio`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink"
                        >
                          Open
                          <ArrowUpRight aria-hidden="true" className="h-3 w-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
