import { Activity, Database, History, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { HealthStatus } from '../types';

export type ViewTab = 'studio' | 'history' | 'dashboard';

interface SidebarProps {
  activeTab: ViewTab;
  onChangeTab: (tab: ViewTab) => void;
  health: HealthStatus | null;
}

const NAV_ITEMS: Array<{
  id: ViewTab;
  label: string;
  desc: string;
  icon: typeof SlidersHorizontal;
}> = [
  { id: 'studio', label: 'Studio', desc: 'Edit, analyze & trace', icon: SlidersHorizontal },
  { id: 'history', label: 'History & Library', desc: 'Saved prompts & runs', icon: History },
  { id: 'dashboard', label: 'Dashboard', desc: 'Savings & activity', icon: Activity },
];

export function Sidebar({ activeTab, onChangeTab, health }: SidebarProps) {
  const dbOnline = Boolean(health?.database.connected);
  const geminiReady = Boolean(health?.gemini.configured);

  return (
    <aside className="sticky top-0 z-30 flex w-full shrink-0 flex-col border-b border-line bg-[#FCFBF8] lg:h-screen lg:w-[244px] lg:border-r lg:border-b-0">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-line/80 px-4 py-3 lg:px-5 lg:py-4">
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            onChangeTab('studio');
          }}
          className="group flex items-center gap-2.5 rounded-md focus-visible:outline-2"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-ink/10 bg-ink text-[#FCFBF8] transition-colors group-hover:bg-accent"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="2" y="3" width="12" height="2.2" rx="0.6" fill="currentColor" opacity="0.4" />
              <rect x="2" y="6.9" width="8.5" height="2.2" rx="0.6" fill="#34D399" />
              <rect x="2" y="10.8" width="5.5" height="2.2" rx="0.6" fill="currentColor" />
              <path d="M12.2 6.8L14 8L12.2 9.2" stroke="#34D399" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="leading-none">
            <span className="block text-[15px] font-bold tracking-[-0.025em] text-ink">
              ILove<span className="text-accent">Tokens</span>
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-ink-muted">
              Prompt Workbench
            </span>
          </span>
        </a>

        {/* Compact live DB indicator visible on mobile/tablet */}
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold lg:hidden ${
            dbOnline
              ? 'border-accent-line bg-accent-soft text-accent'
              : 'border-warn-line bg-warn-soft text-warn'
          }`}
          title={health ? (dbOnline ? 'PostgreSQL Connected' : 'PostgreSQL Offline') : 'Checking database'}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${dbOnline ? 'bg-accent' : 'bg-warn'}`}
          />
          {health ? (dbOnline ? 'DB Live' : 'DB Off') : 'Checking'}
        </span>
      </div>

      {/* Primary navigation */}
      <nav
        aria-label="Primary navigation"
        className="no-scrollbar flex gap-1 overflow-x-auto px-2.5 py-2 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-3 lg:py-4"
      >
        <div className="mb-1.5 hidden px-2.5 text-[11px] font-semibold tracking-[0.04em] text-ink-muted uppercase lg:block">
          Workspace
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                onChangeTab(item.id);
              }}
              className={`relative flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-left transition-colors sm:gap-2.5 sm:px-3 ${
                active
                  ? 'bg-surface-muted font-semibold text-ink before:absolute before:bottom-1 before:left-1.5 before:right-1.5 before:h-0.5 before:rounded-full before:bg-accent lg:before:top-2 lg:before:right-auto lg:before:bottom-2 lg:before:left-0 lg:before:h-auto lg:before:w-[3px]'
                  : 'font-medium text-ink-secondary hover:bg-surface-muted/60 hover:text-ink'
              }`}
            >
              <Icon
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-ink-muted'}`}
                strokeWidth={active ? 2.1 : 1.75}
              />
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[12px] leading-tight sm:text-[13px]">
                  {item.label}
                </span>
                <span className="mt-0.5 hidden text-[11px] font-normal text-ink-muted lg:block">
                  {item.desc}
                </span>
              </span>
            </a>
          );
        })}
      </nav>

      {/* Desktop footer: System Status & Shortcuts */}
      <div className="hidden space-y-4 border-t border-line/80 p-4 lg:block">
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-[0.04em] text-ink-muted uppercase">
            System Status
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-ink-secondary">
              <Database aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted" />
              PostgreSQL
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                dbOnline ? 'text-accent' : 'text-warn'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${dbOnline ? 'bg-accent' : 'bg-warn'}`}
              />
              {health ? (dbOnline ? 'Connected' : 'Offline') : 'Checking'}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-ink-secondary">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-ai" />
              Gemini API
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                geminiReady ? 'text-ai' : 'text-ink-muted'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${geminiReady ? 'bg-ai' : 'bg-line-strong'}`}
              />
              {health ? (geminiReady ? 'Ready' : 'Optional') : 'Checking'}
            </span>
          </div>
        </div>

        <div className="space-y-1.5 border-t border-line/80 pt-3 text-[11px] text-ink-muted">
          <div className="flex items-center justify-between">
            <span>Optimize &amp; save</span>
            <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
              Ctrl ↵
            </kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>Search history</span>
            <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
              /
            </kbd>
          </div>
        </div>
      </div>
    </aside>
  );
}
