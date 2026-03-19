"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { CheckCircle, AlertTriangle, XCircle } from "lucide-react";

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

function getStatus(status?: "good" | "warning" | "critical") {
  if (status === "good") return { color: "#22c55e", gradient: "from-emerald-500/10 to-transparent", Icon: CheckCircle, label: "Good" };
  if (status === "warning") return { color: "#f59e0b", gradient: "from-amber-500/10 to-transparent", Icon: AlertTriangle, label: "Warning" };
  if (status === "critical") return { color: "#ef4444", gradient: "from-red-500/10 to-transparent", Icon: XCircle, label: "Critical" };
  return { color: "#DA4E24", gradient: "from-orange-500/10 to-transparent", Icon: CheckCircle, label: "—" };
}

function CircleProgress({ score, size, strokeWidth, color, delay = 0 }: {
  score: number; size: number; strokeWidth: number; color: string; delay?: number;
}) {
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;

  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth={strokeWidth} />
      <motion.circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={color} strokeWidth={strokeWidth}
        strokeDasharray={circ} strokeLinecap="round"
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 1, ease: "easeOut", delay }}
      />
    </svg>
  );
}

export default function ScoreCard({ title, overallScore, metrics }: ScoreCardProps) {
  const overallColor = overallScore >= 70 ? "#22c55e" : overallScore >= 40 ? "#f59e0b" : "#ef4444";
  const overallGrade = overallScore >= 90 ? "A+" : overallScore >= 80 ? "A" : overallScore >= 70 ? "B" : overallScore >= 50 ? "C" : "D";

  return (
    <div className="space-y-5">
      {/* Hero Score */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative flex items-center gap-6 px-6 py-5 rounded-2xl bg-gradient-to-r from-white/[0.03] via-white/[0.01] to-transparent border border-white/[0.06] overflow-hidden"
      >
        {/* Glow */}
        <div
          className="absolute -left-10 -top-10 w-40 h-40 rounded-full opacity-20 blur-3xl"
          style={{ background: overallColor }}
        />

        <div className="relative flex-shrink-0">
          <CircleProgress score={overallScore} size={96} strokeWidth={6} color={overallColor} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <motion.span
              className="text-2xl font-black tabular-nums"
              style={{ color: overallColor }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              {overallScore}
            </motion.span>
            <span className="text-[9px] font-bold text-white/30 uppercase tracking-wider">{overallGrade}</span>
          </div>
        </div>

        <div className="relative">
          <h3 className="text-base font-bold text-white">{title}</h3>
          <p className="text-xs text-white/40 mt-1">
            {overallScore >= 70 ? "Your score is strong — keep optimizing" : overallScore >= 40 ? "Several areas need attention" : "Critical issues require immediate action"}
          </p>
          <div className="flex items-center gap-3 mt-3">
            {(["good", "warning", "critical"] as const).map((s) => {
              const count = metrics.filter((m) => m.status === s).length;
              if (count === 0) return null;
              const st = getStatus(s);
              return (
                <div key={s} className="flex items-center gap-1.5">
                  <st.Icon className="w-3 h-3" style={{ color: st.color }} />
                  <span className="text-[10px] font-medium" style={{ color: st.color }}>{count} {st.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>

      {/* Metric Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
        {metrics.map((m, i) => {
          const s = getStatus(m.status);
          return (
            <motion.div
              key={m.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.06 }}
              className={cn(
                "group relative rounded-xl border border-white/[0.06] p-4 space-y-3 overflow-hidden transition-all duration-200",
                "hover:border-white/[0.1] hover:shadow-lg hover:shadow-black/20",
                `bg-gradient-to-br ${s.gradient}`
              )}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-semibold text-white/60">{m.name}</span>
                  <div className="flex items-center gap-1.5">
                    <s.Icon className="w-3 h-3" style={{ color: s.color }} />
                    <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: s.color }}>
                      {s.label}
                    </span>
                  </div>
                </div>
                <div className="relative">
                  <CircleProgress score={m.score} size={36} strokeWidth={3} color={s.color} delay={0.2 + i * 0.06} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-[10px] font-bold tabular-nums" style={{ color: s.color }}>{m.score}</span>
                  </div>
                </div>
              </div>
              <p className="text-[10px] text-white/30 leading-relaxed line-clamp-2">{m.detail}</p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
