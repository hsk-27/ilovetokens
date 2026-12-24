import { Router } from 'express';
import { prisma } from '../db.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const [runs, savedPromptCount, steps] = await Promise.all([
      prisma.optimizationRun.findMany({
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: {
          id: true,
          title: true,
          mode: true,
          modelId: true,
          originalTokens: true,
          optimizedTokens: true,
          tokensSaved: true,
          reductionPct: true,
          tokenSource: true,
          estimatedCostSaved: true,
          estimatedOriginalCost: true,
          latencySavedMs: true,
          optimizationTimeMs: true,
          retentionScore: true,
          retentionStatus: true,
          createdAt: true,
        },
      }),
      prisma.savedPrompt.count(),
      prisma.optimizationStep.findMany({
        where: { applied: true },
        select: {
          technique: true,
          tokensDelta: true,
        },
      }),
    ]);

    const totalRuns = runs.length;
    const totalOriginalTokens = runs.reduce((acc, r) => acc + r.originalTokens, 0);
    const totalOptimizedTokens = runs.reduce((acc, r) => acc + r.optimizedTokens, 0);
    const totalTokensSaved = runs.reduce((acc, r) => acc + r.tokensSaved, 0);
    const avgReductionPct =
      totalOriginalTokens > 0
        ? Math.round((totalTokensSaved / totalOriginalTokens) * 1000) / 10
        : 0;
    const totalCostSavedPerCall = runs.reduce((acc, r) => acc + r.estimatedCostSaved, 0);
    const totalCostSavedPer10k = totalCostSavedPerCall * 10_000;
    const avgRetentionScore =
      totalRuns > 0
        ? Math.round((runs.reduce((acc, r) => acc + r.retentionScore, 0) / totalRuns) * 10) / 10
        : 0;
    const avgLatencySavedMs =
      totalRuns > 0
        ? Math.round((runs.reduce((acc, r) => acc + r.latencySavedMs, 0) / totalRuns) * 10) / 10
        : 0;
    const avgOptimizationTimeMs =
      totalRuns > 0
        ? Math.round((runs.reduce((acc, r) => acc + r.optimizationTimeMs, 0) / totalRuns) * 100) / 100
        : 0;
    const confirmedRunsCount = runs.filter((r) => r.tokenSource === 'provider_confirmed').length;

    // Group savings by technique
    const techniqueMap = new Map<string, { technique: string; tokensSaved: number; count: number }>();
    for (const st of steps) {
      const entry = techniqueMap.get(st.technique) ?? {
        technique: st.technique,
        tokensSaved: 0,
        count: 0,
      };
      entry.tokensSaved += Math.max(0, st.tokensDelta);
      entry.count += 1;
      techniqueMap.set(st.technique, entry);
    }
    const techniqueBreakdown = Array.from(techniqueMap.values()).sort(
      (a, b) => b.tokensSaved - a.tokensSaved,
    );

    // Group activity by date (last 14 days / active dates)
    const dayMap = new Map<
      string,
      { date: string; runs: number; tokensSaved: number; originalTokens: number; optimizedTokens: number }
    >();
    for (const r of [...runs].reverse()) {
      const date = r.createdAt.toISOString().slice(0, 10);
      const bucket = dayMap.get(date) ?? {
        date,
        runs: 0,
        tokensSaved: 0,
        originalTokens: 0,
        optimizedTokens: 0,
      };
      bucket.runs += 1;
      bucket.tokensSaved += r.tokensSaved;
      bucket.originalTokens += r.originalTokens;
      bucket.optimizedTokens += r.optimizedTokens;
      dayMap.set(date, bucket);
    }
    const activitySeries = Array.from(dayMap.values()).slice(-14);

    res.json({
      summary: {
        totalRuns,
        savedPromptCount,
        totalOriginalTokens,
        totalOptimizedTokens,
        totalTokensSaved,
        avgReductionPct,
        totalCostSavedPerCall,
        totalCostSavedPer10k,
        avgRetentionScore,
        avgLatencySavedMs,
        avgOptimizationTimeMs,
        confirmedRunsCount,
        estimatedRunsCount: totalRuns - confirmedRunsCount,
      },
      techniqueBreakdown,
      activitySeries,
      recentRuns: runs.slice(0, 10),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
