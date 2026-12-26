import { useMemo, useState } from 'react';
import { Lock, Pin, RotateCcw, Trash2 } from 'lucide-react';
import type {
  OverrideAction,
  SentenceGraph as SentenceGraphType,
  SentenceNode,
  SentenceRole,
} from '../types';
import { StatusPill } from './ui';

interface SentenceGraphProps {
  graph: SentenceGraphType;
  onOverrideChange: (nodeId: string, action: OverrideAction) => void;
  onResetOverrides: () => void;
  busy?: boolean;
}

const ROLE_STYLES: Record<SentenceRole, { fill: string; stroke: string; label: string }> = {
  constraint: { fill: '#EEF2FF', stroke: '#3730A3', label: 'Constraint' },
  format: { fill: '#ECFEFF', stroke: '#0E7490', label: 'Format' },
  instruction: { fill: '#ECFDF5', stroke: '#047857', label: 'Instruction' },
  code: { fill: '#EEECE6', stroke: '#3F3C36', label: 'Code' },
  example: { fill: '#FFFBEB', stroke: '#B45309', label: 'Example' },
  context: { fill: '#FFFFFF', stroke: '#625D54', label: 'Context' },
  filler: { fill: '#FFF1F2', stroke: '#BE123C', label: 'Filler' },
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

    return graph.nodes.map((node, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const pull = 1 - node.score * 0.24;
      return {
        ...node,
        x: cx + Math.cos(angle) * rx * pull,
        y: cy + Math.sin(angle) * ry * pull,
        r: 17 + node.score * 15,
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
  const hoveredEdge = hoveredEdgeIdx !== null ? graph.edges[hoveredEdgeIdx] : null;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-secondary tabular-nums">
          TextRank converged in{' '}
          <strong className="font-mono font-semibold text-ink">{graph.iterations}</strong>{' '}
          iterations (damping {graph.dampingFactor}, {graph.nodes.length} nodes,{' '}
          {graph.edges.length} edges). Select any node to inspect or override.
        </p>
        {hasOverrides && (
          <button
            type="button"
            onClick={onResetOverrides}
            disabled={busy}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            Reset Overrides
          </button>
        )}
      </div>

      {/* Role legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-medium text-ink-secondary">
        {(Object.keys(ROLE_STYLES) as SentenceRole[]).map((role) => (
          <span key={role} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full border"
              style={{
                backgroundColor: ROLE_STYLES[role].fill,
                borderColor: ROLE_STYLES[role].stroke,
              }}
            />
            {ROLE_STYLES[role].label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full border border-dashed border-danger bg-surface"
          />
          Pruned
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Interactive SVG Graph */}
        <div className="workbench-grid relative min-w-0 overflow-hidden rounded-lg border border-line xl:col-span-7">
          {positioned.length === 0 ? (
            <div className="flex h-80 items-center justify-center p-6 text-center text-xs text-ink-muted">
              Run an optimization to visualize the sentence relationship graph.
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Sentence relationship graph with ${graph.nodes.length} nodes and ${graph.edges.length} similarity edges`}
              className="h-[340px] w-full select-none sm:h-[390px]"
            >
              {/* Similarity edges */}
              {graph.edges.map((edge, idx) => {
                const s = nodeMap.get(edge.source);
                const t = nodeMap.get(edge.target);
                if (!s || !t) return null;
                const active =
                  selectedNode &&
                  (edge.source === selectedNode.id || edge.target === selectedNode.id);
                const hovered = hoveredEdgeIdx === idx;
                return (
                  <g
                    key={`${edge.source}-${edge.target}`}
                    onMouseEnter={() => setHoveredEdgeIdx(idx)}
                    onMouseLeave={() => setHoveredEdgeIdx(null)}
                    className="cursor-pointer"
                  >
                    <line
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke="transparent"
                      strokeWidth={14}
                    />
                    <line
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={hovered ? '#047857' : active ? '#3730A3' : '#8A8478'}
                      strokeOpacity={hovered ? 0.95 : active ? 0.72 : 0.35}
                      strokeWidth={hovered ? 3.5 : 1 + edge.weight * 4}
                    />
                  </g>
                );
              })}

              {/* Sentence nodes */}
              {positioned.map((node) => {
                const style = ROLE_STYLES[node.role];
                const isSelected = selectedNode?.id === node.id;
                const excluded = !node.included;
                const strokeColor =
                  node.override === 'keep'
                    ? '#047857'
                    : node.override === 'remove'
                      ? '#BE123C'
                      : style.stroke;

                return (
                  <g
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Sentence S${node.index + 1}, ${style.label}, PageRank ${Math.round(node.score * 100)}%, ${excluded ? 'pruned' : 'included'}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(node.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={node.r + 6}
                        fill="none"
                        stroke="#161614"
                        strokeWidth={2}
                        strokeDasharray="4 3"
                      />
                    )}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.r}
                      fill={excluded ? '#FFFFFF' : style.fill}
                      stroke={strokeColor}
                      strokeWidth={node.override !== 'auto' ? 2.8 : 1.8}
                      strokeDasharray={excluded ? '4 3' : undefined}
                      opacity={excluded ? 0.72 : 1}
                    />
                    <text
                      x={node.x}
                      y={node.y - 2}
                      textAnchor="middle"
                      className="fill-ink font-mono text-[11px] font-bold"
                    >
                      S{node.index + 1}
                    </text>
                    <text
                      x={node.x}
                      y={node.y + 11}
                      textAnchor="middle"
                      className="fill-ink-secondary font-mono text-[10px] font-medium tabular-nums"
                    >
                      {Math.round(node.score * 100)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          {/* Fixed footer bar for edge inspection (never clips on mobile) */}
          <div className="flex min-h-[34px] min-w-0 items-center justify-between border-t border-line bg-surface px-3.5 py-1.5 text-[11px] text-ink-secondary">
            {hoveredEdge ? (
              <span className="break-words tabular-nums">
                Edge{' '}
                <strong className="font-mono text-ink">
                  {hoveredEdge.source.toUpperCase()} ↔ {hoveredEdge.target.toUpperCase()}
                </strong>{' '}
                · weight <strong className="font-mono text-accent">{hoveredEdge.weight.toFixed(2)}</strong>{' '}
                · shared: {hoveredEdge.sharedTerms.join(', ')}
              </span>
            ) : (
              <span>Hover or tap an edge to inspect similarity weight and shared terms.</span>
            )}
          </div>
        </div>

        {/* Selected Node Inspector & Override Controls */}
        <div className="flex min-w-0 flex-col gap-3.5 rounded-lg border border-line bg-surface p-4 xl:col-span-5">
          {selectedNode ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-ink">
                      Sentence S{selectedNode.index + 1}
                    </span>
                    <StatusPill tone={selectedNode.role === 'filler' ? 'danger' : 'neutral'}>
                      {ROLE_STYLES[selectedNode.role].label}
                    </StatusPill>
                    {selectedNode.isCritical && (
                      <StatusPill tone="ai">
                        <Lock aria-hidden="true" className="h-2.5 w-2.5" />
                        Critical
                      </StatusPill>
                    )}
                  </div>
                  <div className="mt-1.5 text-xs text-ink-secondary tabular-nums">
                    PageRank <strong className="font-mono text-ink">{Math.round(selectedNode.score * 100)}%</strong> ·{' '}
                    {selectedNode.tokens} est. tok · {selectedNode.degree} edge(s)
                  </div>
                </div>
                <StatusPill tone={selectedNode.included ? 'success' : 'danger'}>
                  {selectedNode.included ? 'Included' : 'Pruned'}
                </StatusPill>
              </div>

              <div className="max-h-36 overflow-auto rounded-lg border border-line bg-surface-subtle p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-ink">
                {selectedNode.text}
              </div>

              {selectedNode.criticalReasons.length > 0 && (
                <div className="text-xs font-medium text-ai">
                  Protected signals: {selectedNode.criticalReasons.join(' · ')}
                </div>
              )}

              <div className="min-w-0">
                <div className="mb-1.5 text-[11px] font-semibold text-ink-secondary">
                  Manual override (recomputes prompt via backend)
                </div>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Sentence override">
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={selectedNode.override === 'keep'}
                    onClick={() => onOverrideChange(selectedNode.id, 'keep')}
                    className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1 rounded-lg border px-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      selectedNode.override === 'keep'
                        ? 'border-accent bg-accent text-white'
                        : 'border-line bg-surface text-ink-secondary hover:border-accent-line hover:bg-accent-soft hover:text-accent'
                    }`}
                  >
                    <Pin aria-hidden="true" className="h-3.5 w-3.5" />
                    Pin
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={selectedNode.override === 'auto'}
                    onClick={() => onOverrideChange(selectedNode.id, 'auto')}
                    className={`min-h-[40px] min-w-0 rounded-lg border px-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      selectedNode.override === 'auto'
                        ? 'border-ink bg-ink text-white'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={selectedNode.override === 'remove'}
                    onClick={() => onOverrideChange(selectedNode.id, 'remove')}
                    className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1 rounded-lg border px-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      selectedNode.override === 'remove'
                        ? 'border-danger bg-danger text-white'
                        : 'border-line bg-surface text-ink-secondary hover:border-danger-line hover:bg-danger-soft hover:text-danger'
                    }`}
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    Drop
                  </button>
                </div>
              </div>

              <div className="border-t border-line pt-3">
                <div className="mb-2 text-[11px] font-semibold tracking-[0.03em] text-ink-muted uppercase">
                  Ranked Sentences
                </div>
                <div className="max-h-40 space-y-1 overflow-auto pr-1">
                  {[...graph.nodes]
                    .sort((a, b) => b.score - a.score)
                    .map((n) => {
                      const active = selectedNode.id === n.id;
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => setSelectedId(n.id)}
                          className={`flex min-h-[34px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-1 text-left text-xs transition-colors ${
                            active
                              ? 'bg-surface-muted font-semibold text-ink'
                              : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                          }`}
                        >
                          <span className="min-w-0 flex-1 truncate">
                            <span className="mr-1.5 font-mono font-semibold text-ink">
                              S{n.index + 1}
                            </span>
                            {n.text.replace(/\s+/g, ' ').slice(0, 46)}
                          </span>
                          <span
                            className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                              !n.included ? 'text-danger' : 'text-accent'
                            }`}
                          >
                            {Math.round(n.score * 100)}%
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-ink-muted">Select a sentence node to inspect details.</div>
          )}
        </div>
      </div>
    </div>
  );
}
