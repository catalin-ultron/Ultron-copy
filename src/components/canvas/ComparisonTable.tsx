"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ExternalLink, TrendingUp, TrendingDown, Minus } from "lucide-react";

interface DimensionValue {
  value: string;
  score?: number;
  source_url?: string;
}

interface Entity {
  name: string;
  logo?: string;
  dimensions: Record<string, DimensionValue>;
}

interface ComparisonTableProps {
  entities: Entity[];
}

function getScoreGrade(score?: number) {
  if (score === undefined) return { label: "—", color: "text-white/30", bg: "", icon: Minus };
  if (score >= 8) return { label: "Excellent", color: "text-emerald-400", bg: "bg-emerald-500/[0.07]", icon: TrendingUp };
  if (score >= 6) return { label: "Good", color: "text-sky-400", bg: "bg-sky-500/[0.07]", icon: TrendingUp };
  if (score >= 4) return { label: "Fair", color: "text-amber-400", bg: "bg-amber-500/[0.07]", icon: Minus };
  return { label: "Weak", color: "text-red-400", bg: "bg-red-500/[0.07]", icon: TrendingDown };
}

function ScoreBar({ score }: { score?: number }) {
  if (score === undefined) return null;
  const pct = score * 10;
  const color = score >= 8 ? "#34d399" : score >= 6 ? "#38bdf8" : score >= 4 ? "#fbbf24" : "#f87171";
  return (
    <div className="w-full h-1 rounded-full bg-white/[0.04] mt-1.5 overflow-hidden">
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
      />
    </div>
  );
}

export default function ComparisonTable({ entities }: ComparisonTableProps) {
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);

  if (entities.length === 0) return null;
  const dimensions = Object.keys(entities[0].dimensions);

  // Find winner per dimension
  const winners: Record<string, string> = {};
  dimensions.forEach((dim) => {
    let best = -1;
    let bestName = "";
    entities.forEach((e) => {
      const s = e.dimensions[dim]?.score ?? -1;
      if (s > best) { best = s; bestName = e.name; }
    });
    if (best > 0) winners[dim] = bestName;
  });

  return (
    <div className="space-y-4">
      {/* Entity Headers */}
      <div className="grid gap-3" style={{ gridTemplateColumns: `180px repeat(${entities.length}, 1fr)` }}>
        <div />
        {entities.map((entity, i) => (
          <motion.div
            key={entity.name}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-center gap-3 px-4 py-3 rounded-xl bg-gradient-to-b from-white/[0.04] to-transparent border border-white/[0.06]"
          >
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-white/[0.1] to-white/[0.03] border border-white/[0.08] flex items-center justify-center text-sm font-bold text-white/70">
              {entity.name[0]}
            </div>
            <div>
              <p className="text-sm font-semibold text-white">{entity.name}</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Dimension Rows */}
      <div className="rounded-xl border border-white/[0.06] overflow-hidden">
        {dimensions.map((dim, di) => (
          <motion.div
            key={dim}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: di * 0.05 }}
            className={cn(
              "grid gap-0 items-stretch",
              di < dimensions.length - 1 && "border-b border-white/[0.04]"
            )}
            style={{ gridTemplateColumns: `180px repeat(${entities.length}, 1fr)` }}
          >
            {/* Dimension label */}
            <div className="px-4 py-3.5 flex items-center border-r border-white/[0.04] bg-white/[0.01]">
              <span className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                {dim.replace(/_/g, " ")}
              </span>
            </div>

            {/* Entity cells */}
            {entities.map((entity, ei) => {
              const cell = entity.dimensions[dim];
              if (!cell) return <div key={entity.name} className="px-4 py-3.5 text-xs text-white/20">—</div>;

              const grade = getScoreGrade(cell.score);
              const isWinner = winners[dim] === entity.name;
              const cellKey = `${entity.name}-${dim}`;
              const isHovered = hoveredCell === cellKey;

              return (
                <div
                  key={entity.name}
                  className={cn(
                    "px-4 py-3.5 relative transition-colors duration-200",
                    grade.bg,
                    ei < entities.length - 1 && "border-r border-white/[0.04]",
                    isHovered && "bg-white/[0.03]"
                  )}
                  onMouseEnter={() => setHoveredCell(cellKey)}
                  onMouseLeave={() => setHoveredCell(null)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-white/80 leading-relaxed">{cell.value}</p>
                      <ScoreBar score={cell.score} />
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {cell.score !== undefined && (
                        <span className={cn("text-[11px] font-bold tabular-nums", grade.color)}>
                          {cell.score}
                        </span>
                      )}
                      {isWinner && (
                        <span className="text-[8px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold border border-emerald-500/20">
                          TOP
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Source tooltip */}
                  {cell.source_url && isHovered && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="absolute z-20 bottom-full left-4 mb-2 flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] bg-[#16161b] border border-white/[0.1] rounded-lg text-white/50 shadow-2xl shadow-black/40"
                    >
                      <ExternalLink className="w-2.5 h-2.5" />
                      {cell.source_url}
                    </motion.div>
                  )}
                </div>
              );
            })}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
