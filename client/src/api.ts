import type {
  DashboardData,
  ExportTarget,
  HealthStatus,
  ModelPricing,
  OptimizationOptions,
  OptimizationResult,
  OverrideAction,
  PersistedRun,
  SavedPrompt,
  TokenCountResult,
  TokenSource,
  TraceStep,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<HealthStatus>('/api/health'),
  models: () => request<{ models: ModelPricing[] }>('/api/models'),
  dashboard: () => request<DashboardData>('/api/dashboard'),

  optimize: (payload: {
    prompt: string;
    title?: string;
    savedPromptId?: string | null;
    saveRun?: boolean;
    options?: Partial<OptimizationOptions>;
    manualOverrides?: Record<string, OverrideAction>;
  }) =>
    request<{
      runId: string | null;
      savedToDb: boolean;
      dbWarning?: string;
      result: OptimizationResult;
      persistedSteps: TraceStep[];
      geminiStatus: { configured: boolean; defaultModel: string };
    }>('/api/optimize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  recompute: (payload: {
    prompt: string;
    options?: Partial<OptimizationOptions>;
    manualOverrides: Record<string, OverrideAction>;
    disabledTechniques: string[];
  }) =>
    request<{
      result: OptimizationResult;
      geminiStatus: { configured: boolean; defaultModel: string };
    }>('/api/optimize/recompute', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  distill: (payload: {
    prompt: string;
    modelId: string;
    preserveCodeBlocks?: boolean;
    maxReductionPct?: number;
  }) =>
    request<{
      available: boolean;
      used: boolean;
      modelId: string;
      distilledPrompt: string;
      rationale: string;
      preservedConstraints: string[];
      originalTokens: TokenCountResult;
      distilledTokens: TokenCountResult;
      note?: string;
    }>('/api/optimize/distill', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  countTokens: (payload: { text: string; modelId: string; preferProvider?: boolean }) =>
    request<TokenCountResult>('/api/tokens/count', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listRuns: (search = '') =>
    request<{ runs: PersistedRun[] }>(
      `/api/runs${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    ),

  getRun: (id: string) => request<{ run: PersistedRun }>(`/api/runs/${id}`),

  deleteRun: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/runs/${id}`, { method: 'DELETE' }),

  toggleRunStep: (runId: string, stepId: string, applied: boolean) =>
    request<{ run: PersistedRun; result: OptimizationResult }>(
      `/api/runs/${runId}/toggle-step`,
      {
        method: 'POST',
        body: JSON.stringify({ stepId, applied }),
      },
    ),

  listPrompts: (search = '', category = 'all') => {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (category && category !== 'all') qs.set('category', category);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ prompts: SavedPrompt[] }>(`/api/prompts${suffix}`);
  },

  createPrompt: (payload: {
    title: string;
    description?: string;
    category?: string;
    content: string;
    tags?: string[];
  }) =>
    request<{ prompt: SavedPrompt }>('/api/prompts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deletePrompt: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/prompts/${id}`, { method: 'DELETE' }),

  exportCode: (payload: {
    target: ExportTarget;
    optimizedPrompt: string;
    modelId: string;
    systemInstruction?: string;
    originalTokens?: number;
    optimizedTokens?: number;
    tokenSource?: TokenSource;
  }) =>
    request<{
      target: ExportTarget;
      filename: string;
      language: string;
      code: string;
    }>('/api/export', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
