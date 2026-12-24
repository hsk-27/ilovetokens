export type TokenSource = 'estimated' | 'provider_confirmed';

export type SentenceRole =
  | 'instruction'
  | 'constraint'
  | 'format'
  | 'example'
  | 'code'
  | 'context'
  | 'filler';

export type OverrideAction = 'auto' | 'keep' | 'remove';

export type ExportTarget = 'gemini-ts' | 'openai-ts' | 'anthropic-ts' | 'fetch-js' | 'curl';

export interface OptimizationOptions {
  enableTrieFillers: boolean;
  enableCodeCompression: boolean;
  enableFewShotPruning: boolean;
  enableTextRankPruning: boolean;
  enableWhitespaceFolding: boolean;
  useLoopOptimizer: boolean;
  useGeminiDistill: boolean;
  confirmTokensWithGemini: boolean;
  aggressiveness: 'conservative' | 'balanced' | 'aggressive';
  targetReductionPct: number;
  minRetentionScore: number;
  maxLoopIterations: number;
  maxFewShotExamples: number;
  fewShotSimilarityThreshold: number;
  modelId: string;
}

export interface TokenCountResult {
  count: number;
  source: TokenSource;
  method: string;
  modelId?: string;
  breakdown: {
    words: number;
    codeTokens: number;
    numbers: number;
    punctuation: number;
    whitespaceOverhead: number;
    chars: number;
    lines: number;
  };
}

export interface ModelPricing {
  id: string;
  provider: string;
  label: string;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  baseLatencyMs: number;
  msPerThousandInputTokens: number;
  contextWindow: number;
  supportsGeminiTokenCount: boolean;
}

export interface DiffHighlight {
  kind: 'removed' | 'added' | 'replaced';
  original: string;
  replacement: string;
  reason: string;
  start?: number;
  end?: number;
}

export interface TraceStep {
  id?: string;
  orderIndex: number;
  phase: 'plan' | 'act' | 'observe' | 'reflect' | 'direct' | 'override' | 'gemini';
  technique: string;
  label: string;
  description: string;
  applied: boolean;
  reversible: boolean;
  tokensBefore: number;
  tokensAfter: number;
  tokensDelta: number;
  beforeText: string;
  afterText: string;
  diffHighlights: DiffHighlight[];
  metadata: Record<string, unknown>;
}

export interface SentenceNode {
  id: string;
  index: number;
  text: string;
  tokens: number;
  score: number;
  rawScore: number;
  role: SentenceRole;
  isCritical: boolean;
  criticalReasons: string[];
  recommendedAction: 'keep' | 'compress' | 'prune';
  override: OverrideAction;
  included: boolean;
  degree: number;
  startChar: number;
  endChar: number;
}

export interface SentenceEdge {
  source: string;
  target: string;
  weight: number;
  sharedTerms: string[];
}

export interface SentenceGraph {
  nodes: SentenceNode[];
  edges: SentenceEdge[];
  iterations: number;
  dampingFactor: number;
  threshold: number;
}

export interface MissingRetentionItem {
  category: string;
  severity: 'high' | 'medium' | 'low';
  value: string;
  context: string;
  message: string;
}

export interface RetentionReport {
  score: number;
  status: 'pass' | 'warning' | 'fail';
  subscores: {
    constraints: number;
    numbers: number;
    formats: number;
    codeIdentifiers: number;
    negations: number;
    lexicalCoverage: number;
  };
  totals: {
    constraints: { original: number; kept: number };
    numbers: { original: number; kept: number };
    formats: { original: number; kept: number };
    codeIdentifiers: { original: number; kept: number };
    negations: { original: number; kept: number };
  };
  missingItems: MissingRetentionItem[];
  warnings: string[];
  summary: string;
}

