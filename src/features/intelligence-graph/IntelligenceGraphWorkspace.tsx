import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ListTree, Network } from 'lucide-react';
import { buildIntelligenceGraph } from '../../shared/intelligenceGraph.ts';
import type {
  ActiveSessionAnalysis,
  GraphNodeCategory,
  IntelligenceGraphNode,
  WorkspaceId,
} from '../../shared/types.ts';

interface IntelligenceGraphWorkspaceProps {
  activeSession: ActiveSessionAnalysis | null;
  onOpenWorkspace: (id: WorkspaceId) => void;
}

const CATEGORY_ORDER: GraphNodeCategory[] = [
  'source',
  'phrase',
  'url',
  'tactic',
  'url_indicator',
  'action',
  'risk',
  'precaution',
];

const CATEGORY_TITLES: Record<GraphNodeCategory, string> = {
  source: 'Evidence Source',
  phrase: 'Suspicious Phrases',
  url: 'Extracted URLs',
  tactic: 'Scam Tactics',
  url_indicator: 'URL Indicators',
  action: 'Requested Actions',
  risk: 'Risk Finding',
  precaution: 'Precautions',
};

const NODE_STYLE: Record<GraphNodeCategory, string> = {
  source: 'border-[#00D4FF]/40 bg-slate-900/80 text-cyan-100',
  phrase: 'border-[#00D4FF]/25 bg-[#0F172A]/90 text-slate-100',
  url: 'border-[#00D4FF]/40 bg-slate-900/80 text-sky-100',
  tactic: 'border-[#00D4FF]/40 bg-slate-900/90/80 text-slate-200',
  url_indicator: 'border-amber-400/50 bg-amber-950/35 text-amber-100',
  action: 'border-amber-400/55 bg-amber-950/40 text-amber-100',
  risk: 'border-red-400/60 bg-red-950/45 text-red-100',
  precaution: 'border-[#39FF14]/45 bg-emerald-950/35/80 text-[#5BFF7F]',
};

const COLUMN_GROUPS: GraphNodeCategory[][] = [
  ['source'],
  ['phrase', 'url'],
  ['tactic', 'url_indicator'],
  ['action', 'risk'],
  ['precaution'],
];

