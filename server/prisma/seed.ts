import { prisma } from '../src/db.js';
import { runOptimizationPipeline } from '../src/engine/pipeline.js';
import type { Prisma } from '@prisma/client';

const SEED_PROMPTS = [
  {
    title: 'TypeScript Code Review Agent',
    description: 'Production PR reviewer with verbose instructions and heavily commented code.',
    category: 'coding',
    tags: ['typescript', 'code-review', 'json'],
    content: `I would really appreciate it if you could please act as a senior TypeScript code reviewer. It is very important to note that you must carefully inspect the snippet below in order to identify security flaws, race conditions, and type safety bugs.

Please keep in mind that you should NEVER suggest rewriting unrelated files, and you MUST return strictly valid JSON with keys "severity", "line", "issue", and "fix". Maximum 5 findings.

By the way, our engineering team meets every Tuesday morning to celebrate shipping milestones, and everyone really enjoys coffee before standup. Needless to say, quality matters at this point in time!

\`\`\`ts
// Helper function to validate bearer token header
// Returns true if the header looks valid
export function verifyToken(header?: string): boolean {
  // Check if header is missing
  if (!header) {
    return false;
  }

  // Extract the raw token value after Bearer prefix
  const parts = header.split(' ');
  // IMPORTANT: must have exactly 2 parts
  if (parts.length !== 2) return false;

  // Return comparison result
  return parts[0] === 'Bearer' && parts[1].length >= 16;
}
\`\`\`

Thank you so much in advance for your help!`,
  },
  {
    title: 'Few-Shot Ticket Extraction',
    description: 'Support ticket classifier with redundant few-shot examples and JSON schema.',
    category: 'extraction',
    tags: ['few-shot', 'support', 'classification'],
    content: `Could you please kindly extract structured fields from customer support tickets in order to route them accurately? It is important to note that you must ALWAYS output valid JSON matching {"priority": "low|medium|high", "team": string, "sla_hours": number}. Do not include markdown prose outside JSON.

Example 1:
Input: "Production API returns 502 errors for all enterprise customers since 10 minutes ago."
Output: {"priority": "high", "team": "platform", "sla_hours": 1}

Example 2:
Input: "Production API returns 502 errors for all billing customers since 15 minutes ago."
Output: {"priority": "high", "team": "platform", "sla_hours": 1}

Example 3:
Input: "Production API returns 503 errors for all enterprise users since 12 minutes ago."
Output: {"priority": "high", "team": "platform", "sla_hours": 1}

Example 4:
Input: "How do I update my invoice PDF logo in the account settings page?"
Output: {"priority": "low", "team": "billing", "sla_hours": 48}

Please make sure to return only JSON, at most 120 tokens, and thank you in advance!`,
  },
  {
    title: 'SQL Query Performance Auditor',
    description: 'Database audit prompt with SQL comments, constraints, and latency SLA.',
    category: 'analytics',
    tags: ['sql', 'postgres', 'latency'],
    content: `I hope you are doing well! I need you to please analyze the following PostgreSQL query for performance issues due to the fact that our checkout endpoint is exceeding 250ms p95 latency.

You must ALWAYS check for missing composite indexes, sequential scans, and N+1 subquery risks. Never drop existing columns or suggest disabling foreign keys. Format your output as a Markdown table with at least 3 concrete recommendations.

\`\`\`sql
-- Fetch recent paid orders for a customer dashboard
-- Last updated by platform team
SELECT o.id, o.total_cents, o.created_at
FROM orders o
-- Filter only settled orders from last 90 days
WHERE o.customer_id = $1
  AND o.status = 'paid'
  AND o.created_at >= NOW() - INTERVAL '90 days'
ORDER BY o.created_at DESC
LIMIT 50;
\`\`\`

Also, if you would not mind, keep each recommendation under 25 words. Thanks in advance!`,
  },
];

async function main() {
  console.log('[ILoveTokens] Seeding sample prompts and optimization runs...');
  const existingCount = await prisma.savedPrompt.count();
  if (existingCount > 0) {
    console.log(`[ILoveTokens] Database already has ${existingCount} saved prompt(s); skipping seed.`);
    return;
  }

  for (const item of SEED_PROMPTS) {
    const saved = await prisma.savedPrompt.create({
      data: {
        title: item.title,
        description: item.description,
        category: item.category,
        tags: item.tags,
        content: item.content,
      },
    });

    const result = await runOptimizationPipeline({
      prompt: item.content,
      options: {
        aggressiveness: 'balanced',
        useLoopOptimizer: true,
        modelId: 'gemini-2.5-flash',
      },
    });

    await prisma.optimizationRun.create({
      data: {
        title: `${item.title} — baseline run`,
        savedPromptId: saved.id,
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
    });
  }

  console.log(`[ILoveTokens] Seeded ${SEED_PROMPTS.length} prompts and optimization runs.`);
}

main()
  .catch((err) => {
    console.error('[ILoveTokens] Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
