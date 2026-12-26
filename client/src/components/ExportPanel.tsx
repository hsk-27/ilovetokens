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
        if (!cancelled) setError(err instanceof Error ? err.message : 'Export generation failed.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [target, optimizedPrompt, modelId, systemInstruction, originalTokens, optimizedTokens, tokenSource]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError('Clipboard unavailable — select and copy from the snippet block.');
    }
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
        <div
          role="group"
          aria-label="Export target"
          className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-lg border border-line bg-surface-subtle p-0.5"
        >
          {TARGETS.map((t) => {
            const active = target === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTarget(t.id)}
                className={`min-h-[34px] shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  active ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!code}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            {copied ? (
              <>
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
                <span role="status">Copied</span>
              </>
            ) : (
              <>
                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!code}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5" />
            Download {filename}
          </button>
        </div>
      </div>

      <div>
        <label
          htmlFor="export-system-instruction"
          className="mb-1.5 block text-xs font-semibold text-ink-secondary"
        >
          Optional System Instruction
        </label>
        <input
          id="export-system-instruction"
          value={systemInstruction}
          onChange={(e) => setSystemInstruction(e.target.value)}
          placeholder="e.g. Return concise, accurate responses adhering strictly to the schema."
          className="min-h-[40px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted hover:border-line-strong focus:border-ink"
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-danger-line bg-danger-soft p-3 text-xs font-medium text-danger"
        >
          {error}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-ink/80 bg-[#171715]">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2 text-[11px] text-[#C8C4BA]">
            <span className="inline-flex items-center gap-1.5 font-mono font-medium">
              <Code2 aria-hidden="true" className="h-3.5 w-3.5 text-[#34D399]" />
              {filename}
            </span>
            <span>{loading ? 'Generating…' : 'Generated via /api/export'}</span>
          </div>
          <pre className="max-h-[400px] overflow-auto p-4 font-mono text-[12px] leading-[1.65] text-[#F1EFE9]">
            <code>{code}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
