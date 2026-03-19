"use client";

import { motion } from "framer-motion";
import { GripVertical } from "lucide-react";

interface KanbanCard {
  id: string;
  title: string;
  subtitle?: string;
  score?: number;
  note?: string;
  tags?: string[];
}

interface KanbanColumn {
  id: string;
  name: string;
  cards: KanbanCard[];
}

interface KanbanBoardProps {
  columns: KanbanColumn[];
}

const COLUMN_ACCENTS: Record<string, string> = {
  new: "#6366f1",
  contacted: "#8b5cf6",
  qualified: "#f59e0b",
  won: "#22c55e",
  lost: "#ef4444",
};

function getAccent(name: string): string {
  return COLUMN_ACCENTS[name.toLowerCase()] || "#DA4E24";
}

function ScoreRing({ score }: { score: number }) {
  const r = 13;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  const color = score >= 70 ? "#22c55e" : score >= 40 ? "#f59e0b" : "#ef4444";

  return (
    <div className="relative w-9 h-9 flex-shrink-0">
      <svg width="36" height="36" className="-rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="3" />
        <motion.circle
          cx="18" cy="18" r={r} fill="none"
          stroke={color} strokeWidth="3"
          strokeDasharray={circ}
          strokeLinecap="round"
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.8, ease: "easeOut", delay: 0.3 }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[9px] font-bold tabular-nums" style={{ color }}>{score}</span>
      </div>
    </div>
  );
}

export default function KanbanBoard({ columns }: KanbanBoardProps) {
  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid gap-3 min-w-[800px]" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(200px, 1fr))` }}>
        {columns.map((col, ci) => {
          const accent = getAccent(col.name);
          return (
            <motion.div
              key={col.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: ci * 0.08 }}
              className="space-y-2.5"
            >
              {/* Column header */}
              <div className="flex items-center gap-2.5 px-1">
                <div className="w-2 h-2 rounded-full" style={{ background: accent }} />
                <span className="text-xs font-semibold text-white/80 flex-1">{col.name}</span>
                <span
                  className="text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-md"
                  style={{ background: `${accent}15`, color: accent }}
                >
                  {col.cards.length}
                </span>
              </div>

              {/* Cards */}
              <div className="space-y-2">
                {col.cards.map((card, ki) => (
                  <motion.div
                    key={card.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: ci * 0.08 + ki * 0.05 }}
                    className="group rounded-xl border border-white/[0.06] bg-gradient-to-b from-white/[0.025] to-transparent p-3.5 space-y-2.5 hover:border-white/[0.12] hover:shadow-lg hover:shadow-black/20 transition-all duration-200 cursor-default"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <GripVertical className="w-3.5 h-3.5 text-white/[0.08] group-hover:text-white/20 mt-0.5 flex-shrink-0 transition-colors" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-white leading-tight truncate">{card.title}</p>
                          {card.subtitle && (
                            <p className="text-[10px] text-white/35 mt-0.5 truncate">{card.subtitle}</p>
                          )}
                        </div>
                      </div>
                      {card.score !== undefined && <ScoreRing score={card.score} />}
                    </div>

                    {card.note && (
                      <p className="text-[10px] text-white/30 leading-relaxed line-clamp-2 pl-5">{card.note}</p>
                    )}

                    {card.tags && card.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pl-5">
                        {card.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[9px] px-2 py-0.5 rounded-full bg-white/[0.03] text-white/35 border border-white/[0.06] font-medium"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
