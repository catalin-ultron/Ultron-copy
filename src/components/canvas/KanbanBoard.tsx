"use client";

import React from "react";
import { motion } from "framer-motion";
import { GripVertical, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function columnAvgScore(cards: KanbanCard[]): number | null {
  const scored = cards.filter((c) => c.score !== undefined);
  if (scored.length === 0) return null;
  return Math.round(scored.reduce((sum, c) => sum + c.score!, 0) / scored.length);
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ScoreRing({
  score,
  delay,
}: {
  score: number;
  delay: number;
}) {
  const r = 13;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  const color = score >= 70 ? "#22c55e" : score >= 40 ? "#f59e0b" : "#ef4444";

  return (
    <div className="relative w-9 h-9 flex-shrink-0">
      <svg width="36" height="36" className="-rotate-90">
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.04)"
          strokeWidth="3"
        />
        <motion.circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeDasharray={circ}
          strokeLinecap="round"
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.8, ease: "easeOut", delay }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span
          className="text-[9px] font-bold tabular-nums"
          style={{ color }}
        >
          {score}
        </span>
      </div>
    </div>
  );
}

function InsightsSection({ insights }: { insights: string[] }) {
  return (
    <div className="mt-6 rounded-xl border border-amber-500/[0.08] bg-amber-500/[0.04] p-4">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400/70">
        <Lightbulb className="h-3.5 w-3.5" />
        Key Insights
      </div>
      <ul className="space-y-2.5">
        {insights.map((insight, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/50" />
            <span className="text-sm leading-relaxed text-white/60">
              {insight}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function KanbanBoard({ columns, insights }: KanbanBoardProps) {
  return (
    <div className="w-full">
      {/* Scrollable board */}
      <div className="overflow-x-auto pb-2">
        <div
          className="grid gap-4 min-w-[800px]"
          style={{
            gridTemplateColumns: `repeat(${columns.length}, minmax(220px, 1fr))`,
          }}
        >
          {columns.map((col, ci) => {
            const accent = getAccent(col.name);
            const avg = columnAvgScore(col.cards);

            return (
              <motion.div
                key={col.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: ci * 0.1, duration: 0.4, ease: "easeOut" }}
                className="flex flex-col gap-3"
              >
                {/* Column header */}
                <div className="flex items-center gap-2.5 px-1">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: accent }}
                  />
                  <span className="text-xs font-semibold text-white/80 flex-1 uppercase tracking-wide">
                    {col.name}
                  </span>
                  <span
                    className="text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-md"
                    style={{ background: `${accent}15`, color: accent }}
                  >
                    {col.cards.length}
                  </span>
                </div>

                {/* Column stats */}
                {avg !== null && (
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[10px] text-white/25">
                      Avg Score
                    </span>
                    <span
                      className="text-[10px] font-bold tabular-nums"
                      style={{ color: accent }}
                    >
                      {avg}
                    </span>
                  </div>
                )}

                {/* Cards */}
                <div className="space-y-2.5">
                  {col.cards.map((card, ki) => (
                    <motion.div
                      key={card.id}
                      initial={{ opacity: 0, scale: 0.95, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{
                        delay: ci * 0.1 + ki * 0.06,
                        duration: 0.35,
                        ease: "easeOut",
                      }}
                      className={cn(
                        "group relative rounded-xl border border-white/[0.06]",
                        "bg-gradient-to-b from-white/[0.03] to-transparent",
                        "p-4 min-h-[100px] flex flex-col gap-2.5",
                        "hover:border-white/[0.12] hover:shadow-lg hover:shadow-black/20",
                        "transition-all duration-200 cursor-default",
                      )}
                    >
                      {/* Accent top border */}
                      <div
                        className="absolute top-0 left-3 right-3 h-[1px]"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${accent}40, transparent)`,
                        }}
                      />

                      {/* Title row */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <GripVertical className="w-3.5 h-3.5 text-white/[0.06] group-hover:text-white/25 mt-0.5 flex-shrink-0 transition-colors duration-200" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-medium text-white leading-tight truncate">
                              {card.title}
                            </p>
                            {card.subtitle && (
                              <p className="text-[10px] text-white/35 mt-0.5 truncate">
                                {card.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                        {card.score !== undefined && (
                          <ScoreRing
                            score={card.score}
                            delay={ci * 0.1 + ki * 0.06 + 0.2}
                          />
                        )}
                      </div>

                      {/* Note */}
                      {card.note && (
                        <p className="text-[10px] text-white/30 leading-relaxed line-clamp-2 pl-[22px]">
                          {card.note}
                        </p>
                      )}

                      {/* Tags */}
                      {card.tags && card.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pl-[22px] mt-auto">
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

                  {/* Empty column placeholder */}
                  {col.cards.length === 0 && (
                    <div className="rounded-xl border border-dashed border-white/[0.06] p-6 flex items-center justify-center min-h-[100px]">
                      <span className="text-[10px] text-white/15">
                        No cards
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Insights */}
      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
