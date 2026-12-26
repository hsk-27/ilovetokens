import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  GitBranch,
  Info,
  Loader2,
  Network,
  Play,
  ShieldCheck,
  Sparkles,
  SplitSquareVertical,
  Wand2,
  X,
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
import { Kbd } from './components/ui';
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

const INSPECTOR_TABS: Array<{
  id: InspectorTab;
  label: string;
  shortLabel: string;
  icon: typeof SplitSquareVertical;
}> = [
  { id: 'diff', label: 'Comparison Diff', shortLabel: 'Diff', icon: SplitSquareVertical },
  { id: 'graph', label: 'Sentence Graph', shortLabel: 'Graph', icon: Network },
  { id: 'trace', label: 'Trace & Loop', shortLabel: 'Trace', icon: GitBranch },
  { id: 'retention', label: 'Retention', shortLabel: 'Retention', icon: ShieldCheck },
  { id: 'export', label: 'SDK / API Export', shortLabel: 'Export', icon: Code2 },
];

const PIPELINE_TOGGLES: Array<{ key: keyof OptimizationOptions; label: string }> = [
  { key: 'enableTrieFillers', label: 'Trie Fillers' },
  { key: 'enableCodeCompression', label: 'Code Compress' },
  { key: 'enableFewShotPruning', label: 'Few-Shot Prune' },
  { key: 'enableTextRankPruning', label: 'TextRank' },
  { key: 'useLoopOptimizer', label: 'Loop Optimizer' },
];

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

function readInitialTab(): ViewTab {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'history' || hash === 'dashboard' || hash === 'studio') return hash;
  return 'studio';
}

