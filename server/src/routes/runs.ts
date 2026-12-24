import { Router } from 'express';
import { prisma } from '../db.js';
import { RunUpdateSchema, ToggleStepSchema } from '../schemas.js';
import { runOptimizationPipeline } from '../engine/pipeline.js';
import type { OptimizationOptions, OverrideAction } from '../types.js';
import type { Prisma } from '@prisma/client';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const savedPromptId =
      typeof req.query.savedPromptId === 'string' ? req.query.savedPromptId : undefined;

    const runs = await prisma.optimizationRun.findMany({
      where: {
        ...(savedPromptId ? { savedPromptId } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { originalPrompt: { contains: search, mode: 'insensitive' } },
                { optimizedPrompt: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        steps: { orderBy: { orderIndex: 'asc' } },
        savedPrompt: { select: { id: true, title: true, category: true } },
      },
    });

    res.json({ runs });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const run = await prisma.optimizationRun.findUnique({
      where: { id: req.params.id },
      include: {
        steps: { orderBy: { orderIndex: 'asc' } },
        savedPrompt: { select: { id: true, title: true, category: true } },
      },
    });
    if (!run) {
      res.status(404).json({ error: 'Optimization run not found' });
      return;
    }
    res.json({ run });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const parsed = RunUpdateSchema.parse(req.body);
    const run = await prisma.optimizationRun.update({
      where: { id: req.params.id },
      data: parsed,
      include: {
        steps: { orderBy: { orderIndex: 'asc' } },
      },
    });
    res.json({ run });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/toggle-step', async (req, res, next) => {
  try {
    const parsed = ToggleStepSchema.parse(req.body);
    const existing = await prisma.optimizationRun.findUnique({
      where: { id: req.params.id },
      include: { steps: { orderBy: { orderIndex: 'asc' } } },
    });
    if (!existing) {
      res.status(404).json({ error: 'Optimization run not found' });
      return;
    }

    const disabledTechniques = new Set<string>();
    for (const s of existing.steps) {
      const meta = s.metadata as { rolledBack?: boolean } | null;
      if (s.id !== parsed.stepId && meta?.rolledBack) continue;
      const nextApplied = s.id === parsed.stepId ? parsed.applied : s.applied;
      if (!nextApplied) {
        disabledTechniques.add(s.technique);
      }
    }

    const result = await runOptimizationPipeline({
      prompt: existing.originalPrompt,
      options: (existing.options ?? {}) as Partial<OptimizationOptions>,
      manualOverrides: (existing.manualOverrides ?? {}) as Record<string, OverrideAction>,
      disabledTechniques: Array.from(disabledTechniques),
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.optimizationStep.deleteMany({ where: { runId: existing.id } });
      return tx.optimizationRun.update({
        where: { id: existing.id },
        data: {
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
        include: { steps: { orderBy: { orderIndex: 'asc' } } },
      });
    });

    res.json({ run: updated, result });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await prisma.optimizationRun.delete({ where: { id: req.params.id } });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
