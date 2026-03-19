"use client";

import { cn } from "@/lib/utils";

interface FunnelStage {
  name: string;
  count: number;
  percentage: number;
}

interface FunnelChartProps {
  stages: FunnelStage[];
}

const FUNNEL_COLORS = [
  { bar: "#34C759", bg: "rgba(52,199,89,0.08)", text: "text-[#34C759]" },
  { bar: "#0098F3", bg: "rgba(0,152,243,0.08)", text: "text-[#0098F3]" },
  { bar: "#FFD60A", bg: "rgba(255,214,10,0.08)", text: "text-[#FFD60A]" },
  { bar: "#DA4E24", bg: "rgba(218,78,36,0.08)", text: "text-[#DA4E24]" },
  { bar: "#AF52DE", bg: "rgba(175,82,222,0.08)", text: "text-[#AF52DE]" },
  { bar: "#FF453A", bg: "rgba(255,69,58,0.08)", text: "text-[#FF453A]" },
];

export default function FunnelChart({ stages }: FunnelChartProps) {
  const maxCount = Math.max(...stages.map((s) => s.count), 1);

  return (
    <div className="space-y-2">
      {stages.map((stage, i) => {
        const color = FUNNEL_COLORS[i % FUNNEL_COLORS.length];
        const widthPct = Math.max(20, (stage.count / maxCount) * 100);
        const dropOff = i > 0
          ? Math.round(((stages[i - 1].count - stage.count) / stages[i - 1].count) * 100)
          : null;

        return (
          <div key={stage.name} className="space-y-1">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-white/70">{stage.name}</span>
                {dropOff !== null && dropOff > 0 && (
                  <span className="text-[9px] text-[#FF453A] font-mono">-{dropOff}%</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs font-bold", color.text)}>
                  {stage.count.toLocaleString()}
                </span>
                <span className="text-[10px] text-white/25 font-mono w-10 text-right">
                  {stage.percentage}%
                </span>
              </div>
            </div>
            <div className="h-9 rounded-lg overflow-hidden bg-white/[0.02] border border-white/[0.04]">
              <div
                className="h-full rounded-lg transition-all duration-700 flex items-center px-3"
                style={{
                  width: `${widthPct}%`,
                  background: `linear-gradient(90deg, ${color.bar}25, ${color.bar}40)`,
                  borderRight: `2px solid ${color.bar}`,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