export interface LoopIteration {
  iteration: number;
  plan: {
    candidate: string;
    reason: string;
    currentTokens: number;
    targetTokens: number;
  };
  act: {
    technique: string;
    attempted: boolean;
    tokensBefore: number;
    tokensAfter: number;
    summary: string;
  };
  observe: {
    tokensDelta: number;
    reductionPct: number;
    retentionScore: number;
    retentionStatus: 'pass' | 'warning' | 'fail';
  };
  reflect: {
    decision: 'commit' | 'rollback' | 'stop';
    reason: string;
  };
}

export interface CostLatencyComparison {
  modelId: string;
  modelLabel: string;
  inputRatePerMillionUsd: number;
  originalCostUsd: number;
  optimizedCostUsd: number;
  savedCostUsd: number;
  costPer10kCallsOriginalUsd: number;
  costPer10kCallsOptimizedUsd: number;
  costPer10kCallsSavedUsd: number;
  estimatedOriginalLatencyMs: number;
  estimatedOptimizedLatencyMs: number;
  estimatedLatencySavedMs: number;
  optimizationRuntimeMs: number;
}

export interface OptimizationResult {
  originalPrompt: string;
  optimizedPrompt: string;
  mode: 'deterministic' | 'hybrid_gemini' | 'loop_deterministic';
  originalTokenInfo: TokenCountResult;
  optimizedTokenInfo: TokenCountResult;
  tokenSource: TokenSource;
  tokensSaved: number;
  reductionPct: number;
  metrics: CostLatencyComparison;
  retention: RetentionReport;
  sentenceGraph: SentenceGraph;
  steps: TraceStep[];
  loopHistory: LoopIteration[];
  manualOverrides: Record<string, OverrideAction>;
  options: OptimizationOptions;
  geminiNote?: string;
}

export interface PersistedRun {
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
  tokenSource: TokenSource;
  estimatedOriginalCost: number;
  estimatedNewCost: number;
  estimatedCostSaved: number;
  estimatedLatencyMs: number;
  latencySavedMs: number;
  optimizationTimeMs: number;
  retentionScore: number;
  retentionStatus: 'pass' | 'warning' | 'fail';
  options: OptimizationOptions;
  manualOverrides: Record<string, OverrideAction>;
  sentenceGraph: SentenceGraph;
  retentionReport: RetentionReport;
  loopHistory: LoopIteration[];
  createdAt: string;
  updatedAt: string;
  steps: TraceStep[];
  savedPrompt?: { id: string; title: string; category: string } | null;
}

export interface SavedPrompt {
  id: string;
  title: string;
  description: string;
  category: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  _count?: { runs: number };
  runs?: Array<{
    id: string;
    originalTokens: number;
    optimizedTokens: number;
    tokensSaved: number;
    reductionPct: number;
    retentionScore: number;
    createdAt: string;
  }>;
}

export interface HealthStatus {
  ok: boolean;
  service: string;
  nodeVersion: string;
  database: { connected: boolean; error?: string };
  gemini: { configured: boolean; defaultModel: string };
}

export interface DashboardData {
  summary: {
    totalRuns: number;
    savedPromptCount: number;
    totalOriginalTokens: number;
    totalOptimizedTokens: number;
    totalTokensSaved: number;
    avgReductionPct: number;
    totalCostSavedPerCall: number;
    totalCostSavedPer10k: number;
    avgRetentionScore: number;
    avgLatencySavedMs: number;
    avgOptimizationTimeMs: number;
    confirmedRunsCount: number;
    estimatedRunsCount: number;
  };
  techniqueBreakdown: Array<{ technique: string; tokensSaved: number; count: number }>;
  activitySeries: Array<{
    date: string;
    runs: number;
    tokensSaved: number;
    originalTokens: number;
    optimizedTokens: number;
  }>;
  recentRuns: Array<{
    id: string;
    title: string;
    mode: string;
    modelId: string;
    originalTokens: number;
    optimizedTokens: number;
    tokensSaved: number;
    reductionPct: number;
    tokenSource: TokenSource;
    retentionScore: number;
    retentionStatus: string;
    estimatedCostSaved: number;
    latencySavedMs: number;
    createdAt: string;
  }>;
}