export function IntelligenceGraphWorkspace({
  activeSession,
  onOpenWorkspace,
}: IntelligenceGraphWorkspaceProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<GraphNodeCategory | 'all'>('all');
  const [viewMode, setViewMode] = useState<'interactive' | 'accessible_text'>('interactive');

  const graph = useMemo(() => {
    if (!activeSession) return null;
    return buildIntelligenceGraph(activeSession);
  }, [activeSession]);

  if (!activeSession || !graph) {
    return (
      <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-8 text-center space-y-5">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-[#00D4FF]/15 to-[#39FF14]/15 border border-[#00D4FF]/40 text-[#39FF14] mx-auto">
          <Network className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h1 className="text-2xl font-semibold text-white">
            Explainable Scam Intelligence Graph
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Run any check in Message Analysis, Multi-Modal Intel, Conversation Intel, or UPI Safety first. PAUSE will map every real finding, phrase, URL indicator, and precaution here.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenWorkspace('message')}
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] text-slate-950 text-sm font-semibold"
          >
            Check a message first
          </button>
          <button
            type="button"
            onClick={() => onOpenWorkspace('upi')}
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-[#00D4FF]/25 text-[#38E8FF] text-sm font-medium"
          >
            Check a UPI request
          </button>
        </div>
      </section>
    );
  }

  // Compute clean deterministic coordinates for SVG nodes
  const positions = new Map<string, { x: number; y: number }>();
  const colWidth = 220;
  const colGap = 30;
  const svgWidth = COLUMN_GROUPS.length * colWidth + (COLUMN_GROUPS.length - 1) * colGap;

  let maxRows = 1;
  COLUMN_GROUPS.forEach((cats, colIdx) => {
    const colNodes = graph.nodes.filter((n) => cats.includes(n.category));
    maxRows = Math.max(maxRows, colNodes.length);
    colNodes.forEach((node, rowIdx) => {
      positions.set(node.id, {
        x: colIdx * (colWidth + colGap),
        y: 28 + rowIdx * 96,
      });
    });
  });

  const svgHeight = Math.max(340, 60 + maxRows * 96);
  const selectedNode: IntelligenceGraphNode =
    graph.nodes.find((n) => n.id === selectedNodeId) ??
    graph.nodes.find((n) => n.category === 'risk') ??
    graph.nodes[0];

  const connectedEdges = graph.edges.filter(
    (e) => e.from === selectedNode.id || e.to === selectedNode.id,
  );

  const visibleNodes =
    filterCategory === 'all'
      ? graph.nodes
      : graph.nodes.filter((n) => n.category === filterCategory);

  return (
    <div className="space-y-6">
      <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[#00D4FF]/25">
          <div>
            <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
              SYSTEM 4 · EXPLAINABLE SCAM INTELLIGENCE GRAPH
            </span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Evidence Relationship Map
            </h1>
            <p className="mt-1 text-sm text-slate-300">{graph.summaryText}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('interactive')}
              aria-pressed={viewMode === 'interactive'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium border transition-colors ${
                viewMode === 'interactive'
                  ? 'bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 border-[#00D4FF]/65 text-white'
                  : 'bg-[#060C18] border-[#00D4FF]/25 text-slate-300'
              }`}
            >
              <Network className="w-4 h-4 text-[#38E8FF]" aria-hidden="true" />
              <span>Interactive graph</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('accessible_text')}
              aria-pressed={viewMode === 'accessible_text'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium border transition-colors ${
                viewMode === 'accessible_text'
                  ? 'bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 border-[#00D4FF]/65 text-white'
                  : 'bg-[#060C18] border-[#00D4FF]/25 text-slate-300'
              }`}
            >
              <ListTree className="w-4 h-4 text-[#39FF14]" aria-hidden="true" />
              <span>Text relationship table</span>
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter graph node categories">
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            aria-pressed={filterCategory === 'all'}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              filterCategory === 'all'
                ? 'bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 border-[#00D4FF]/65 text-white'
                : 'bg-[#060C18] border-[#00D4FF]/25 text-slate-300'
            }`}
          >
            All ({graph.nodes.length})
          </button>
          {CATEGORY_ORDER.map((cat) => {
            const count = graph.nodes.filter((n) => n.category === cat).length;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                aria-pressed={filterCategory === cat}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  filterCategory === cat
                    ? 'bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 border-[#00D4FF]/65 text-white'
                    : 'bg-[#060C18] border-[#00D4FF]/25 text-slate-300'
                }`}
              >
                {CATEGORY_TITLES[cat]} ({count})
              </button>
            );
          })}
        </div>

        {viewMode === 'interactive' ? (
          <div className="overflow-x-auto rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
            <div
              className="relative"
              style={{ width: `${svgWidth}px`, minHeight: `${svgHeight}px` }}
            >
              {/* SVG Edges */}
              <svg
                width={svgWidth}
                height={svgHeight}
                className="absolute inset-0 pointer-events-none"
                aria-hidden="true"
              >
                {graph.edges.map((edge) => {
                  const fromPos = positions.get(edge.from);
                  const toPos = positions.get(edge.to);
                  if (!fromPos || !toPos) return null;

                  const isHighlighted =
                    edge.from === selectedNode.id || edge.to === selectedNode.id;

                  const x1 = fromPos.x + colWidth;
                  const y1 = fromPos.y + 34;
                  const x2 = toPos.x;
                  const y2 = toPos.y + 34;
                  const mx = (x1 + x2) / 2;

                  return (
                    <path
                      key={edge.id}
                      d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={isHighlighted ? '#39FF14' : 'rgba(0, 212, 255, 0.30)'}
                      strokeWidth={isHighlighted ? 2.4 : 1.2}
                    />
                  );
                })}
              </svg>

              {/* Interactive Node Buttons */}
              {visibleNodes.map((node) => {
                const pos = positions.get(node.id);
                if (!pos) return null;
                const isSelected = node.id === selectedNode.id;
                return (
                  <motion.button
                    key={node.id}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{
                      left: `${pos.x}px`,
                      top: `${pos.y}px`,
                      width: `${colWidth}px`,
                    }}
                    aria-pressed={isSelected}
                    className={`absolute rounded-xl border px-3 py-2.5 text-left transition-shadow ${
                      NODE_STYLE[node.category]
                    } ${isSelected ? 'ring-2 ring-blue-500 shadow-lg shadow-black/25' : ''}`}
                  >
                    <span className="block text-[10px] font-semibold tracking-wider opacity-80">
                      {CATEGORY_TITLES[node.category]}
                    </span>
                    <span className="block mt-0.5 text-xs font-medium leading-snug line-clamp-2">
                      {node.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Accessible Alternative Textual & Tabular Representation */
          <div className="space-y-3" aria-label="Accessible evidence relationship list">
            {visibleNodes.map((node) => {
              const related = graph.edges.filter(
                (e) => e.from === node.id || e.to === node.id,
              );
              return (
                <div
                  key={node.id}
                  className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{node.label}</span>
                    <span className="text-xs text-[#38E8FF]">
                      {CATEGORY_TITLES[node.category]} · Source: {node.sourceRef}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300">{node.detail}</p>
                  {related.length > 0 && (
                    <ul className="pt-2 border-t border-[#00D4FF]/25 text-xs text-slate-400 space-y-1">
                      {related.map((edge) => {
                        const otherId = edge.from === node.id ? edge.to : edge.from;
                        const otherNode = graph.nodes.find((n) => n.id === otherId);
                        if (!otherNode) return null;
                        return (
                          <li key={edge.id}>
                            {edge.from === node.id ? '→' : '←'} {edge.relation}:{' '}
                            <strong className="text-slate-200">{otherNode.label}</strong>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Selected Node Detail Inspector */}
        <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wider text-[#39FF14]">
              SELECTED NODE · {CATEGORY_TITLES[selectedNode.category]}
            </span>
            <span className="text-xs text-slate-400">Source: {selectedNode.sourceRef}</span>
          </div>
          <h2 className="text-lg font-semibold text-white">{selectedNode.label}</h2>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            {selectedNode.detail}
          </p>

          {connectedEdges.length > 0 && (
            <div className="pt-3 border-t border-[#00D4FF]/25 space-y-1.5">
              <span className="block text-xs font-semibold text-[#38E8FF]">
                Direct evidence connections:
              </span>
              <div className="flex flex-wrap gap-2">
                {connectedEdges.map((edge) => {
                  const targetId = edge.from === selectedNode.id ? edge.to : edge.from;
                  const target = graph.nodes.find((n) => n.id === targetId);
                  if (!target) return null;
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => setSelectedNodeId(target.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-[#00D4FF]/25 text-xs text-slate-200 transition-colors"
                    >
                      {edge.relation}: {target.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
