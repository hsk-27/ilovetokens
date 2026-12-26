import type { ReactNode } from 'react';

export function StatusPill({
  tone = 'neutral',
  children,
  title,
}: {
  tone?: 'neutral' | 'success' | 'warn' | 'danger' | 'ai';
  children: ReactNode;
  title?: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-surface-muted text-ink-secondary border-line',
    success: 'bg-accent-soft text-accent border-accent-line',
    warn: 'bg-warn-soft text-warn border-warn-line',
    danger: 'bg-danger-soft text-danger border-danger-line',
    ai: 'bg-ai-soft text-ai border-ai-line',
  };

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-[0.01em] whitespace-nowrap ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="hidden rounded border border-current/20 bg-current/10 px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none sm:inline-block">
      {children}
    </kbd>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
