import { useEffect, useState } from 'react';
import { Activity, Coins, Gauge, Layers, ShieldCheck, TrendingDown } from 'lucide-react';
import { api } from '../api';
import type { DashboardData } from '../types';

const TECHNIQUE_LABELS: Record<string, string> = {
  trie_filler_removal: 'Trie Filler Removal',
  code_compression: 'Code Compression',
  few_shot_pruning: 'Few-Shot Pruning',
  textrank_pruning: 'TextRank Pruning',
  whitespace_folding: 'Whitespace Folding',
  sentence_override: 'Manual Overrides',
  gemini_distillation: 'Gemini Distillation',
};

export function DashboardView({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .dashboard()
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
        Loading optimization analytics…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-xs text-amber-800">
        {error || 'Dashboard data unavailable — ensure PostgreSQL is running.'}
      </div>
    );
  }

  const { summary, techniqueBreakdown, activitySeries, recentRuns } = data;
  const maxDaySaved = Math.max(...activitySeries.map((d) => d.tokensSaved), 1);
  const maxTechSaved = Math.max(...techniqueBreakdown.map((t) => t.tokensSaved), 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Optimization Dashboard</h1>
        <p className="text-xs text-slate-500">
          Live aggregate metrics from PostgreSQL ({summary.confirmedRunsCount} provider-confirmed,{' '}
          {summary.estimatedRunsCount} estimated runs).
        </p>
      </div>

      {/* KPI cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Tokens Saved</span>
            <TrendingDown className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {summary.totalTokensSaved.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">
            Avg {summary.avgReductionPct}% reduction across {summary.totalRuns} run(s)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Est. Savings / 10k Calls</span>
            <Coins className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            ${summary.totalCostSavedPer10k.toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {summary.savedPromptCount} saved prompt template(s)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Avg Semantic Retention</span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {summary.avgRetentionScore}/100
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Preserves constraints, numbers & formats
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Avg Latency Saved</span>
            <Gauge className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            -{summary.avgLatencySavedMs} ms
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Engine avg runtime: {summary.avgOptimizationTimeMs} ms
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Activity className="h-4 w-4 text-emerald-500" />
            Tokens Saved Over Time
          </div>
          {activitySeries.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No activity yet.</div>
          ) : (
            <div className="flex h-48 items-end gap-2 pt-4">
              {activitySeries.map((day) => {
                const heightPct = Math.max(8, (day.tokensSaved / maxDaySaved) * 100);
                return (
                  <div key={day.date} className="group flex h-full flex-1 flex-col items-center gap-1.5">
                    <div className="font-mono text-[10px] font-semibold text-emerald-700 opacity-0 transition group-hover:opacity-100">
                      {day.tokensSaved}
                    </div>
                    <div className="flex h-full w-full flex-1 items-end justify-center">
                      <div
                        className="w-full max-w-[64px] rounded-t-lg bg-emerald-500 transition-all hover:bg-emerald-600"
                        style={{ height: `${heightPct}%` }}
                        title={`${day.date}: ${day.tokensSaved} tokens saved across ${day.runs} run(s)`}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">
                      {day.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Layers className="h-4 w-4 text-indigo-500" />
            Savings by Technique
          </div>
          {techniqueBreakdown.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No applied transformation steps recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {techniqueBreakdown.map((t) => {
                const pct = Math.max(4, (t.tokensSaved / maxTechSaved) * 100);
                return (
                  <div key={t.technique} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {TECHNIQUE_LABELS[t.technique] ?? t.technique}
                      </span>
                      <span className="font-mono text-slate-600">
                        <strong className="text-slate-900">{t.tokensSaved.toLocaleString()}</strong>{' '}
                        tok ({t.count}×)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Runs table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-slate-900">
          Recent Optimization Runs
        </div>
        {recentRuns.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No runs persisted yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-2.5">Title</th>
                  <th className="px-4 py-2.5">Model</th>
                  <th className="px-4 py-2.5">Tokens</th>
                  <th className="px-4 py-2.5">Saved</th>
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-4 py-2.5">Retention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentRuns.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="max-w-[240px] truncate px-5 py-3 font-medium text-slate-900">
                      {r.title}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{r.modelId}</td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {r.originalTokens} → {r.optimizedTokens}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-700">
                      -{r.tokensSaved} ({r.reductionPct}%)
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          r.tokenSource === 'provider_confirmed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {r.tokenSource === 'provider_confirmed' ? 'Confirmed' : 'Estimated'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-800">{r.retentionScore}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
