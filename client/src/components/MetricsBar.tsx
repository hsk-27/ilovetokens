import {
  ArrowDownRight,
  CheckCircle2,
  Clock,
  Coins,
  ShieldAlert,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import type { OptimizationResult } from '../types';
import { StatusPill } from './ui';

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
  const {
    originalTokenInfo,
    optimizedTokenInfo,
    tokenSource,
    tokensSaved,
    reductionPct,
    metrics,
    retention,
  } = result;

  const isConfirmed = tokenSource === 'provider_confirmed';
  const keptPct = Math.min(
    100,
    Math.max(
      0,
      Math.round((optimizedTokenInfo.count / Math.max(1, originalTokenInfo.count)) * 1000) / 10,
    ),
  );

  const retentionTone =
    retention.status === 'pass'
      ? 'success'
      : retention.status === 'warning'
        ? 'warn'
        : 'danger';

  return (
    <section
      aria-label="Optimization telemetry summary"
      className="panel-surface grid grid-cols-1 divide-y divide-line overflow-hidden sm:grid-cols-2 lg:grid-cols-12 lg:divide-x lg:divide-y-0"
    >
      {/* Signature Token Compression Ruler */}
      <div className="flex flex-col justify-between gap-3 p-4 sm:col-span-2 lg:col-span-5 lg:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-secondary">Token Compression Ruler</span>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill
              tone={isConfirmed ? 'success' : 'warn'}
              title={
                isConfirmed
                  ? 'Confirmed by provider countTokens API'
                  : 'Deterministic local BPE-inspired estimate — not provider-confirmed'
              }
            >
              {isConfirmed ? (
                <>
                  <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                  Provider-confirmed
                </>
              ) : (
                'Estimated tokens'
              )}
            </StatusPill>
            {geminiConfigured && !isConfirmed && onConfirmTokens && (
              <button
                type="button"
                onClick={onConfirmTokens}
                disabled={confirmingTokens}
                className="min-h-[28px] rounded-md border border-ai-line bg-ai-soft px-2 py-0.5 text-[11px] font-semibold text-ai transition-colors hover:bg-ai-line/40 disabled:opacity-50"
              >
                {confirmingTokens ? 'Counting…' : 'Confirm via Gemini'}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2.5 tabular-nums">
            <span className="font-mono text-[26px] font-bold leading-none tracking-[-0.03em] text-ink">
              {optimizedTokenInfo.count.toLocaleString()}
            </span>
            <span className="text-xs text-ink-muted">of</span>
            <span className="font-mono text-sm font-medium text-ink-muted line-through">
              {originalTokenInfo.count.toLocaleString()}
            </span>
            <span className="text-xs text-ink-muted">tokens</span>
          </div>
          <span className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-accent tabular-nums">
            <ArrowDownRight aria-hidden="true" className="h-3.5 w-3.5" />
            {reductionPct}% ({tokensSaved.toLocaleString()} saved)
          </span>
        </div>

        {/* Calibrated ruler gauge */}
        <div>
          <div
            role="meter"
            aria-label="Optimized token share compared to original prompt"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, originalTokenInfo.count)}
            aria-valuenow={optimizedTokenInfo.count}
            aria-valuetext={`${optimizedTokenInfo.count} of ${originalTokenInfo.count} tokens kept (${reductionPct}% saved)`}
            className="ruler-saved-track relative h-3 w-full overflow-hidden rounded border border-line"
          >
            <div
              className="h-full bg-accent transition-[width] duration-300"
              style={{ width: `${Math.max(originalTokenInfo.count > 0 ? 2 : 0, keptPct)}%` }}
            />
            {[25, 50, 75].map((tick) => (
              <span
                key={tick}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-ink/15"
                style={{ left: `${tick}%` }}
              />
            ))}
          </div>
          <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-ink-muted tabular-nums">
            <span>0%</span>
            <span>Kept {keptPct}%</span>
            <span>Reclaimed {reductionPct}%</span>
          </div>
        </div>
      </div>

      {/* Est. API Cost */}
      <div className="flex flex-col justify-between gap-2 p-4 sm:border-r sm:border-line lg:col-span-2 lg:border-r-0 lg:p-5">
        <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
          <span>Est. Cost</span>
          <Coins aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted" />
        </div>
        <div>
          <div className="font-mono text-xl font-bold tracking-[-0.02em] text-ink tabular-nums">
            {formatUsd(metrics.optimizedCostUsd)}
          </div>
          <div className="mt-1 text-xs whitespace-nowrap text-ink-secondary tabular-nums">
            Saves{' '}
            <strong className="font-semibold text-accent">
              ${metrics.costPer10kCallsSavedUsd.toFixed(2)}
            </strong>
            /10k calls
          </div>
        </div>
        <div className="truncate text-[11px] text-ink-muted">{metrics.modelLabel}</div>
      </div>

      {/* Est. Latency */}
      <div className="flex flex-col justify-between gap-2 p-4 lg:col-span-2 lg:p-5">
        <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
          <span>Prefill Latency</span>
          <Clock aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted" />
        </div>
        <div>
          <div className="font-mono text-xl font-bold tracking-[-0.02em] text-ink tabular-nums">
            -{metrics.estimatedLatencySavedMs.toFixed(1)}{' '}
            <span className="text-xs font-medium text-ink-muted">ms</span>
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums">
            Est. {metrics.estimatedOriginalLatencyMs.toFixed(0)} →{' '}
            {metrics.estimatedOptimizedLatencyMs.toFixed(0)} ms
          </div>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-ink-muted tabular-nums">
          <Timer aria-hidden="true" className="h-3 w-3" />
          Engine: {metrics.optimizationRuntimeMs.toFixed(1)} ms
        </div>
      </div>

      {/* Semantic Retention */}
      <div className="flex flex-col justify-between gap-2 p-4 sm:col-span-2 lg:col-span-3 lg:p-5">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
          <span>Semantic Retention</span>
          <StatusPill tone={retentionTone}>
            {retention.status === 'pass' ? (
              <ShieldCheck aria-hidden="true" className="h-3 w-3" />
            ) : (
              <ShieldAlert aria-hidden="true" className="h-3 w-3" />
            )}
            {retention.status.toUpperCase()}
          </StatusPill>
        </div>
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span className="font-mono text-xl font-bold tracking-[-0.02em] text-ink">
            {retention.score}
          </span>
          <span className="font-mono text-xs text-ink-muted">/ 100</span>
        </div>
        <div className="truncate text-xs text-ink-secondary">
          {retention.missingItems.length === 0
            ? 'All critical checks intact'
            : `${retention.missingItems.length} item(s) flagged for review`}
        </div>
      </div>
    </section>
  );
}
