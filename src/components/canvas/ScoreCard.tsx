"use client";

import { cn } from "@/lib/utils";

interface Metric {
  name: string;
  score: number;
  detail: string;
  status?: "good" | "warning" | "critical";
}

interface ScoreCardProps {
  title: string;
  overallScore: number;
  metrics: Metric[];
}

function statusColor(status?: "good" | "warning" | "critical") {
  if (status === "good") return { ring: "#34C759", text: "text-[#34C759]", bg: "bg-[rgba(52,199,89,0.06)]" };
  if (status === "warning") return { ring: "#FFD60A", text: "text-[#FFD60A]", bg: "bg-[rgba(255,214,10,0.06)]" };
  if (status === "critical") return { ring: "#FF453A", text: "text-[#FF453A]", bg: "bg-[rgba(255,69,58,0.06)]" };
  return { ring: "#DA4E24", text: "text-[#DA4E24]", bg: "bg-[rgba(218,78,36,0.06)]" };
}

function CircleProgress({ score, size, color, stroke }: { score: number; size: number; color: string; stroke: number }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={color} strokeWidth={stroke}
        strokeDasharray={circ} strokeDashoffset={offset}
        strokeLinecap="round"
        className="transition-all duration-700"
      />
    </svg>
  );
}

export default function ScoreCard({ title, overallScore, metrics }: ScoreCardProps) {
  const overallStatus = overallScore >= 70 ? "good" : overallScore >= 40 ? "warning" : "critical";
  const overall = statusColor(overallStatus);

  return (
    <div className="space-y-5">
      {/* Overall Score */}
      <div className="flex items-center gap-5 p-4 rounded-xl border border-white/[0.06] bg-white/[0.01]">
        <div className="relative flex-shrink-0">
          <CircleProgress score={overallScore} size={80} color={overall.ring} stroke={6} />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={cn("text-xl font-bold", overall.text)}>{overallScore}</span>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="text-xs text-white/40 mt-0.5">
            {overallScore >= 70 ? "Looking strong" : overallScore >= 40 ? "Needs attention" : "Critical issues found"}
          </p>
        </div>
      </div>

      {/* Metric Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
        {metrics.map((m) => {
          const s = statusColor(m.status);
          return (
            <div key={m.name} className={cn("rounded-lg border border-white/[0.06] p-3 space-y-2", s.bg)}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-white/60">{m.name}</span>
                <div className="relative">
                  <CircleProgress score={m.score} size={28} color={s.ring} stroke={2.5} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className={cn("text-[8px] font-bold", s.text)}>{m.score}</span>
                  </div>
                </div>
              </div>
              <p className="text-[10px] text-white/35 line-clamp-2">{m.detail}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
