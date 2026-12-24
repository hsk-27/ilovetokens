import { z } from 'zod';

export const OverrideActionSchema = z.enum(['auto', 'keep', 'remove']);

export const OptimizationOptionsSchema = z.object({
  enableTrieFillers: z.boolean().default(true),
  enableCodeCompression: z.boolean().default(true),
  enableFewShotPruning: z.boolean().default(true),
  enableTextRankPruning: z.boolean().default(true),
  enableWhitespaceFolding: z.boolean().default(true),
  useLoopOptimizer: z.boolean().default(true),
  useGeminiDistill: z.boolean().default(false),
  confirmTokensWithGemini: z.boolean().default(false),
  aggressiveness: z.enum(['conservative', 'balanced', 'aggressive']).default('balanced'),
  targetReductionPct: z.number().min(5).max(80).default(30),
  minRetentionScore: z.number().min(50).max(100).default(82),
  maxLoopIterations: z.number().int().min(1).max(8).default(5),
  maxFewShotExamples: z.number().int().min(1).max(10).default(2),
  fewShotSimilarityThreshold: z.number().min(0.2).max(0.95).default(0.45),
  modelId: z.string().min(1).default('gemini-2.5-flash'),
});

export const OptimizeRequestSchema = z.object({
  prompt: z.string().min(1, 'Prompt cannot be empty').max(120000),
  title: z.string().max(160).optional(),
  savedPromptId: z.string().optional().nullable(),
  saveRun: z.boolean().default(true),
  options: OptimizationOptionsSchema.partial().optional(),
  manualOverrides: z.record(z.string(), OverrideActionSchema).optional(),
});

export const RecomputeRequestSchema = z.object({
  prompt: z.string().min(1).max(120000),
  options: OptimizationOptionsSchema.partial().optional(),
  manualOverrides: z.record(z.string(), OverrideActionSchema).default({}),
  disabledTechniques: z.array(z.string()).default([]),
});

export const CountTokensSchema = z.object({
  text: z.string().max(120000),
  modelId: z.string().default('gemini-2.5-flash'),
  preferProvider: z.boolean().default(false),
});

export const DistillRequestSchema = z.object({
  prompt: z.string().min(1).max(120000),
  modelId: z.string().default('gemini-2.5-flash'),
  preserveCodeBlocks: z.boolean().default(true),
  maxReductionPct: z.number().min(10).max(75).default(40),
});

export const SavedPromptCreateSchema = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(500).default(''),
  category: z.string().max(60).default('general'),
  content: z.string().min(1).max(120000),
  tags: z.array(z.string().max(32)).max(12).default([]),
});

export const SavedPromptUpdateSchema = SavedPromptCreateSchema.partial();

export const RunUpdateSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  savedPromptId: z.string().nullable().optional(),
});

export const ToggleStepSchema = z.object({
  stepId: z.string().min(1),
  applied: z.boolean(),
});

export const ExportRequestSchema = z.object({
  target: z.enum(['gemini-ts', 'openai-ts', 'anthropic-ts', 'fetch-js', 'curl']),
  optimizedPrompt: z.string().min(1),
  modelId: z.string().default('gemini-2.5-flash'),
  systemInstruction: z.string().optional(),
  originalTokens: z.number().int().nonnegative().optional(),
  optimizedTokens: z.number().int().nonnegative().optional(),
  tokenSource: z.enum(['estimated', 'provider_confirmed']).optional(),
});
