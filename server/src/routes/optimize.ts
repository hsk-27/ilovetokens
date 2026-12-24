import { Router } from 'express';
import { prisma } from '../db.js';
import {
  CountTokensSchema,
  DistillRequestSchema,
  OptimizeRequestSchema,
  RecomputeRequestSchema,
} from '../schemas.js';
import { runOptimizationPipeline } from '../engine/pipeline.js';
import { countTokensSmart, distillPromptWithGemini, getGeminiStatus } from '../engine/geminiDistiller.js';
import type { OptimizationResult, Prisma } from '../types_prisma.js';

const router = Router();

function serializeRunResponse(run: {
  id: string;
  savedPromptId: string | null;
  title: string;
  mode: string;
  modelId: string;
  originalPrompt: string;
  optimizedPrompt: string;
  originalTokens: number;
  optimizedTokens: number;
  tokensSaved: number;
  reductionPct: number;
  tokenSource: string;
  estimatedOriginalCost: number;
  estimatedNewCost: number;
  estimatedCostSaved: number;
  estimatedLatencyMs: number;
  latencySavedMs: number;
  optimizationTimeMs: number;
  retentionScore: number;
  retentionStatus: string;
  options: unknown;
  manualOverrides: unknown;
  sentenceGraph: unknown;
  retentionReport: unknown;
  loopHistory: unknown;
  createdAt: Date;
  updatedAt: Date;
  steps?: unknown[];
}) {
  return run;
}

router.post('/optimize', async (req, res, next) => {
  try {
    const parsed = OptimizeRequestSchema.parse(req.body);
    const result = await runOptimizationPipeline({
      prompt: parsed.prompt,
      options: parsed.options,
      manualOverrides: parsed.manualOverrides,
    });

    let savedRun = null;
    let dbWarning: string | undefined;

    if (parsed.saveRun) {
      try {
        const autoTitle =
          parsed.title?.trim() ||
          parsed.prompt.split('\n')[0].replace(/^#+\s*/, '').trim().slice(0, 64) ||
          'Untitled Optimization';

        savedRun = await prisma.optimizationRun.create({
          data: {
            title: autoTitle,
            savedPromptId: parsed.savedPromptId ?? null,
            mode: result.mode,
            modelId: result.options.modelId,
            originalPrompt: result.originalPrompt,
            optimizedPrompt: result.optimizedPrompt,
            originalTokens: result.originalTokenInfo.count,
            optimizedTokens: result.optimizedTokenInfo.count,
            tokensSaved: result.tokensSaved,
            reductionPct: result.reductionPct,
            tokenSource: result.tokenSource,
            estimatedOriginalCost: result.metrics.originalCostUsd,
            estimatedNewCost: result.metrics.optimizedCostUsd,
            estimatedCostSaved: result.metrics.savedCostUsd,
            estimatedLatencyMs: result.metrics.estimatedOptimizedLatencyMs,
            latencySavedMs: result.metrics.estimatedLatencySavedMs,
            optimizationTimeMs: result.metrics.optimizationRuntimeMs,
            retentionScore: result.retention.score,
            retentionStatus: result.retention.status,
            options: result.options as unknown as Prisma.InputJsonValue,
            manualOverrides: result.manualOverrides as unknown as Prisma.InputJsonValue,
            sentenceGraph: result.sentenceGraph as unknown as Prisma.InputJsonValue,
            retentionReport: result.retention as unknown as Prisma.InputJsonValue,
            loopHistory: result.loopHistory as unknown as Prisma.InputJsonValue,
            steps: {
              create: result.steps.map((s) => ({
                orderIndex: s.orderIndex,
                phase: s.phase,
                technique: s.technique,
                label: s.label,
                description: s.description,
                applied: s.applied,
                reversible: s.reversible,
                tokensBefore: s.tokensBefore,
                tokensAfter: s.tokensAfter,
                tokensDelta: s.tokensDelta,
                beforeText: s.beforeText,
                afterText: s.afterText,
                diffHighlights: s.diffHighlights as unknown as Prisma.InputJsonValue,
                metadata: s.metadata as unknown as Prisma.InputJsonValue,
              })),
            },
          },
          include: {
            steps: { orderBy: { orderIndex: 'asc' } },
          },
        });
      } catch (err) {
        console.error('Failed to persist optimization run:', err instanceof Error ? err.message : err);
        dbWarning = 'PostgreSQL unavailable: optimization succeeded, but run was not persisted.';
      }
    }

    res.json({
      runId: savedRun?.id ?? null,
      savedToDb: Boolean(savedRun),
      dbWarning,
      result,
      persistedSteps: savedRun?.steps ?? [],
      geminiStatus: getGeminiStatus(),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/optimize/recompute', async (req, res, next) => {
  try {
    const parsed = RecomputeRequestSchema.parse(req.body);
    const result = await runOptimizationPipeline({
      prompt: parsed.prompt,
      options: parsed.options,
      manualOverrides: parsed.manualOverrides,
      disabledTechniques: parsed.disabledTechniques,
    });
    res.json({ result, geminiStatus: getGeminiStatus() });
  } catch (err) {
    next(err);
  }
});

router.post('/optimize/distill', async (req, res, next) => {
  try {
    const parsed = DistillRequestSchema.parse(req.body);
    const distill = await distillPromptWithGemini(parsed.prompt, {
      modelId: parsed.modelId,
      preserveCodeBlocks: parsed.preserveCodeBlocks,
      maxReductionPct: parsed.maxReductionPct,
    });
    const originalTokens = await countTokensSmart(parsed.prompt, parsed.modelId, distill.used);
    const distilledTokens = await countTokensSmart(
      distill.distilledPrompt,
      parsed.modelId,
      distill.used,
    );
    res.json({
      ...distill,
      originalTokens,
      distilledTokens,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/tokens/count', async (req, res, next) => {
  try {
    const parsed = CountTokensSchema.parse(req.body);
    const tokenInfo = await countTokensSmart(parsed.text, parsed.modelId, parsed.preferProvider);
    res.json(tokenInfo);
  } catch (err) {
    next(err);
  }
});

export type { OptimizationResult };
export { serializeRunResponse };
export default router;
