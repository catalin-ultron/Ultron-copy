"use client";

import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Filter, TrendingDown } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { surface, brand } from "./shared/tokens";
import NumberTicker from "./shared/NumberTicker";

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
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function conversionRate(prev: number, current: number): number {
  if (prev === 0) return 0;
  return Math.round((current / prev) * 100);
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function FunnelChart({ stages = [], insights, recommendations }: FunnelChartProps) {
  const overallConversion =
    stages.length >= 2 && stages[0].count > 0
      ? Math.round((stages[stages.length - 1].count / stages[0].count) * 100)
      : 100;

  const biggestDrop = React.useMemo(() => {
    if (stages.length < 2) return null;
    let maxDrop = 0;
    let dropStage = "";
    for (let i = 1; i < stages.length; i++) {
      const drop =
        stages[i - 1].count > 0
          ? Math.round(
              ((stages[i - 1].count - stages[i].count) / stages[i - 1].count) *
                100,
            )
          : 0;
      if (drop > maxDrop) {
        maxDrop = drop;
        dropStage = stages[i].name;
      }
    }
    return maxDrop > 0 ? { stage: dropStage, pct: maxDrop } : null;
  }, [stages]);

  return (
    <div className="w-full">
      {/* Summary header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center",
              brand.iconBox,
            )}
          >
            <Filter className="w-4 h-4 text-[#DA4E24]" />
          </div>
          <h2 className="text-sm font-semibold text-white">Funnel</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-bold tabular-nums text-white/60">
            {stages.length} stages
          </span>
          <span
            className={cn(
              "text-[10px] font-bold tabular-nums",
              overallConversion >= 50
                ? "text-emerald-400"
                : overallConversion >= 25
                  ? "text-amber-400"
                  : "text-red-400",
            )}
          >
            <NumberTicker value={overallConversion} duration={0.7} />% overall
          </span>
          {biggestDrop && (
            <span className="text-[10px] text-white/60">
              max drop: {biggestDrop.stage}
            </span>
          )}
        </div>
      </div>

      {/* Funnel visualization */}
      <div className="space-y-0">
        {stages.map((stage, i) => {
          // Width: first stage = 100%, last = 35%, linear interpolation
          const widthPct =
            stages.length <= 1
              ? 100
              : 100 - (i / (stages.length - 1)) * 65;

          // Opacity: full at top, slightly faded at bottom
          const opacity = 1 - (i / Math.max(stages.length - 1, 1)) * 0.4;

          const dropOff =
            i > 0 && stages[i - 1].count > 0
              ? Math.round(
                  ((stages[i - 1].count - stage.count) /
                    stages[i - 1].count) *
                    100,
                )
              : null;
          const conv =
            i > 0 ? conversionRate(stages[i - 1].count, stage.count) : null;

          const isWorstDrop =
            biggestDrop && dropOff === biggestDrop.pct && dropOff > 0;

          return (
            <div key={stage.name} className="flex flex-col items-center">
              {/* Drop-off indicator between stages */}
              {dropOff !== null && dropOff > 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.1, duration: 0.3 }}
                  className="flex items-center gap-3 py-2"
                >
                  <TrendingDown
                    className={cn(
                      "w-3 h-3",
                      isWorstDrop ? "text-red-400/50" : "text-white/10",
                    )}
                  />
                  <span
                    className={cn(
                      "text-[9px] font-bold tabular-nums",
                      isWorstDrop ? "text-red-400/60" : "text-white/50",
                    )}
                  >
                    -{dropOff}% drop
                  </span>
                  {conv !== null && (
                    <>
                      <div className={cn("w-4 h-px", surface.subtle.border)} />
                      <span className="text-[9px] font-bold tabular-nums text-white/50">
                        {conv}% converted
                      </span>
                    </>
                  )}
                </motion.div>
              )}

              {/* Stage bar — trapezoid-like appearance via width transitions */}
              <motion.div
                initial={{ opacity: 0, scaleX: 0 }}
                animate={{ opacity: 1, scaleX: 1 }}
                transition={{
                  delay: i * 0.12,
                  duration: 0.5,
                  ease: "easeOut",
                }}
                style={{ width: `${widthPct}%` }}
              >
                <div
                  className={cn(
                    "relative flex items-center justify-between",
                    "px-6 py-4 group",
                    "transition-all duration-200",
                    i === 0
                      ? "rounded-t-2xl"
                      : "",
                    i === stages.length - 1
                      ? "rounded-b-2xl"
                      : "",
                  )}
                  style={{
                    background: `rgba(218, 78, 36, ${0.06 + (1 - i / Math.max(stages.length - 1, 1)) * 0.08})`,
                    borderLeft: `1px solid rgba(218, 78, 36, ${opacity * 0.15})`,
                    borderRight: `1px solid rgba(218, 78, 36, ${opacity * 0.15})`,
                    borderTop:
                      i === 0
                        ? `1px solid rgba(218, 78, 36, ${opacity * 0.15})`
                        : "none",
                    borderBottom:
                      i === stages.length - 1
                        ? `1px solid rgba(218, 78, 36, ${opacity * 0.15})`
                        : "none",
                  }}
                >
                  {/* Stage name */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className="text-sm font-semibold leading-tight"
                      style={{ color: `rgba(255,255,255,${0.5 + opacity * 0.4})` }}
                    >
                      {stage.name}
                    </span>
                  </div>

                  {/* Count + percentage */}
                  <div className="flex items-center gap-4 flex-shrink-0">
                    <NumberTicker
                      value={stage.count ?? 0}
                      duration={0.7}
                      delay={i * 0.12 + 0.15}
                      format={(n) => Math.round(n).toLocaleString()}
                      className="text-xl font-black tabular-nums"
                      style={{ color: `rgba(218, 78, 36, ${opacity})` } as React.CSSProperties}
                    />
                    <span
                      className="text-[11px] font-mono font-bold tabular-nums px-2.5 py-1 rounded-lg"
                      style={{
                        background: `rgba(218, 78, 36, ${opacity * 0.08})`,
                        color: `rgba(218, 78, 36, ${opacity * 0.8})`,
                      }}
                    >
                      <NumberTicker
                        value={stage.percentage}
                        duration={0.7}
                        delay={i * 0.12 + 0.2}
                      />%
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          );
        })}
      </div>

      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
