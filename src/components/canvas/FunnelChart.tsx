"use client";

import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ArrowDown, Lightbulb } from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface FunnelStage {
  name: string;
  count: number;
  percentage: number;
}

interface FunnelChartProps {
  stages: FunnelStage[];
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const FUNNEL_COLORS = [
  "#22c55e",
  "#3b82f6",
  "#8b5cf6",
  "#f59e0b",
  "#f97316",
  "#ef4444",
];

function stageColor(index: number, total: number): string {
  if (total <= 1) return FUNNEL_COLORS[0];
  const ratio = index / (total - 1);
  const colorIdx = Math.round(ratio * (FUNNEL_COLORS.length - 1));
  return FUNNEL_COLORS[colorIdx];
}

function conversionRate(prev: number, current: number): number {
  if (prev === 0) return 0;
  return Math.round((current / prev) * 100);
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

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

function DropOffConnector({
  dropOff,
  conversion,
  color,
}: {
  dropOff: number;
  conversion: number;
  color: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.4, duration: 0.3 }}
      className="flex items-center justify-center gap-3 py-1.5"
    >
      <div className="flex items-center gap-1.5">
        <ArrowDown className="w-3 h-3 text-white/10" />
        <span className="text-[9px] font-bold text-red-400/60 tabular-nums">
          -{dropOff}% drop-off
        </span>
      </div>
      <div className="h-px w-6 bg-white/[0.06]" />
      <span
        className="text-[9px] font-bold tabular-nums px-1.5 py-0.5 rounded"
        style={{ background: `${color}12`, color }}
      >
        {conversion}% conv.
      </span>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function FunnelChart({ stages, insights }: FunnelChartProps) {
  return (
    <div className="w-full">
      <div className="space-y-0.5">
        {stages.map((stage, i) => {
          const color = stageColor(i, stages.length);
          // Progressive narrowing: top stage = 100%, bottom stage = min 30%
          const widthPct =
            stages.length <= 1
              ? 100
              : 100 - (i / (stages.length - 1)) * 70;
          const dropOff =
            i > 0
              ? Math.round(
                  ((stages[i - 1].count - stage.count) /
                    Math.max(stages[i - 1].count, 1)) *
                    100,
                )
              : null;
          const conv =
            i > 0 ? conversionRate(stages[i - 1].count, stage.count) : null;

          return (
            <div key={stage.name}>
              {/* Drop-off connector */}
              {dropOff !== null && dropOff > 0 && conv !== null && (
                <DropOffConnector
                  dropOff={dropOff}
                  conversion={conv}
                  color={color}
                />
              )}

              {/* Stage bar */}
              <motion.div
                initial={{ opacity: 0, scaleX: 0 }}
                animate={{ opacity: 1, scaleX: 1 }}
                transition={{
                  delay: i * 0.12,
                  duration: 0.5,
                  ease: "easeOut",
                }}
                style={{
                  width: `${widthPct}%`,
                  originX: 0.5,
                }}
                className="mx-auto"
              >
                <div
                  className={cn(
                    "relative rounded-xl overflow-hidden flex items-center justify-between",
                    "px-5 h-16 group cursor-default",
                    "hover:brightness-110 hover:shadow-lg transition-all duration-200",
                  )}
                  style={{
                    background: `linear-gradient(135deg, ${color}20, ${color}08)`,
                    border: `1px solid ${color}25`,
                    boxShadow: `0 0 24px ${color}08`,
                  }}
                >
                  {/* Glow bar on left */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-1 rounded-l-xl"
                    style={{ background: color }}
                  />

                  {/* Left: name + conversion badge */}
                  <div className="flex items-center gap-3 pl-2 min-w-0">
                    <span className="text-xs font-semibold text-white/80 truncate">
                      {stage.name}
                    </span>
                    {conv !== null && (
                      <span
                        className="hidden sm:inline-block text-[9px] font-medium px-1.5 py-0.5 rounded tabular-nums"
                        style={{
                          background: `${color}12`,
                          color: `${color}cc`,
                        }}
                      >
                        {conv}% from prev
                      </span>
                    )}
                  </div>

                  {/* Right: count + percentage */}
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span
                      className="text-lg font-black tabular-nums"
                      style={{ color }}
                    >
                      {stage.count.toLocaleString()}
                    </span>
                    <span
                      className="text-[10px] font-mono px-2 py-0.5 rounded-md tabular-nums"
                      style={{ background: `${color}15`, color }}
                    >
                      {stage.percentage}%
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          );
        })}
      </div>

      {/* Insights */}
      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
