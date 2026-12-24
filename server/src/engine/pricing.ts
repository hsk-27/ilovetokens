import type { CostLatencyComparison, ModelPricing } from '../types.js';

export const MODEL_CATALOG: ModelPricing[] = [
  {
    id: 'gemini-2.5-flash',
    provider: 'Google',
    label: 'Gemini 2.5 Flash',
    inputPerMillionUsd: 0.30,
    outputPerMillionUsd: 2.50,
    baseLatencyMs: 320,
    msPerThousandInputTokens: 38,
    contextWindow: 1_048_576,
    supportsGeminiTokenCount: true,
  },
  {
    id: 'gemini-2.5-pro',
    provider: 'Google',
    label: 'Gemini 2.5 Pro',
    inputPerMillionUsd: 1.25,
    outputPerMillionUsd: 10.00,
    baseLatencyMs: 680,
    msPerThousandInputTokens: 92,
    contextWindow: 1_048_576,
    supportsGeminiTokenCount: true,
  },
  {
    id: 'gemini-2.0-flash',
    provider: 'Google',
    label: 'Gemini 2.0 Flash',
    inputPerMillionUsd: 0.10,
    outputPerMillionUsd: 0.40,
    baseLatencyMs: 260,
    msPerThousandInputTokens: 30,
    contextWindow: 1_048_576,
    supportsGeminiTokenCount: true,
  },
  {
    id: 'gpt-4.1',
    provider: 'OpenAI',
    label: 'GPT-4.1',
    inputPerMillionUsd: 2.00,
    outputPerMillionUsd: 8.00,
    baseLatencyMs: 540,
    msPerThousandInputTokens: 78,
    contextWindow: 1_047_576,
    supportsGeminiTokenCount: false,
  },
  {
    id: 'gpt-4o-mini',
    provider: 'OpenAI',
    label: 'GPT-4o mini',
    inputPerMillionUsd: 0.15,
    outputPerMillionUsd: 0.60,
    baseLatencyMs: 290,
    msPerThousandInputTokens: 32,
    contextWindow: 128_000,
    supportsGeminiTokenCount: false,
  },
  {
    id: 'claude-sonnet-4',
    provider: 'Anthropic',
    label: 'Claude Sonnet 4',
    inputPerMillionUsd: 3.00,
    outputPerMillionUsd: 15.00,
    baseLatencyMs: 610,
    msPerThousandInputTokens: 85,
    contextWindow: 200_000,
    supportsGeminiTokenCount: false,
  },
  {
    id: 'claude-haiku-3.5',
    provider: 'Anthropic',
    label: 'Claude Haiku 3.5',
    inputPerMillionUsd: 0.80,
    outputPerMillionUsd: 4.00,
    baseLatencyMs: 310,
    msPerThousandInputTokens: 42,
    contextWindow: 200_000,
    supportsGeminiTokenCount: false,
  },
];

export function getModelPricing(modelId: string): ModelPricing {
  return MODEL_CATALOG.find((m) => m.id === modelId) ?? MODEL_CATALOG[0];
}

export function computeCostAndLatency(
  originalTokens: number,
  optimizedTokens: number,
  modelId: string,
  optimizationRuntimeMs: number,
): CostLatencyComparison {
  const model = getModelPricing(modelId);
  const originalCostUsd = (originalTokens / 1_000_000) * model.inputPerMillionUsd;
  const optimizedCostUsd = (optimizedTokens / 1_000_000) * model.inputPerMillionUsd;
  const savedCostUsd = Math.max(0, originalCostUsd - optimizedCostUsd);

  const estimatedOriginalLatencyMs =
    model.baseLatencyMs + (originalTokens / 1000) * model.msPerThousandInputTokens;
  const estimatedOptimizedLatencyMs =
    model.baseLatencyMs + (optimizedTokens / 1000) * model.msPerThousandInputTokens;
  const estimatedLatencySavedMs = Math.max(
    0,
    estimatedOriginalLatencyMs - estimatedOptimizedLatencyMs,
  );

  return {
    modelId: model.id,
    modelLabel: model.label,
    inputRatePerMillionUsd: model.inputPerMillionUsd,
    originalCostUsd,
    optimizedCostUsd,
    savedCostUsd,
    costPer10kCallsOriginalUsd: originalCostUsd * 10_000,
    costPer10kCallsOptimizedUsd: optimizedCostUsd * 10_000,
    costPer10kCallsSavedUsd: savedCostUsd * 10_000,
    estimatedOriginalLatencyMs: Math.round(estimatedOriginalLatencyMs * 10) / 10,
    estimatedOptimizedLatencyMs: Math.round(estimatedOptimizedLatencyMs * 10) / 10,
    estimatedLatencySavedMs: Math.round(estimatedLatencySavedMs * 10) / 10,
    optimizationRuntimeMs: Math.round(optimizationRuntimeMs * 100) / 100,
  };
}
