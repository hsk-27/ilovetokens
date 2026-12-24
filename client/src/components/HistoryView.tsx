import { useEffect, useState } from 'react';
import { ArrowUpRight, BookmarkPlus, History, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { PersistedRun, SavedPrompt } from '../types';

interface HistoryViewProps {
  onLoadRun: (run: PersistedRun) => void;
  onLoadSavedPrompt: (prompt: SavedPrompt) => void;
  refreshKey: number;
}

export function HistoryView({ onLoadRun, onLoadSavedPrompt, refreshKey }: HistoryViewProps) {
  const [tab, setTab] = useState<'runs' | 'library'>('runs');
  const [search, setSearch] = useState('');
  const [runs, setRuns] = useState<PersistedRun[]>([]);
  const [prompts, setPrompts] = useState<SavedPrompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('general');
  const [newContent, setNewContent] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [runsRes, promptsRes] = await Promise.all([
        api.listRuns(search),
        api.listPrompts(search),
      ]);
      setRuns(runsRes.runs);
      setPrompts(promptsRes.prompts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load history from PostgreSQL');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, search]);

  const handleDeleteRun = async (id: string) => {
    try {
      await api.deleteRun(id);
      setRuns((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleDeletePrompt = async (id: string) => {
    try {
      await api.deletePrompt(id);
      setPrompts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleCreatePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    try {
      const res = await api.createPrompt({
        title: newTitle.trim(),
        category: newCategory,
        content: newContent.trim(),
      });
      setPrompts((prev) => [res.prompt, ...prev]);
      setNewTitle('');
      setNewContent('');
      setShowAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save prompt');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            History & Prompt Library
          </h1>
          <p className="text-xs text-slate-500">
            Persisted in PostgreSQL via Prisma ORM. Load any run or saved prompt back into the studio.
          </p>
        </div>
        <button
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <BookmarkPlus className="h-4 w-4" />
          New Saved Prompt
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreatePrompt}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Prompt title"
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-400 sm:col-span-2"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
            >
              <option value="general">General</option>
              <option value="coding">Coding</option>
              <option value="extraction">Extraction</option>
              <option value="analytics">Analytics</option>
              <option value="agents">Agents</option>
            </select>
          </div>
          <textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            rows={4}
            required
            placeholder="Paste prompt template..."
            className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs outline-none focus:border-indigo-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Save to Library
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-slate-200">
          <button
            onClick={() => setTab('runs')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'runs' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Optimization Runs ({runs.length})
          </button>
          <button
            onClick={() => setTab('library')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'library' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Saved Prompts ({prompts.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search history or library…"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-indigo-400"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Loading persisted records…
        </div>
      ) : tab === 'runs' ? (
        runs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            <History className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            No optimization runs stored yet. Run an optimization in the Studio to save history.
          </div>
        ) : (
          <div className="grid gap-3">
            {runs.map((run) => (
              <div
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{run.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        run.tokenSource === 'provider_confirmed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {run.tokenSource === 'provider_confirmed' ? 'Confirmed' : 'Estimated'}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                      {run.modelId}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-slate-500">
                    {run.originalPrompt.replace(/\s+/g, ' ').slice(0, 120)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-slate-500">
                    <span>
                      Tokens: <strong className="font-mono text-slate-800">{run.originalTokens}</strong> →{' '}
                      <strong className="font-mono text-emerald-700">{run.optimizedTokens}</strong>{' '}
                      (-{run.reductionPct}%)
                    </span>
                    <span>
                      Retention: <strong className="font-mono text-slate-800">{run.retentionScore}/100</strong>
                    </span>
                    <span>{new Date(run.createdAt).toLocaleString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onLoadRun(run)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Open <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteRun(run.id)}
                    className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete run"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : prompts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          No saved prompts yet. Click “New Saved Prompt” or save directly from the Studio.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {prompts.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">{p.title}</div>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                    {p.category}
                  </span>
                </div>
                {p.description && <p className="mt-1 text-xs text-slate-500">{p.description}</p>}
                <pre className="mt-2.5 max-h-24 overflow-hidden rounded-lg bg-slate-50 p-2.5 font-mono text-[11px] whitespace-pre-wrap text-slate-700">
                  {p.content}
                </pre>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                <span className="text-[11px] text-slate-500">
                  {p._count?.runs ?? 0} run(s)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onLoadSavedPrompt(p)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Load in Studio
                  </button>
                  <button
                    onClick={() => handleDeletePrompt(p.id)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete prompt"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
