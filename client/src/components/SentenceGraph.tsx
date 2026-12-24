import { useMemo, useState } from 'react';
import { Lock, Pin, RotateCcw, Trash2 } from 'lucide-react';
import type { OverrideAction, SentenceGraph as SentenceGraphType, SentenceNode, SentenceRole } from '../types';

interface SentenceGraphProps {
  graph: SentenceGraphType;
  onOverrideChange: (nodeId: string, action: OverrideAction) => void;
  onResetOverrides: () => void;
  busy?: boolean;
}

const ROLE_STYLES: Record<SentenceRole, { fill: string; stroke: string; badge: string; label: string }> = {
  constraint: { fill: '#EEF2FF', stroke: '#4F46E5', badge: 'bg-indigo-100 text-indigo-800', label: 'Constraint' },
  format: { fill: '#ECFEFF', stroke: '#0891B2', badge: 'bg-cyan-100 text-cyan-800', label: 'Format' },
  instruction: { fill: '#ECFDF5', stroke: '#059669', badge: 'bg-emerald-100 text-emerald-800', label: 'Instruction' },
  code: { fill: '#F1F5F9', stroke: '#334155', badge: 'bg-slate-200 text-slate-800', label: 'Code' },
  example: { fill: '#FFFBEB', stroke: '#D97706', badge: 'bg-amber-100 text-amber-800', label: 'Example' },
  context: { fill: '#F8FAFC', stroke: '#64748B', badge: 'bg-slate-100 text-slate-700', label: 'Context' },
  filler: { fill: '#FFF1F2', stroke: '#E11D48', badge: 'bg-rose-100 text-rose-800', label: 'Filler' },
};

interface PositionedNode extends SentenceNode {
  x: number;
  y: number;
  r: number;
}

