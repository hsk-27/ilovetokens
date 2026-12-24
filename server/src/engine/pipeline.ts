import { performance } from 'node:perf_hooks';
import type {
  OptimizationOptions,
  OptimizationResult,
  OverrideAction,
  TraceStep,
} from '../types.js';
import { estimateTokens } from './tokenizer.js';
import { computeCostAndLatency } from './pricing.js';
import { runBoundedLoopOptimizer, TECHNIQUE_LABELS } from './loopOptimizer.js';
import { buildSentenceGraph, applyTextRankPruning } from './textRank.js';
import { evaluateSemanticRetention } from './semanticRetention.js';
import { countTokensSmart, distillPromptWithGemini } from './geminiDistiller.js';

export const DEFAULT_OPTIONS: OptimizationOptions = {
  enableTrieFillers: true,
  enableCodeCompression: true,
  enableFewShotPruning: true,
  enableTextRankPruning: true,
  enableWhitespaceFolding: true,
  useLoopOptimizer: true,
  useGeminiDistill: false,
  confirmTokensWithGemini: false,
  aggressiveness: 'balanced',
  targetReductionPct: 30,
  minRetentionScore: 82,
  maxLoopIterations: 5,
  maxFewShotExamples: 2,
  fewShotSimilarityThreshold: 0.45,
  modelId: 'gemini-2.5-flash',
};

function matchesNodeText(haystackLower: string, nodeText: string): boolean {
  const words = (nodeText.toLowerCase().match(/[a-z0-9_]{3,}/g) ?? []).slice(0, 8);
  if (words.length === 0) return haystackLower.includes(nodeText.toLowerCase().trim());
  const matched = words.filter((w) => haystackLower.includes(w)).length;
  return matched / words.length >= 0.45;
}

export interface PipelineInput {
  prompt: string;
  options?: Partial<OptimizationOptions>;
  manualOverrides?: Record<string, OverrideAction>;
  disabledTechniques?: string[];
}

