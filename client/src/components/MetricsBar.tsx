import { ArrowDownRight, CheckCircle2, Clock, Coins, ShieldAlert, ShieldCheck, Timer } from 'lucide-react';
import type { OptimizationResult } from '../types';

interface MetricsBarProps {
  result: OptimizationResult;
  onConfirmTokens?: () => void;
  geminiConfigured: boolean;
  confirmingTokens?: boolean;
}

function formatUsd(val: number): string {
  if (val === 0) return '$0.0000';
  if (val < 0.0001) return `$${val.toFixed(6)}`;
  if (val < 0.01) return `$${val.toFixed(5)}`;
  return `$${val.toFixed(4)}`;
}

export function MetricsBar({
  result,
  onConfirmTokens,
  geminiConfigured,
  confirmingTokens,
}: MetricsBarProps) {
  const { originalTokenInfo, optimizedTokenInfo, tokenSource, tokensSaved, reductionPct, metrics, retention } =
    result;

  const isConfirmed = tokenSource === 'provider_confirmed';

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {/* Tokens comparison */}
      <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Token Comparison</span>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isConfirmed
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
              }`}
              title={
                isConfirmed
                  ? 'Confirmed by provider countTokens API'
                  : 'Deterministic local BPE-inspired estimate — not provider-confirmed'
              }
            >
              {isConfirmed ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> Provider-confirmed
                </>
              ) : (
                'Estimated tokens'
              )}
            </span>
            {geminiConfigured && !isConfirmed && onConfirmTokens && (
              <button
                onClick={onConfirmTokens}
                disabled={confirmingTokens}
                className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
              >
                {confirmingTokens ? 'Counting…' : 'Confirm via Gemini'}
              </button>
            )}
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-3">
          <div className="font-mono text-2xl font-bold text-slate-900">
            {optimizedTokenInfo.count.toLocaleString()}
          </div>
          <div className="font-mono text-sm text-slate-400 line-through">
            {originalTokenInfo.count.toLocaleString()}
          </div>
          <span className="inline-flex items-center gap-0.5 rounded-lg bg-emerald-50 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700">
            <ArrowDownRight className="h-3.5 w-3.5" />
            {reductionPct}% ({tokensSaved} saved)
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{
              width: `${Math.min(
                100,
                Math.max(4, (optimizedTokenInfo.count / Math.max(1, originalTokenInfo.count)) * 100),
              )}%`,
            }}
          />
        </div>
      </div>

      {/* Cost */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
          <span>Est. API Cost</span>
          <Coins className="h-3.5 w-3.5 text-emerald-500" />
        </div>
        <div className="mt-2 font-mono text-lg font-bold text-slate-900">
          {formatUsd(metrics.optimizedCostUsd)}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500">
          Saves <span className="font-semibold text-emerald-700">${metrics.costPer10kCallsSavedUsd.toFixed(2)}</span> / 10k calls
        </div>
        <div className="mt-1 truncate text-[10px] text-slate-400">{metrics.modelLabel}</div>
      </div>

      {/* Latency */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
          <span>Latency</span>
          <Clock className="h-3.5 w-3.5 text-indigo-500" />
        </div>
        <div className="mt-2 font-mono text-lg font-bold text-slate-900">
          -{metrics.estimatedLatencySavedMs.toFixed(1)} ms
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500">
          Est. {metrics.estimatedOriginalLatencyMs.toFixed(0)} → {metrics.estimatedOptimizedLatencyMs.toFixed(0)} ms
        </div>
        <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
          <Timer className="h-3 w-3" /> Engine: {metrics.optimizationRuntimeMs.toFixed(1)} ms
        </div>
      </div>

      {/* Retention */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
          <span>Semantic Retention</span>
          {retention.status === 'pass' ? (
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          ) : (
            <ShieldAlert
              className={`h-4 w-4 ${retention.status === 'warning' ? 'text-amber-500' : 'text-rose-500'}`}
            />
          )}
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="font-mono text-lg font-bold text-slate-900">{retention.score}/100</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
              retention.status === 'pass'
                ? 'bg-emerald-50 text-emerald-700'
                : retention.status === 'warning'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-rose-50 text-rose-700'
            }`}
          >
            {retention.status}
          </span>
        </div>
        <div className="mt-1 truncate text-[11px] text-slate-500">
          {retention.missingItems.length === 0
            ? 'All checks intact'
            : `${retention.missingItems.length} item(s) flagged`}
        </div>
      </div>
    </div>
  );
}
