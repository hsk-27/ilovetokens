import { Activity, Database, History, Sparkles, SlidersHorizontal, Zap } from 'lucide-react';
import type { HealthStatus } from '../types';

export type ViewTab = 'studio' | 'history' | 'dashboard';

interface SidebarProps {
  activeTab: ViewTab;
  onChangeTab: (tab: ViewTab) => void;
  health: HealthStatus | null;
}

const NAV_ITEMS: Array<{ id: ViewTab; label: string; desc: string; icon: typeof SlidersHorizontal }> = [
  { id: 'studio', label: 'Optimizer Studio', desc: 'Edit, analyze & trace', icon: SlidersHorizontal },
  { id: 'history', label: 'History & Library', desc: 'Saved prompts & runs', icon: History },
  { id: 'dashboard', label: 'Dashboard', desc: 'Savings & activity', icon: Activity },
];

export function Sidebar({ activeTab, onChangeTab, health }: SidebarProps) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:w-64 lg:border-r lg:border-b-0">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-sm">
          <Zap className="h-5 w-5" />
        </div>
        <div>
          <div className="text-base font-bold tracking-tight text-slate-900">
            ILove<span className="text-emerald-600">Tokens</span>
          </div>
          <div className="text-[11px] font-medium text-slate-500">Prompt Optimization Studio</div>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-1 lg:flex-col lg:overflow-visible">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChangeTab(item.id)}
              className={`flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
              <div>
                <div className="text-sm font-semibold leading-tight">{item.label}</div>
                <div className={`text-[11px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                  {item.desc}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="hidden space-y-2 border-t border-slate-100 p-4 lg:block">
        <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
          System Status
        </div>
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-600">
            <Database className="h-3.5 w-3.5 text-slate-400" />
            PostgreSQL
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              health?.database.connected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                health?.database.connected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {health ? (health.database.connected ? 'Connected' : 'Offline') : 'Checking'}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
            Gemini API
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              health?.gemini.configured
                ? 'bg-indigo-50 text-indigo-700'
                : 'bg-slate-200/70 text-slate-600'
            }`}
          >
            {health ? (health.gemini.configured ? 'Ready' : 'Optional') : 'Checking'}
          </span>
        </div>
      </div>
    </aside>
  );
}
