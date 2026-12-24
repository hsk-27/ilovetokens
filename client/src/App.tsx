import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  GitBranch,
  Network,
  Play,
  ShieldCheck,
  Sparkles,
  SplitSquareVertical,
  Wand2,
} from 'lucide-react';
import { api } from './api';
import { SAMPLE_PROMPTS } from './data/samplePrompts';
import { Sidebar, type ViewTab } from './components/Sidebar';
import { MetricsBar } from './components/MetricsBar';
import { DiffView } from './components/DiffView';
import { SentenceGraph } from './components/SentenceGraph';
import { TracePanel } from './components/TracePanel';
import { RetentionPanel } from './components/RetentionPanel';
import { ExportPanel } from './components/ExportPanel';
import { HistoryView } from './components/HistoryView';
import { DashboardView } from './components/DashboardView';
import type {
  HealthStatus,
  ModelPricing,
  OptimizationOptions,
  OptimizationResult,
  OverrideAction,
  PersistedRun,
  SavedPrompt,
} from './types';

type InspectorTab = 'diff' | 'graph' | 'trace' | 'retention' | 'export';

const DEFAULT_OPTIONS: OptimizationOptions = {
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

export default function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('diff');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [models, setModels] = useState<ModelPricing[]>([]);

  const [title, setTitle] = useState(SAMPLE_PROMPTS[0].title);
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS[0].content);
  const [options, setOptions] = useState<OptimizationOptions>(DEFAULT_OPTIONS);
  const [manualOverrides, setManualOverrides] = useState<Record<string, OverrideAction>>({});
  const [disabledTechniques, setDisabledTechniques] = useState<string[]>([]);

  const [result, setResult] = useState<OptimizationResult | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeSavedPromptId, setActiveSavedPromptId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingTokens, setConfirmingTokens] = useState(false);
  const [copiedOptimized, setCopiedOptimized] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn' | 'success'; text: string } | null>(
    null,
  );
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    api
      .health()
      .then((h) => setHealth(h))
      .catch(() => setHealth(null));
    api
      .models()
      .then((m) => setModels(m.models))
      .catch(() => {});
  }, []);

  const runOptimize = async (
    customPrompt = prompt,
    customOptions = options,
    customOverrides = manualOverrides,
    saveRun = true,
  ) => {
    if (!customPrompt.trim()) return;
    setBusy(true);
    setNotice(null);
    setDisabledTechniques([]);
    try {
      const res = await api.optimize({
        prompt: customPrompt,
        title: title.trim() || undefined,
        savedPromptId: activeSavedPromptId,
        saveRun,
        options: customOptions,
        manualOverrides: customOverrides,
      });
      const mergedSteps =
        res.persistedSteps && res.persistedSteps.length > 0
          ? res.persistedSteps
          : res.result.steps;
      setResult({ ...res.result, steps: mergedSteps });
      setActiveRunId(res.runId);
      setRefreshKey((k) => k + 1);
      if (res.dbWarning) {
        setNotice({ kind: 'warn', text: res.dbWarning });
      } else if (res.result.geminiNote) {
        setNotice({ kind: 'info', text: res.result.geminiNote });
      } else if (res.savedToDb) {
        setNotice({ kind: 'success', text: 'Optimization completed and saved to PostgreSQL.' });
      }
    } catch (err) {
      setNotice({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Optimization failed',
      });
    } finally {
      setBusy(false);
    }
  };

  // Run initial deterministic preview (saveRun=false so we don't spam DB on page load)
  useEffect(() => {
    void runOptimize(SAMPLE_PROMPTS[0].content, DEFAULT_OPTIONS, {}, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recomputeWithState = async (
    nextOverrides: Record<string, OverrideAction>,
    nextDisabled: string[],
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.recompute({
        prompt,
        options,
        manualOverrides: nextOverrides,
        disabledTechniques: nextDisabled,
      });
      setResult(res.result);
    } catch (err) {
      setNotice({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Failed to recompute optimization',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOverrideChange = (nodeId: string, action: OverrideAction) => {
    const next = { ...manualOverrides, [nodeId]: action };
    if (action === 'auto') delete next[nodeId];
    setManualOverrides(next);
    void recomputeWithState(next, disabledTechniques);
  };

  const handleResetOverrides = () => {
    setManualOverrides({});
    void recomputeWithState({}, disabledTechniques);
  };

  const handleToggleTechnique = async (
    technique: string,
    stepId?: string,
    nextApplied?: boolean,
  ) => {
    if (activeRunId && stepId && typeof nextApplied === 'boolean') {
      setBusy(true);
      try {
        const res = await api.toggleRunStep(activeRunId, stepId, nextApplied);
        const persistedSteps = res.run.steps ?? res.result.steps;
        setResult({ ...res.result, steps: persistedSteps });
        setDisabledTechniques(
          persistedSteps
            .filter((s) => !s.applied && !s.metadata?.rolledBack)
            .map((s) => s.technique),
        );
        setRefreshKey((k) => k + 1);
        setNotice({
          kind: 'info',
          text: nextApplied
            ? `Re-applied "${technique}" and updated run in PostgreSQL.`
            : `Reversed "${technique}" and updated run in PostgreSQL.`,
        });
        return;
      } catch {
        // fall through to stateless recompute
      } finally {
        setBusy(false);
      }
    }

    const exists = disabledTechniques.includes(technique);
    const nextDisabled = exists
      ? disabledTechniques.filter((t) => t !== technique)
      : [...disabledTechniques, technique];
    setDisabledTechniques(nextDisabled);
    void recomputeWithState(manualOverrides, nextDisabled);
  };

  const handleGeminiDistill = async () => {
    if (!prompt.trim()) return;
    await runOptimize(
      prompt,
      { ...options, useGeminiDistill: true },
      manualOverrides,
      Boolean(health?.gemini.configured),
    );
  };

  const handleConfirmTokens = async () => {
    if (!result) return;
    setConfirmingTokens(true);
    try {
      const [orig, opt] = await Promise.all([
        api.countTokens({ text: result.originalPrompt, modelId: options.modelId, preferProvider: true }),
        api.countTokens({ text: result.optimizedPrompt, modelId: options.modelId, preferProvider: true }),
      ]);
      const source =
        orig.source === 'provider_confirmed' && opt.source === 'provider_confirmed'
          ? 'provider_confirmed'
          : 'estimated';
      const saved = Math.max(0, orig.count - opt.count);
      const redPct = orig.count > 0 ? Math.round((saved / orig.count) * 1000) / 10 : 0;
      const model = models.find((m) => m.id === options.modelId);
      const rate = model?.inputPerMillionUsd ?? result.metrics.inputRatePerMillionUsd;
      const baseLat = model?.baseLatencyMs ?? 320;
      const msPer1k = model?.msPerThousandInputTokens ?? 38;
      const originalCostUsd = (orig.count / 1_000_000) * rate;
      const optimizedCostUsd = (opt.count / 1_000_000) * rate;
      const savedCostUsd = Math.max(0, originalCostUsd - optimizedCostUsd);
      const estOrigLat = baseLat + (orig.count / 1000) * msPer1k;
      const estOptLat = baseLat + (opt.count / 1000) * msPer1k;

      setResult({
        ...result,
        originalTokenInfo: orig,
        optimizedTokenInfo: opt,
        tokenSource: source,
        tokensSaved: saved,
        reductionPct: redPct,
        metrics: {
          ...result.metrics,
          originalCostUsd,
          optimizedCostUsd,
          savedCostUsd,
          costPer10kCallsOriginalUsd: originalCostUsd * 10_000,
          costPer10kCallsOptimizedUsd: optimizedCostUsd * 10_000,
          costPer10kCallsSavedUsd: savedCostUsd * 10_000,
          estimatedOriginalLatencyMs: Math.round(estOrigLat * 10) / 10,
          estimatedOptimizedLatencyMs: Math.round(estOptLat * 10) / 10,
          estimatedLatencySavedMs: Math.round(Math.max(0, estOrigLat - estOptLat) * 10) / 10,
        },
      });
      setNotice({
        kind: source === 'provider_confirmed' ? 'success' : 'info',
        text:
          source === 'provider_confirmed'
            ? 'Token counts confirmed via Gemini countTokens API.'
            : 'Provider confirmation unavailable — showing estimated tokens.',
      });
    } catch (err) {
      setNotice({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Token count confirmation failed',
      });
    } finally {
      setConfirmingTokens(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!prompt.trim()) return;
    try {
      const saved = await api.createPrompt({
        title: title.trim() || 'Untitled Prompt',
        content: prompt,
        category: 'general',
      });
      setActiveSavedPromptId(saved.prompt.id);
      setRefreshKey((k) => k + 1);
      setNotice({ kind: 'success', text: `Saved "${saved.prompt.title}" to library.` });
    } catch (err) {
      setNotice({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Failed to save prompt to PostgreSQL.',
      });
    }
  };

  const handleLoadRun = (run: PersistedRun) => {
    setTitle(run.title);
    setPrompt(run.originalPrompt);
    setActiveRunId(run.id);
    setActiveSavedPromptId(run.savedPromptId);
    setOptions({ ...DEFAULT_OPTIONS, ...(run.options ?? {}) });
    setManualOverrides(run.manualOverrides ?? {});
    setDisabledTechniques(
      run.steps
        .filter((s) => !s.applied && !s.metadata?.rolledBack)
        .map((s) => s.technique),
    );
    setResult({
      originalPrompt: run.originalPrompt,
      optimizedPrompt: run.optimizedPrompt,
      mode: run.mode as OptimizationResult['mode'],
      originalTokenInfo: {
        count: run.originalTokens,
        source: run.tokenSource,
        method: run.tokenSource === 'provider_confirmed' ? 'gemini-countTokens' : 'ilovetokens-bpe-heuristic-v1',
        breakdown: {
          words: 0,
          codeTokens: 0,
          numbers: 0,
          punctuation: 0,
          whitespaceOverhead: 0,
          chars: run.originalPrompt.length,
          lines: run.originalPrompt.split('\n').length,
        },
      },
      optimizedTokenInfo: {
        count: run.optimizedTokens,
        source: run.tokenSource,
        method: run.tokenSource === 'provider_confirmed' ? 'gemini-countTokens' : 'ilovetokens-bpe-heuristic-v1',
        breakdown: {
          words: 0,
          codeTokens: 0,
          numbers: 0,
          punctuation: 0,
          whitespaceOverhead: 0,
          chars: run.optimizedPrompt.length,
          lines: run.optimizedPrompt.split('\n').length,
        },
      },
      tokenSource: run.tokenSource,
      tokensSaved: run.tokensSaved,
      reductionPct: run.reductionPct,
      metrics: {
        modelId: run.modelId,
        modelLabel: models.find((m) => m.id === run.modelId)?.label ?? run.modelId,
        inputRatePerMillionUsd:
          models.find((m) => m.id === run.modelId)?.inputPerMillionUsd ?? 0.3,
        originalCostUsd: run.estimatedOriginalCost,
        optimizedCostUsd: run.estimatedNewCost,
        savedCostUsd: run.estimatedCostSaved,
        costPer10kCallsOriginalUsd: run.estimatedOriginalCost * 10_000,
        costPer10kCallsOptimizedUsd: run.estimatedNewCost * 10_000,
        costPer10kCallsSavedUsd: run.estimatedCostSaved * 10_000,
        estimatedOriginalLatencyMs: run.estimatedLatencyMs + run.latencySavedMs,
        estimatedOptimizedLatencyMs: run.estimatedLatencyMs,
        estimatedLatencySavedMs: run.latencySavedMs,
        optimizationRuntimeMs: run.optimizationTimeMs,
      },
      retention: run.retentionReport,
      sentenceGraph: run.sentenceGraph,
      steps: run.steps,
      loopHistory: run.loopHistory,
      manualOverrides: run.manualOverrides ?? {},
      options: { ...DEFAULT_OPTIONS, ...(run.options ?? {}) },
    });
    setActiveTab('studio');
  };

  const handleLoadSavedPrompt = (sp: SavedPrompt) => {
    setTitle(sp.title);
    setPrompt(sp.content);
    setActiveSavedPromptId(sp.id);
    setManualOverrides({});
    setDisabledTechniques([]);
    setActiveTab('studio');
    void runOptimize(sp.content, options, {}, false);
  };

  const handleCopyOptimized = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.optimizedPrompt);
    setCopiedOptimized(true);
    setTimeout(() => setCopiedOptimized(false), 1500);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] lg:flex-row">
      <Sidebar activeTab={activeTab} onChangeTab={setActiveTab} health={health} />

      <main className="min-w-0 flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-7">
        {activeTab === 'studio' && (
          <div className="mx-auto max-w-[1440px] space-y-5">
            {/* Top Bar */}
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 shadow-xs outline-none focus:border-indigo-400"
                  placeholder="Optimization title…"
                />
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PROMPTS.map((sp) => (
                    <button
                      key={sp.id}
                      onClick={() => {
                        setTitle(sp.title);
                        setPrompt(sp.content);
                        setManualOverrides({});
                        setActiveSavedPromptId(null);
                        void runOptimize(sp.content, options, {}, false);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      {sp.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleSaveToLibrary}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Save Prompt
                </button>
                <button
                  onClick={handleGeminiDistill}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                  title={
                    health?.gemini.configured
                      ? 'Run optional Gemini structured distillation'
                      : 'Optional — configure GEMINI_API_KEY in .env'
                  }
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Gemini Distill
                </button>
                <button
                  onClick={() => void runOptimize(prompt, options, manualOverrides, true)}
                  disabled={busy || !prompt.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-emerald-400 text-emerald-400" />
                  {busy ? 'Optimizing…' : 'Optimize & Save Run'}
                </button>
              </div>
            </header>

            {notice && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
                  notice.kind === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : notice.kind === 'warn'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-800'
                }`}
              >
                {notice.text}
              </div>
            )}

            {/* Metrics Summary */}
            {result && (
              <MetricsBar
                result={result}
                geminiConfigured={Boolean(health?.gemini.configured)}
                confirmingTokens={confirmingTokens}
                onConfirmTokens={handleConfirmTokens}
              />
            )}

            {/* Controls Bar */}
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: 'enableTrieFillers', label: 'Trie Fillers' },
                  { key: 'enableCodeCompression', label: 'Code Compress' },
                  { key: 'enableFewShotPruning', label: 'Few-Shot Prune' },
                  { key: 'enableTextRankPruning', label: 'TextRank' },
                  { key: 'useLoopOptimizer', label: 'Loop Optimizer' },
                ].map((toggle) => {
                  const checked = options[toggle.key as keyof OptimizationOptions] as boolean;
                  return (
                    <button
                      key={toggle.key}
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          [toggle.key]: !prev[toggle.key as keyof OptimizationOptions],
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        checked
                          ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${checked ? 'bg-emerald-500' : 'bg-slate-400'}`}
                      />
                      {toggle.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 text-slate-600">
                  <span className="font-medium">Mode</span>
                  <select
                    value={options.aggressiveness}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        aggressiveness: e.target.value as OptimizationOptions['aggressiveness'],
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 outline-none"
                  >
                    <option value="conservative">Conservative</option>
                    <option value="balanced">Balanced</option>
                    <option value="aggressive">Aggressive</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 text-slate-600">
                  <span className="font-medium">Model</span>
                  <select
                    value={options.modelId}
                    onChange={(e) => setOptions((prev) => ({ ...prev, modelId: e.target.value }))}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 outline-none"
                  >
                    {(models.length > 0
                      ? models
                      : [{ id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' }]
                    ).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-1.5 text-slate-600">
                  <span className="font-medium">Retention Floor</span>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={options.minRetentionScore}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        minRetentionScore: Math.max(50, Math.min(100, Number(e.target.value) || 82)),
                      }))
                    }
                    className="w-14 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-800 outline-none"
                  />
                </label>
              </div>
            </section>

            {/* Dual Prompt Editors */}
            <section className="grid gap-4 lg:grid-cols-2">
              <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    Original Prompt
                    {result && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {result.originalTokenInfo.count} tok · {result.originalTokenInfo.source === 'provider_confirmed' ? 'confirmed' : 'est.'}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {prompt.length.toLocaleString()} chars
                  </span>
                </div>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={13}
                  spellCheck={false}
                  placeholder="Paste your prompt, instructions, few-shot examples, or code snippets here…"
                  className="w-full flex-1 resize-y bg-white p-4 font-mono text-[12.5px] leading-relaxed text-slate-800 outline-none"
                />
              </div>

              <div className="flex flex-col overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/40 px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                    <Wand2 className="h-3.5 w-3.5 text-emerald-600" />
                    Optimized Prompt
                    {result && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                        {result.optimizedTokenInfo.count} tok (-{result.reductionPct}%)
                      </span>
                    )}
                  </div>
                  <button
                    onClick={handleCopyOptimized}
                    disabled={!result}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-40"
                  >
                    {copiedOptimized ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  readOnly
                  value={result?.optimizedPrompt ?? ''}
                  rows={13}
                  className="w-full flex-1 resize-y bg-slate-50/40 p-4 font-mono text-[12.5px] leading-relaxed text-slate-900 outline-none"
                  placeholder="Optimized output will appear here…"
                />
              </div>
            </section>

            {/* Inspector Tabs */}
            {result && (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50/70 px-3 pt-2.5">
                  {[
                    { id: 'diff', label: 'Comparison Diff', icon: SplitSquareVertical },
                    { id: 'graph', label: `Sentence Graph (${result.sentenceGraph.nodes.length})`, icon: Network },
                    { id: 'trace', label: `Trace & Loop (${result.steps.length})`, icon: GitBranch },
                    { id: 'retention', label: `Retention (${result.retention.score})`, icon: ShieldCheck },
                    { id: 'export', label: 'SDK / API Export', icon: Code2 },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = inspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setInspectorTab(tab.id as InspectorTab)}
                        className={`inline-flex items-center gap-1.5 rounded-t-xl px-3.5 py-2 text-xs font-semibold transition ${
                          active
                            ? 'border-x border-t border-slate-200 bg-white text-slate-900'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="p-5">
                  {inspectorTab === 'diff' && (
                    <DiffView original={result.originalPrompt} optimized={result.optimizedPrompt} />
                  )}
                  {inspectorTab === 'graph' && (
                    <SentenceGraph
                      graph={result.sentenceGraph}
                      onOverrideChange={handleOverrideChange}
                      onResetOverrides={handleResetOverrides}
                      busy={busy}
                    />
                  )}
                  {inspectorTab === 'trace' && (
                    <TracePanel
                      steps={result.steps}
                      loopHistory={result.loopHistory}
                      disabledTechniques={disabledTechniques}
                      onToggleTechnique={handleToggleTechnique}
                      busy={busy}
                    />
                  )}
                  {inspectorTab === 'retention' && <RetentionPanel retention={result.retention} />}
                  {inspectorTab === 'export' && (
                    <ExportPanel
                      optimizedPrompt={result.optimizedPrompt}
                      modelId={options.modelId}
                      originalTokens={result.originalTokenInfo.count}
                      optimizedTokens={result.optimizedTokenInfo.count}
                      tokenSource={result.tokenSource}
                    />
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="mx-auto max-w-[1280px]">
            <HistoryView
              onLoadRun={handleLoadRun}
              onLoadSavedPrompt={handleLoadSavedPrompt}
              refreshKey={refreshKey}
            />
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="mx-auto max-w-[1280px]">
            <DashboardView refreshKey={refreshKey} />
          </div>
        )}
      </main>
    </div>
  );
}
