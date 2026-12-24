import { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download } from 'lucide-react';
import { api } from '../api';
import type { ExportTarget, TokenSource } from '../types';

interface ExportPanelProps {
  optimizedPrompt: string;
  modelId: string;
  originalTokens: number;
  optimizedTokens: number;
  tokenSource: TokenSource;
}

const TARGETS: Array<{ id: ExportTarget; label: string }> = [
  { id: 'gemini-ts', label: 'Gemini SDK (TS)' },
  { id: 'openai-ts', label: 'OpenAI SDK (TS)' },
  { id: 'anthropic-ts', label: 'Anthropic SDK (TS)' },
  { id: 'fetch-js', label: 'Fetch REST (JS)' },
  { id: 'curl', label: 'cURL' },
];

export function ExportPanel({
  optimizedPrompt,
  modelId,
  originalTokens,
  optimizedTokens,
  tokenSource,
}: ExportPanelProps) {
  const [target, setTarget] = useState<ExportTarget>('gemini-ts');
  const [systemInstruction, setSystemInstruction] = useState('');
  const [code, setCode] = useState('');
  const [filename, setFilename] = useState('prompt-gemini.ts');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .exportCode({
        target,
        optimizedPrompt,
        modelId,
        systemInstruction: systemInstruction.trim() || undefined,
        originalTokens,
        optimizedTokens,
        tokenSource,
      })
      .then((res) => {
        if (!cancelled) {
          setCode(res.code);
          setFilename(res.filename);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Export failed');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [target, optimizedPrompt, modelId, systemInstruction, originalTokens, optimizedTokens, tokenSource]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {TARGETS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTarget(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                target === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download {filename}
          </button>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          Optional System Instruction
        </label>
        <input
          value={systemInstruction}
          onChange={(e) => setSystemInstruction(e.target.value)}
          placeholder="e.g. Return concise, accurate responses adhering strictly to the schema."
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
        />
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Code2 className="h-3.5 w-3.5 text-emerald-400" />
              {filename}
            </span>
            <span>{loading ? 'Generating…' : 'Generated by backend /api/export'}</span>
          </div>
          <pre className="max-h-[380px] overflow-auto p-4 font-mono text-[12px] leading-relaxed text-emerald-50">
            <code>{code}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