export async function runOptimizationPipeline(input: PipelineInput): Promise<OptimizationResult> {
  const started = performance.now();
  const options: OptimizationOptions = { ...DEFAULT_OPTIONS, ...(input.options ?? {}) };
  const manualOverrides: Record<string, OverrideAction> = input.manualOverrides ?? {};
  const disabledSet = new Set(input.disabledTechniques ?? []);

  // Build sentence graph on the ORIGINAL prompt so node IDs remain stable across manual overrides
  const originalGraph = buildSentenceGraph(input.prompt, manualOverrides, options.aggressiveness);

  // If user manually forced removals on original graph nodes, record them cleanly first
  const hasExplicitRemovals = Object.values(manualOverrides).some((v) => v === 'remove');
  const hasExplicitKeeps = Object.values(manualOverrides).some((v) => v === 'keep');

  // Run deterministic bounded Plan -> Act -> Observe -> Reflect optimizer
  const loopOut = runBoundedLoopOptimizer(input.prompt, options, manualOverrides, disabledSet);
  let optimizedPrompt = loopOut.optimizedPrompt;
  const steps: TraceStep[] = [...loopOut.steps];

  // Apply explicit manual sentence overrides so user clicks on the graph always take deterministic effect
  if (hasExplicitRemovals || hasExplicitKeeps) {
    const beforeOverride = optimizedPrompt;
    const tokensBefore = estimateTokens(beforeOverride).count;

    const removedTexts: string[] = [];
    const keptTexts: string[] = [];

    for (const node of originalGraph.nodes) {
      if (node.override === 'remove') removedTexts.push(node.text);
      if (node.override === 'keep') keptTexts.push(node.text);
    }

    // Re-run only non-pruning passes on the overridden selection so user pins/removals stay exact
    if (hasExplicitRemovals) {
      const rebuilt = applyTextRankPruning(input.prompt, originalGraph, false).text;
      // Preserve Trie/code/whitespace benefits on the kept set
      const lightOut = runBoundedLoopOptimizer(
        rebuilt,
        { ...options, enableTextRankPruning: false, useLoopOptimizer: false },
        {},
        disabledSet,
      );
      optimizedPrompt = lightOut.optimizedPrompt;
    } else if (hasExplicitKeeps) {
      // Ensure every pinned sentence is present in optimizedPrompt using word-overlap matching
      const optLower = optimizedPrompt.toLowerCase();
      const missingPinned = originalGraph.nodes.filter(
        (n) => n.override === 'keep' && !matchesNodeText(optLower, n.text),
      );
      if (missingPinned.length > 0) {
        optimizedPrompt = [optimizedPrompt, ...missingPinned.map((n) => n.text)].join('\n');
      }
    }

    const tokensAfter = estimateTokens(optimizedPrompt).count;
    if (optimizedPrompt !== beforeOverride) {
      steps.push({
        orderIndex: steps.length,
        phase: 'override',
        technique: 'sentence_override',
        label: 'Manual Graph Overrides',
        description: `Applied manual overrides (${Object.values(manualOverrides).filter((v) => v === 'keep').length} pinned, ${Object.values(manualOverrides).filter((v) => v === 'remove').length} removed).`,
        applied: true,
        reversible: true,
        tokensBefore,
        tokensAfter,
        tokensDelta: tokensBefore - tokensAfter,
        beforeText: beforeOverride,
        afterText: optimizedPrompt,
        diffHighlights: removedTexts.map((t) => ({
          kind: 'removed' as const,
          original: t.slice(0, 120),
          replacement: '',
          reason: 'Manually removed in Sentence Graph',
        })),
        metadata: {
          pinnedCount: keptTexts.length,
          removedCount: removedTexts.length,
        },
      });
    }
  }

  // Optional Gemini-powered structured distillation
  let mode: OptimizationResult['mode'] = options.useLoopOptimizer
    ? 'loop_deterministic'
    : 'deterministic';
  let geminiNote: string | undefined;

  if (options.useGeminiDistill) {
    const tokensBefore = estimateTokens(optimizedPrompt).count;
    const distillRes = await distillPromptWithGemini(optimizedPrompt, {
      modelId: options.modelId,
      preserveCodeBlocks: true,
      maxReductionPct: options.targetReductionPct,
    });
    if (distillRes.used) {
      const tokensAfter = estimateTokens(distillRes.distilledPrompt).count;
      const retentionAfter = evaluateSemanticRetention(input.prompt, distillRes.distilledPrompt);
      if (tokensAfter < tokensBefore && retentionAfter.score >= Math.max(60, options.minRetentionScore - 10)) {
        steps.push({
          orderIndex: steps.length,
          phase: 'gemini',
          technique: 'gemini_distillation',
          label: `Gemini Distillation (${distillRes.modelId})`,
          description: distillRes.rationale,
          applied: true,
          reversible: true,
          tokensBefore,
          tokensAfter,
          tokensDelta: tokensBefore - tokensAfter,
          beforeText: optimizedPrompt,
          afterText: distillRes.distilledPrompt,
          diffHighlights: [
            {
              kind: 'replaced',
              original: `${tokensBefore} tokens`,
              replacement: `${tokensAfter} tokens`,
              reason: distillRes.rationale,
            },
          ],
          metadata: {
            modelId: distillRes.modelId,
            preservedConstraints: distillRes.preservedConstraints,
            retentionScore: retentionAfter.score,
          },
        });
        optimizedPrompt = distillRes.distilledPrompt;
        mode = 'hybrid_gemini';
      } else {
        geminiNote =
          tokensAfter >= tokensBefore
            ? 'Gemini distillation did not reduce tokens below the deterministic pass — kept deterministic output.'
            : `Gemini distillation retention (${retentionAfter.score}/100) was too low — kept deterministic output.`;
      }
    } else {
      geminiNote = distillRes.note ?? distillRes.rationale;
    }
  }

  // Preserve user-disabled techniques visibly in the trace so they can be re-applied cleanly
  for (const disabledKey of disabledSet) {
    if (steps.some((s) => s.technique === disabledKey)) continue;
    const label = TECHNIQUE_LABELS[disabledKey] ?? disabledKey;
    steps.push({
      orderIndex: steps.length,
      phase: 'direct',
      technique: disabledKey as TraceStep['technique'],
      label: `${label} (Reversed)`,
      description: 'Manually reversed by user — click Re-apply to enable again.',
      applied: false,
      reversible: true,
      tokensBefore: 0,
      tokensAfter: 0,
      tokensDelta: 0,
      beforeText: '',
      afterText: '',
      diffHighlights: [],
      metadata: { disabledByUser: true },
    });
  }

  // Re-evaluate final inclusion status for graph visualization based on final optimizedPrompt
  const finalLower = optimizedPrompt.toLowerCase();
  const syncedNodes = originalGraph.nodes.map((node) => {
    if (node.override === 'remove') return { ...node, included: false };
    if (node.override === 'keep') return { ...node, included: true };
    return { ...node, included: matchesNodeText(finalLower, node.text) };
  });

  // Token counting (estimated by default; provider-confirmed ONLY when Gemini API confirms both)
  const originalTokenInfo = await countTokensSmart(
    input.prompt,
    options.modelId,
    options.confirmTokensWithGemini,
  );
  const optimizedTokenInfo = await countTokensSmart(
    optimizedPrompt,
    options.modelId,
    options.confirmTokensWithGemini,
  );

  const tokenSource =
    originalTokenInfo.source === 'provider_confirmed' &&
    optimizedTokenInfo.source === 'provider_confirmed'
      ? 'provider_confirmed'
      : 'estimated';

  const tokensSaved = Math.max(0, originalTokenInfo.count - optimizedTokenInfo.count);
  const reductionPct =
    originalTokenInfo.count > 0
      ? Math.round((tokensSaved / originalTokenInfo.count) * 1000) / 10
      : 0;

  const retention = evaluateSemanticRetention(input.prompt, optimizedPrompt);
  const optimizationRuntimeMs = performance.now() - started;
  const metrics = computeCostAndLatency(
    originalTokenInfo.count,
    optimizedTokenInfo.count,
    options.modelId,
    optimizationRuntimeMs,
  );

  return {
    originalPrompt: input.prompt,
    optimizedPrompt,
    mode,
    originalTokenInfo,
    optimizedTokenInfo,
    tokenSource,
    tokensSaved,
    reductionPct,
    metrics,
    retention,
    sentenceGraph: {
      ...originalGraph,
      nodes: syncedNodes,
    },
    steps,
    loopHistory: loopOut.loopHistory,
    manualOverrides,
    options,
    geminiNote,
  };
}
