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
  orderIndex: number;
  phase: 'plan' | 'act' | 'observe' | 'reflect' | 'direct' | 'override' | 'gemini';
  technique:
    | 'trie_filler_removal'
    | 'whitespace_folding'
    | 'code_compression'
    | 'few_shot_pruning'
    | 'textrank_pruning'
    | 'sentence_override'
    | 'gemini_distillation'
    | 'rollback';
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
  score: number; // normalized PageRank 0..1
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
  category: 'constraint' | 'number' | 'format' | 'code_identifier' | 'negation' | 'keyword';
  severity: 'high' | 'medium' | 'low';
  value: string;
  context: string;
  message: string;
}

export interface RetentionReport {
  score: number; // 0..100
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

export type ExportTarget = 'gemini-ts' | 'openai-ts' | 'anthropic-ts' | 'fetch-js' | 'curl';
