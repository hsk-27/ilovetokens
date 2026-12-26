import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookmarkPlus,
  History,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { PersistedRun, SavedPrompt } from '../types';
import { SectionHeader, StatusPill } from './ui';

interface HistoryViewProps {
  onLoadRun: (run: PersistedRun) => void;
  onLoadSavedPrompt: (prompt: SavedPrompt) => void;
  refreshKey: number;
}

const CATEGORIES = ['all', 'general', 'coding', 'extraction', 'analytics', 'agents'] as const;

export function HistoryView({ onLoadRun, onLoadSavedPrompt, refreshKey }: HistoryViewProps) {
  const [tab, setTab] = useState<'runs' | 'library'>('runs');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [runs, setRuns] = useState<PersistedRun[]>([]);
  const [prompts, setPrompts] = useState<SavedPrompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState('general');
  const [newContent, setNewContent] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [runsRes, promptsRes] = await Promise.all([
        api.listRuns(search),
        api.listPrompts(search, category),
      ]);
      setRuns(runsRes.runs);
      setPrompts(promptsRes.prompts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load history from PostgreSQL.');
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  // Keyboard shortcuts: "/" focuses search, Escape cancels inline confirmations / drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (confirmDeleteId) setConfirmDeleteId(null);
        else if (showAdd) setShowAdd(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteId, showAdd]);

  const handleDeleteRun = async (id: string) => {
    try {
      await api.deleteRun(id);
      setRuns((prev) => prev.filter((r) => r.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete optimization run.');
    }
  };

  const handleDeletePrompt = async (id: string) => {
    try {
      await api.deletePrompt(id);
      setPrompts((prev) => prev.filter((p) => p.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete saved prompt.');
    }
  };

  const handleCreatePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!newTitle.trim()) {
      setFormError('Title is required.');
      return;
    }
    if (!newContent.trim()) {
      setFormError('Prompt content cannot be empty.');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createPrompt({
        title: newTitle.trim(),
        description: newDesc.trim(),
        category: newCategory,
        content: newContent.trim(),
      });
      setPrompts((prev) => [res.prompt, ...prev]);
      setNewTitle('');
      setNewDesc('');
      setNewContent('');
      setShowAdd(false);
      setTab('library');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save prompt.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="History & Prompt Library"
        description="Optimization runs and reusable prompt templates persisted in PostgreSQL."
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              aria-label="Refresh history and library"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink disabled:opacity-50"
            >
              <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover"
            >
              {showAdd ? (
                <>
                  <X aria-hidden="true" className="h-3.5 w-3.5" />
                  Close Form
                </>
              ) : (
                <>
                  <BookmarkPlus aria-hidden="true" className="h-3.5 w-3.5" />
                  New Saved Prompt
                </>
              )}
            </button>
          </>
        }
      />

      {/* New Saved Prompt drawer form */}
      {showAdd && (
        <form
          onSubmit={handleCreatePrompt}
          className="panel-surface space-y-4 p-5"
          aria-label="Create saved prompt"
        >
          <div className="text-sm font-semibold text-ink">Save New Prompt Template</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="new-prompt-title" className="mb-1 block text-xs font-medium text-ink-secondary">
                Title <span className="text-danger">*</span>
              </label>
              <input
                id="new-prompt-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. PR Security Auditor"
                required
                className="min-h-[40px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted hover:border-line-strong focus:border-ink"
              />
            </div>
            <div>
              <label htmlFor="new-prompt-category" className="mb-1 block text-xs font-medium text-ink-secondary">
                Category
              </label>
              <select
                id="new-prompt-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:border-line-strong focus:border-ink"
              >
                <option value="general">General</option>
                <option value="coding">Coding</option>
                <option value="extraction">Extraction</option>
                <option value="analytics">Analytics</option>
                <option value="agents">Agents</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-prompt-desc" className="mb-1 block text-xs font-medium text-ink-secondary">
              Description (optional)
            </label>
            <input
              id="new-prompt-desc"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short note about when to reuse this template"
              className="min-h-[40px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted hover:border-line-strong focus:border-ink"
            />
          </div>

          <div>
            <label htmlFor="new-prompt-content" className="mb-1 block text-xs font-medium text-ink-secondary">
              Prompt Template <span className="text-danger">*</span>
            </label>
            <textarea
              id="new-prompt-content"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              rows={5}
              required
              placeholder="Paste prompt template…"
              className="w-full rounded-lg border border-line bg-surface p-3 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-muted hover:border-line-strong focus:border-ink"
            />
          </div>

          {formError && (
            <div role="alert" className="text-xs font-medium text-danger">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[38px] rounded-lg border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-surface-subtle hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="min-h-[38px] rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {creating ? 'Saving…' : 'Save to Library'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & tab toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="History view tabs"
          className="inline-flex rounded-lg border border-line bg-surface p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'runs'}
            onClick={() => {
              setTab('runs');
              setConfirmDeleteId(null);
            }}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
              tab === 'runs' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Optimization Runs ({runs.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'library'}
            onClick={() => {
              setTab('library');
              setConfirmDeleteId(null);
            }}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
              tab === 'library' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Saved Prompts ({prompts.length})
          </button>
        </div>

        <div className="relative w-full sm:w-80">
          <label htmlFor="history-search" className="sr-only">
            Search history or prompt library
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
          />
          <input
            ref={searchInputRef}
            id="history-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search history or library… ( / )"
            className="min-h-[40px] w-full rounded-lg border border-line bg-surface py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-muted hover:border-line-strong focus:border-ink"
          />
        </div>
      </div>

      {/* Category filter strip when viewing Saved Prompts */}
      {tab === 'library' && (
        <div
          role="group"
          aria-label="Filter saved prompts by category"
          className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5"
        >
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(cat)}
                className={`min-h-[34px] shrink-0 rounded-md border px-3 py-1 text-xs font-medium capitalize transition-colors ${
                  active
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}

      {/* Error state with retry */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn-line bg-warn-soft p-3.5 text-xs font-medium text-warn"
        >
          <span className="flex items-center gap-2">
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-md border border-warn-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-subtle"
          >
            Retry
          </button>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading records">
          {[0, 1, 2].map((i) => (
            <div key={i} className="panel-surface space-y-2.5 p-4">
              <div className="skeleton-bar h-4 w-56" />
              <div className="skeleton-bar h-3 w-full max-w-xl" />
              <div className="skeleton-bar h-3 w-72" />
            </div>
          ))}
        </div>
      ) : tab === 'runs' ? (
        runs.length === 0 ? (
          <div className="panel-surface p-10 text-center">
            <History aria-hidden="true" className="mx-auto mb-2.5 h-6 w-6 text-ink-muted" />
            <div className="text-sm font-semibold text-ink">No matching optimization runs</div>
            <p className="mt-1 text-xs text-ink-secondary">
              {search
                ? 'Try clearing your search query.'
                : 'Run an optimization in the Studio to persist history here.'}
            </p>
          </div>
        ) : (
          <div className="panel-surface divide-y divide-line overflow-hidden">
            {runs.map((run) => {
              const confirming = confirmDeleteId === run.id;
              return (
                <div
                  key={run.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-surface-subtle sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">{run.title}</span>
                      <StatusPill
                        tone={run.tokenSource === 'provider_confirmed' ? 'success' : 'warn'}
                      >
                        {run.tokenSource === 'provider_confirmed' ? 'Confirmed' : 'Estimated'}
                      </StatusPill>
                      <span className="rounded border border-line bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                        {run.modelId}
                      </span>
                    </div>
                    <div className="mt-1 truncate font-mono text-xs text-ink-secondary">
                      {run.originalPrompt.replace(/\s+/g, ' ').slice(0, 120)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary tabular-nums">
                      <span>
                        <strong className="font-mono text-ink">{run.originalTokens}</strong> →{' '}
                        <strong className="font-mono text-accent">{run.optimizedTokens}</strong>{' '}
                        <span className="font-mono text-accent">(-{run.reductionPct}%)</span>
                      </span>
                      <span>
                        Retention{' '}
                        <strong className="font-mono text-ink">{run.retentionScore}/100</strong>
                      </span>
                      <span className="text-ink-muted">
                        {new Date(run.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRun(run.id)}
                          className="min-h-[38px] rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onLoadRun(run)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-ink px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-ink/85"
                        >
                          Open
                          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(run.id)}
                          aria-label={`Delete run ${run.title}`}
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-line bg-surface text-ink-muted transition-colors hover:border-danger-line hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : prompts.length === 0 ? (
        <div className="panel-surface p-10 text-center">
          <BookmarkPlus aria-hidden="true" className="mx-auto mb-2.5 h-6 w-6 text-ink-muted" />
          <div className="text-sm font-semibold text-ink">No matching saved prompts</div>
          <p className="mt-1 text-xs text-ink-secondary">
            {search || category !== 'all'
              ? 'Try changing the category filter or clearing your search.'
              : 'Create a reusable prompt template above or save one directly from the Studio.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {prompts.map((p) => {
            const confirming = confirmDeleteId === p.id;
            return (
              <div
                key={p.id}
                className="panel-surface flex flex-col justify-between p-4 transition-colors hover:border-line-strong"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-ink">{p.title}</h2>
                    <StatusPill tone="ai">
                      <span className="capitalize">{p.category}</span>
                    </StatusPill>
                  </div>
                  {p.description && <p className="mt-1 text-xs text-ink-secondary">{p.description}</p>}
                  <pre className="mt-3 max-h-28 overflow-hidden rounded-lg border border-line bg-surface-subtle p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-secondary">
                    {p.content}
                  </pre>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="text-xs text-ink-muted tabular-nums">
                    {p._count?.runs ?? 0} linked run(s)
                  </span>
                  <div className="flex items-center gap-2">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDeletePrompt(p.id)}
                          className="min-h-[36px] rounded-lg bg-danger px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink-secondary hover:text-ink"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onLoadSavedPrompt(p)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-ink/85"
                        >
                          Load in Studio
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          aria-label={`Delete saved prompt ${p.title}`}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-line bg-surface text-ink-muted transition-colors hover:border-danger-line hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