export default function App() {
  const [activeTab, setActiveTabState] = useState<ViewTab>(readInitialTab);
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
  const [savingPrompt, setSavingPrompt] = useState(false);
  const [confirmingTokens, setConfirmingTokens] = useState(false);
  const [copiedOptimized, setCopiedOptimized] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn' | 'success'; text: string } | null>(
    null,
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const inspectorTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const setActiveTab = useCallback((tab: ViewTab) => {
    setActiveTabState(tab);
    if (window.location.hash !== `#${tab}`) {
      window.history.pushState(null, '', `#${tab}`);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => setActiveTabState(readInitialTab());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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

  const runOptimize = useCallback(
    async (
      customPrompt = prompt,
      customOptions = options,
      customOverrides = manualOverrides,
      saveRun = true,
    ) => {
      if (!customPrompt.trim()) {
        setNotice({ kind: 'warn', text: 'Enter a prompt before running optimization.' });
        return;
      }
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
          text: err instanceof Error ? err.message : 'Optimization failed.',
        });
      } finally {
        setBusy(false);
      }
    },
    [activeSavedPromptId, manualOverrides, options, prompt, title],
  );

  // Initial deterministic preview on load (does not write to PostgreSQL)
  useEffect(() => {
    void runOptimize(SAMPLE_PROMPTS[0].content, DEFAULT_OPTIONS, {}, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcut: Ctrl/Cmd + Enter runs Optimize & Save inside Studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'studio') return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !busy) {
        e.preventDefault();
        void runOptimize(prompt, options, manualOverrides, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, busy, manualOverrides, options, prompt, runOptimize]);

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
        text: err instanceof Error ? err.message : 'Failed to recompute optimization.',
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
        api.countTokens({
          text: result.originalPrompt,
          modelId: options.modelId,
          preferProvider: true,
        }),
        api.countTokens({
          text: result.optimizedPrompt,
          modelId: options.modelId,
          preferProvider: true,
        }),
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
        text: err instanceof Error ? err.message : 'Token count confirmation failed.',
      });
    } finally {
      setConfirmingTokens(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!prompt.trim() || savingPrompt) return;
    setSavingPrompt(true);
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
    } finally {
      setSavingPrompt(false);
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
      run.steps.filter((s) => !s.applied && !s.metadata?.rolledBack).map((s) => s.technique),
    );
    setResult({
      originalPrompt: run.originalPrompt,
      optimizedPrompt: run.optimizedPrompt,
      mode: run.mode as OptimizationResult['mode'],
      originalTokenInfo: {
        count: run.originalTokens,
        source: run.tokenSource,
        method:
          run.tokenSource === 'provider_confirmed'
            ? 'gemini-countTokens'
            : 'ilovetokens-bpe-heuristic-v1',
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
        method:
          run.tokenSource === 'provider_confirmed'
            ? 'gemini-countTokens'
            : 'ilovetokens-bpe-heuristic-v1',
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

  const handleLoadRunById = async (runId: string) => {
    try {
      const res = await api.getRun(runId);
      handleLoadRun(res.run);
    } catch (err) {
      setNotice({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Unable to open selected run.',
      });
    }
  };

  const handleLoadSavedPrompt = (sp: SavedPrompt) => {
    setTitle(sp.title);
    setPrompt(sp.content);
    setActiveSavedPromptId(sp.id);
    setActiveRunId(null);
    setManualOverrides({});
    setDisabledTechniques([]);
    setActiveTab('studio');
    void runOptimize(sp.content, options, {}, false);
  };

  const handleCopyOptimized = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.optimizedPrompt);
      setCopiedOptimized(true);
      setTimeout(() => setCopiedOptimized(false), 1600);
    } catch {
      setNotice({ kind: 'warn', text: 'Clipboard write failed — copy manually from the output pane.' });
    }
  };

  const onInspectorTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = INSPECTOR_TABS.findIndex((t) => t.id === inspectorTab);
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % INSPECTOR_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + INSPECTOR_TABS.length) % INSPECTOR_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = INSPECTOR_TABS.length - 1;
    else return;
    e.preventDefault();
    const target = INSPECTOR_TABS[nextIdx];
    setInspectorTab(target.id);
    inspectorTabRefs.current[nextIdx]?.focus();
  };

  const promptLines = prompt ? prompt.split('\n').length : 0;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink lg:flex-row">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar activeTab={activeTab} onChangeTab={setActiveTab} health={health} />

      <main
        id="main-content"
        tabIndex={-1}
        className="min-w-0 flex-1 overflow-x-hidden px-4 py-5 outline-none sm:px-6 sm:py-6 lg:px-8 lg:py-7"
      >
        {activeTab === 'studio' && (
          <div className="view-enter mx-auto max-w-[1440px] space-y-5">
            {/* Studio Header */}
            <header className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <label htmlFor="studio-title" className="sr-only">
                  Optimization run title
                </label>
                <input
                  id="studio-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-[42px] w-full max-w-md rounded-lg border border-line bg-surface px-3.5 py-2 text-[15px] font-semibold tracking-[-0.015em] text-ink transition-colors placeholder:text-ink-muted hover:border-line-strong focus:border-ink"
                  placeholder="Optimization title…"
                />
                {activeRunId && (
                  <span className="hidden rounded-md border border-line bg-surface-muted px-2 py-1 font-mono text-[11px] font-medium text-ink-secondary xl:inline-block">
                    Saved run
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveToLibrary}
                  disabled={savingPrompt || !prompt.trim()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
                >
                  <BookmarkPlus aria-hidden="true" className="h-3.5 w-3.5" />
                  {savingPrompt ? 'Saving…' : 'Save Prompt'}
                </button>
                <button
                  type="button"
                  onClick={handleGeminiDistill}
                  disabled={busy || !prompt.trim()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-ai-line bg-ai-soft px-3.5 py-2 text-xs font-semibold text-ai transition-colors hover:bg-ai-line/40 disabled:opacity-50"
                  title={
                    health?.gemini.configured
                      ? 'Run optional Gemini structured distillation'
                      : 'Optional — configure GEMINI_API_KEY in .env'
                  }
                >
                  <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                  Gemini Distill
                </button>
                <button
                  type="button"
                  onClick={() => void runOptimize(prompt, options, manualOverrides, true)}
                  disabled={busy || !prompt.trim()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-hover disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
                  )}
                  <span>{busy ? 'Optimizing…' : 'Optimize & Save'}</span>
                  {!busy && <Kbd>Ctrl ↵</Kbd>}
                </button>
              </div>
            </header>

            {/* Live feedback banner */}
            {notice && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                  notice.kind === 'success'
                    ? 'border-accent-line bg-accent-soft text-accent'
                    : notice.kind === 'warn'
                      ? 'border-warn-line bg-warn-soft text-warn'
                      : 'border-ai-line bg-ai-soft text-ai'
                }`}
              >
                <span className="flex items-center gap-2">
                  {notice.kind === 'success' ? (
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  ) : notice.kind === 'warn' ? (
                    <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  ) : (
                    <Info aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  {notice.text}
                </span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss notification"
                  className="rounded p-1 opacity-75 transition-opacity hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Signature Compression Ruler & Telemetry Strip */}
            {result ? (
              <MetricsBar
                result={result}
                geminiConfigured={Boolean(health?.gemini.configured)}
                confirmingTokens={confirmingTokens}
                onConfirmTokens={handleConfirmTokens}
              />
            ) : (
              <div className="panel-surface grid h-28 grid-cols-1 gap-4 p-5 lg:grid-cols-4">
                <div className="skeleton-bar h-full lg:col-span-2" />
                <div className="skeleton-bar h-full" />
                <div className="skeleton-bar h-full" />
              </div>
            )}

            {/* Optimization Pipeline Controls */}
            <section
              aria-label="Optimization pipeline controls"
              className="panel-surface flex flex-col gap-3 px-4 py-3 xl:flex-row xl:flex-wrap xl:items-center xl:justify-between"
            >
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Optimization passes">
                {PIPELINE_TOGGLES.map((toggle) => {
                  const checked = options[toggle.key] as boolean;
                  return (
                    <button
                      key={toggle.key}
                      type="button"
                      aria-pressed={checked}
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          [toggle.key]: !prev[toggle.key],
                        }))
                      }
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                        checked
                          ? 'border-accent-line bg-accent-soft text-accent'
                          : 'border-line bg-surface-subtle text-ink-muted hover:border-line-strong hover:text-ink-secondary'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${checked ? 'bg-accent' : 'bg-line-strong'}`}
                      />
                      {toggle.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <label className="flex items-center gap-1.5 text-ink-secondary whitespace-nowrap">
                  <span className="font-medium">Mode</span>
                  <select
                    value={options.aggressiveness}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        aggressiveness: e.target.value as OptimizationOptions['aggressiveness'],
                      }))
                    }
                    className="min-h-[34px] rounded-md border border-line bg-surface-subtle px-2 py-1 text-xs font-medium text-ink transition-colors hover:border-line-strong"
                  >
                    <option value="conservative">Conservative</option>
                    <option value="balanced">Balanced</option>
                    <option value="aggressive">Aggressive</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 text-ink-secondary whitespace-nowrap">
                  <span className="font-medium">Model</span>
                  <select
                    value={options.modelId}
                    onChange={(e) => setOptions((prev) => ({ ...prev, modelId: e.target.value }))}
                    className="min-h-[34px] rounded-md border border-line bg-surface-subtle px-2 py-1 text-xs font-medium text-ink transition-colors hover:border-line-strong"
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

                <label className="flex items-center gap-1.5 text-ink-secondary whitespace-nowrap">
                  <span className="font-medium">Floor</span>
                  <input
                    type="number"
                    aria-label="Minimum retention score floor"
                    min={50}
                    max={100}
                    value={options.minRetentionScore}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        minRetentionScore: Math.max(50, Math.min(100, Number(e.target.value) || 82)),
                      }))
                    }
                    className="min-h-[34px] w-14 rounded-md border border-line bg-surface-subtle px-2 py-1 font-mono text-xs font-medium text-ink tabular-nums"
                  />
                </label>
              </div>
            </section>

            {/* Dual-Pane Prompt Workbench */}
            <section
              aria-label="Prompt editor comparison"
              className="panel-surface grid grid-cols-1 divide-y divide-line overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0"
            >
              {/* Original */}
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <label htmlFor="original-prompt" className="text-xs font-semibold text-ink">
                      Original Prompt
                    </label>
                    {result && (
                      <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
                        {result.originalTokenInfo.count} tok ·{' '}
                        {result.originalTokenInfo.source === 'provider_confirmed'
                          ? 'confirmed'
                          : 'est.'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-ink-muted tabular-nums">
                    <span className="font-mono">
                      {promptLines} lines · {prompt.length.toLocaleString()} chars
                    </span>
                  </div>
                </div>

                {/* Preset quick-load bar */}
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-line/70 bg-surface px-4 py-2">
                  <span className="shrink-0 text-[11px] font-medium text-ink-muted">Samples:</span>
                  {SAMPLE_PROMPTS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        setTitle(sp.title);
                        setPrompt(sp.content);
                        setManualOverrides({});
                        setActiveRunId(null);
                        setActiveSavedPromptId(null);
                        void runOptimize(sp.content, options, {}, false);
                      }}
                      className="shrink-0 rounded-md border border-line bg-surface-subtle px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-ink-secondary transition-colors hover:border-line-strong hover:text-ink"
                    >
                      {sp.title}
                    </button>
                  ))}
                </div>

                <textarea
                  id="original-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={14}
                  spellCheck={false}
                  placeholder="Paste your prompt, instructions, few-shot examples, or code snippets here…"
                  className="w-full flex-1 resize-y bg-surface p-4 font-mono text-[12.5px] leading-[1.65] text-ink placeholder:text-ink-muted focus:outline-offset-[-2px]"
                />
              </div>

              {/* Optimized */}
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-accent-soft/60 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Wand2 aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
                    <label htmlFor="optimized-prompt" className="text-xs font-semibold text-ink">
                      Optimized Output
                    </label>
                    {result && (
                      <span className="rounded border border-accent-line bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent tabular-nums">
                        {result.optimizedTokenInfo.count} tok (-{result.reductionPct}%)
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyOptimized}
                    disabled={!result}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink disabled:opacity-40"
                  >
                    {copiedOptimized ? (
                      <>
                        <Check aria-hidden="true" className="h-3 w-3 text-accent" />
                        <span role="status">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden="true" className="h-3 w-3" />
                        Copy output
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  id="optimized-prompt"
                  readOnly
                  value={result?.optimizedPrompt ?? ''}
                  rows={15}
                  className="w-full flex-1 resize-y bg-surface-subtle/60 p-4 font-mono text-[12.5px] leading-[1.65] text-ink focus:outline-offset-[-2px]"
                  placeholder="Optimized output will appear here after running the pipeline…"
                />
              </div>
            </section>

            {/* Analysis Inspector */}
            {result && (
              <section aria-label="Optimization analysis inspector" className="panel-surface overflow-hidden">
                <div
                  role="tablist"
                  aria-label="Inspector views"
                  onKeyDown={onInspectorTabKeyDown}
                  className="no-scrollbar flex overflow-x-auto border-b border-line bg-surface-subtle px-2 sm:px-4"
                >
                  {INSPECTOR_TABS.map((tab, idx) => {
                    const Icon = tab.icon;
                    const active = inspectorTab === tab.id;
                    const count =
                      tab.id === 'graph'
                        ? result.sentenceGraph.nodes.length
                        : tab.id === 'trace'
                          ? result.steps.length
                          : tab.id === 'retention'
                            ? result.retention.score
                            : null;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          inspectorTabRefs.current[idx] = el;
                        }}
                        id={`inspector-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-controls={`inspector-panel-${tab.id}`}
                        tabIndex={active ? 0 : -1}
                        onClick={() => setInspectorTab(tab.id)}
                        className={`relative inline-flex min-h-[46px] shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2.5 text-xs font-semibold transition-colors lg:gap-2 lg:px-3.5 ${
                          active
                            ? 'border-accent text-ink'
                            : 'border-transparent text-ink-secondary hover:text-ink'
                        }`}
                      >
                        <Icon
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 ${active ? 'text-accent' : 'text-ink-muted'}`}
                        />
                        <span className="xl:hidden">{tab.shortLabel}</span>
                        <span className="hidden xl:inline">{tab.label}</span>
                        {count !== null && (
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                              active ? 'bg-accent-soft text-accent' : 'bg-surface-muted text-ink-secondary'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div
                  id={`inspector-panel-${inspectorTab}`}
                  role="tabpanel"
                  aria-labelledby={`inspector-tab-${inspectorTab}`}
                  className="view-enter p-4 sm:p-5"
                >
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
          <div className="view-enter mx-auto max-w-[1280px]">
            <HistoryView
              onLoadRun={handleLoadRun}
              onLoadSavedPrompt={handleLoadSavedPrompt}
              refreshKey={refreshKey}
            />
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="view-enter mx-auto max-w-[1280px]">
            <DashboardView refreshKey={refreshKey} onOpenRun={handleLoadRunById} />
          </div>
        )}
      </main>
    </div>
  );
}
