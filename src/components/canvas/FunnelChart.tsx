"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ArrowDown } from "lucide-react";

interface FunnelStage {
  name: string;
  count: number;
  percentage: number;
}

interface FunnelChartProps {
  stages: FunnelStage[];
}

const FUNNEL_COLORS = ["#22c55e", "#3b82f6", "#f59e0b", "#DA4E24", "#a855f7", "#ef4444"];

export default function FunnelChart({ stages }: FunnelChartProps) {
  const maxCount = Math.max(...stages.map((s) => s.count), 1);

  return (
    <div className="space-y-1">
      {stages.map((stage, i) => {
        const color = FUNNEL_COLORS[i % FUNNEL_COLORS.length];
        const widthPct = Math.max(25, (stage.count / maxCount) * 100);
        const dropOff = i > 0
          ? Math.round(((stages[i - 1].count - stage.count) / stages[i - 1].count) * 100)
          : null;

        return (
          <div key={stage.name}>
            {/* Drop-off indicator */}
            {dropOff !== null && dropOff > 0 && (
              <div className="flex items-center justify-center gap-1.5 py-1.5">
                <ArrowDown className="w-3 h-3 text-white/10" />
                <span className="text-[9px] font-bold text-red-400/60 tabular-nums">-{dropOff}% drop-off</span>
                <ArrowDown className="w-3 h-3 text-white/10" />
              </div>
            )}

            <motion.div
              initial={{ opacity: 0, scaleX: 0.3 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ delay: i * 0.12, duration: 0.5, ease: "easeOut" }}
              className="mx-auto"
              style={{ width: `${widthPct}%` }}
            >
              <div
                className={cn(
                  "relative h-14 rounded-xl overflow-hidden flex items-center justify-between px-5 group cursor-default",
                  "hover:shadow-lg transition-shadow duration-200"
                )}
                style={{
                  background: `linear-gradient(135deg, ${color}20, ${color}08)`,
                  border: `1px solid ${color}25`,
                  boxShadow: `0 0 20px ${color}08`,
                }}
              >
                {/* Glow bar on left */}
                <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-xl" style={{ background: color }} />

                <div className="flex items-center gap-3 pl-2">
                  <span className="text-xs font-semibold text-white/80">{stage.name}</span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-lg font-black tabular-nums" style={{ color }}>
                    {stage.count.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md tabular-nums" style={{ background: `${color}15`, color }}>
                    {stage.percentage}%
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        );
      })}
    </div>
  );
}