export function SentenceGraph({
  graph,
  onOverrideChange,
  onResetOverrides,
  busy,
}: SentenceGraphProps) {
  const [selectedId, setSelectedId] = useState<string | null>(graph.nodes[0]?.id ?? null);
  const [hoveredEdgeIdx, setHoveredEdgeIdx] = useState<number | null>(null);

  const width = 620;
  const height = 400;
  const cx = width / 2;
  const cy = height / 2;

  const positioned = useMemo<PositionedNode[]>(() => {
    const n = graph.nodes.length;
    if (n === 0) return [];
    const rx = Math.min(230, 120 + n * 10);
    const ry = Math.min(148, 86 + n * 6);

    // Deterministic radial layout sorted gently with minor PageRank centrality pull
    return graph.nodes.map((node, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const pull = 1 - node.score * 0.24; // higher PageRank sits slightly closer to center
      return {
        ...node,
        x: cx + Math.cos(angle) * rx * pull,
        y: cy + Math.sin(angle) * ry * pull,
        r: 15 + node.score * 16,
      };
    });
  }, [graph.nodes]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (const n of positioned) map.set(n.id, n);
    return map;
  }, [positioned]);

  const selectedNode = nodeMap.get(selectedId ?? '') ?? positioned[0] ?? null;
  const hasOverrides = graph.nodes.some((n) => n.override !== 'auto');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-600">
          TextRank / PageRank converged in{' '}
          <span className="font-mono font-semibold text-slate-900">{graph.iterations}</span>{' '}
          iteration(s) (d={graph.dampingFactor}, {graph.nodes.length} nodes, {graph.edges.length}{' '}
          edges). Click any node to inspect or override.
        </div>
        {hasOverrides && (
          <button
            onClick={onResetOverrides}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Overrides
          </button>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(ROLE_STYLES) as SentenceRole[]).map((role) => (
          <span
            key={role}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${ROLE_STYLES[role].badge}`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: ROLE_STYLES[role].stroke }}
            />
            {ROLE_STYLES[role].label}
          </span>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        {/* Interactive SVG Graph */}
        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 xl:col-span-3">
          {positioned.length === 0 ? (
            <div className="flex h-80 items-center justify-center text-xs text-slate-500">
              Run an optimization to visualize the sentence relationship graph.
            </div>
          ) : (
            <svg viewBox={`0 0 ${width} ${height}`} className="h-[380px] w-full select-none">
              <defs>
                <pattern id="dotGrid" width="22" height="22" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="#e2e8f0" />
                </pattern>
              </defs>
              <rect width={width} height={height} fill="url(#dotGrid)" />

              {/* Edges */}
              {graph.edges.map((edge, idx) => {
                const s = nodeMap.get(edge.source);
                const t = nodeMap.get(edge.target);
                if (!s || !t) return null;
                const active =
                  selectedNode && (edge.source === selectedNode.id || edge.target === selectedNode.id);
                const hovered = hoveredEdgeIdx === idx;
                return (
                  <g
                    key={idx}
                    onMouseEnter={() => setHoveredEdgeIdx(idx)}
                    onMouseLeave={() => setHoveredEdgeIdx(null)}
                    className="cursor-pointer"
                  >
                    <line
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={hovered ? '#059669' : active ? '#4F46E5' : '#94A3B8'}
                      strokeOpacity={hovered ? 0.95 : active ? 0.65 : 0.28}
                      strokeWidth={hovered ? 3.5 : 1 + edge.weight * 4}
                    />
                  </g>
                );
              })}

              {/* Nodes */}
              {positioned.map((node) => {
                const style = ROLE_STYLES[node.role];
                const isSelected = selectedNode?.id === node.id;
                const excluded = !node.included;
                return (
                  <g
                    key={node.id}
                    onClick={() => setSelectedId(node.id)}
                    className="cursor-pointer transition-transform"
                  >
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={node.r + 6}
                        fill="none"
                        stroke="#0F172A"
                        strokeWidth={2}
                        strokeDasharray="4 3"
                      />
                    )}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.r}
                      fill={excluded ? '#FFFFFF' : style.fill}
                      stroke={node.override === 'keep' ? '#059669' : node.override === 'remove' ? '#E11D48' : style.stroke}
                      strokeWidth={node.override !== 'auto' ? 3 : 2}
                      strokeDasharray={excluded ? '4 3' : undefined}
                      opacity={excluded ? 0.58 : 1}
                    />
                    <text
                      x={node.x}
                      y={node.y - 2}
                      textAnchor="middle"
                      className="fill-slate-900 font-mono text-[11px] font-bold"
                    >
                      S{node.index + 1}
                    </text>
                    <text
                      x={node.x}
                      y={node.y + 11}
                      textAnchor="middle"
                      className="fill-slate-600 font-mono text-[9px]"
                    >
                      {Math.round(node.score * 100)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          {hoveredEdgeIdx !== null && graph.edges[hoveredEdgeIdx] && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-slate-900/90 px-3 py-1.5 text-[11px] text-white shadow">
              Edge weight:{' '}
              <span className="font-mono font-semibold">
                {graph.edges[hoveredEdgeIdx].weight.toFixed(2)}
              </span>{' '}
              · Shared: {graph.edges[hoveredEdgeIdx].sharedTerms.join(', ')}
            </div>
          )}
        </div>

        {/* Selected Node Inspector & Override Controls */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:col-span-2">
          {selectedNode ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      Sentence S{selectedNode.index + 1}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${ROLE_STYLES[selectedNode.role].badge}`}
                    >
                      {ROLE_STYLES[selectedNode.role].label}
                    </span>
                    {selectedNode.isCritical && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        <Lock className="h-2.5 w-2.5" /> Critical
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    PageRank: <strong className="font-mono">{Math.round(selectedNode.score * 100)}%</strong> ·{' '}
                    {selectedNode.tokens} est. tokens · {selectedNode.degree} edge(s)
                  </div>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                    selectedNode.included
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {selectedNode.included ? 'Included' : 'Pruned'}
                </span>
              </div>

              <div className="max-h-36 overflow-auto rounded-lg border border-slate-100 bg-slate-50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
                {selectedNode.text}
              </div>

              {selectedNode.criticalReasons.length > 0 && (
                <div className="text-[11px] text-indigo-700">
                  Protected signals: {selectedNode.criticalReasons.join(' · ')}
                </div>
              )}

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-600">
                  Manual Override (recomputes prompt via backend)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    disabled={busy}
                    onClick={() => onOverrideChange(selectedNode.id, 'keep')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                      selectedNode.override === 'keep'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" /> Pin
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => onOverrideChange(selectedNode.id, 'auto')}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                      selectedNode.override === 'auto'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => onOverrideChange(selectedNode.id, 'remove')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                      selectedNode.override === 'remove'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Drop
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2">
                <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  All Sentences (ranked by importance)
                </div>
                <div className="max-h-36 space-y-1 overflow-auto pr-1">
                  {[...graph.nodes]
                    .sort((a, b) => b.score - a.score)
                    .map((n) => (
                      <button
                        key={n.id}
                        onClick={() => setSelectedId(n.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] transition ${
                          selectedNode.id === n.id
                            ? 'bg-slate-900 text-white'
                            : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold">S{n.index + 1}</span>{' '}
                          {n.text.replace(/\s+/g, ' ').slice(0, 44)}
                        </span>
                        <span
                          className={`shrink-0 font-mono font-semibold ${
                            !n.included ? 'text-rose-400' : selectedNode.id === n.id ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        >
                          {Math.round(n.score * 100)}%
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">Select a sentence node to inspect details.</div>
          )}
        </div>
      </div>
    </div>
  );
}
