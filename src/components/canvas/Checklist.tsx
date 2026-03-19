"use client";

import React from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Circle, AlertCircle, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type CheckStatus = "pass" | "fail" | "warning" | "na";

interface CheckItem {
  label: string;
  status: CheckStatus;
  detail?: string;
}

interface CheckSection {
  name: string;
  items: CheckItem[];
}

export interface ChecklistProps {
  title: string;
  sections: CheckSection[];
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function statusConfig(status: CheckStatus) {
  switch (status) {
    case "pass":
      return {
        Icon: CheckCircle2,
        color: "text-emerald-400",
        bg: "bg-emerald-400/[0.06]",
        border: "border-emerald-400/[0.12]",
        label: "Pass",
      };
    case "fail":
      return {
        Icon: AlertCircle,
        color: "text-red-400",
        bg: "bg-red-400/[0.06]",
        border: "border-red-400/[0.12]",
        label: "Fail",
      };
    case "warning":
      return {
        Icon: AlertCircle,
        color: "text-amber-400",
        bg: "bg-amber-400/[0.06]",
        border: "border-amber-400/[0.12]",
        label: "Warning",
      };
    case "na":
      return {
        Icon: Circle,
        color: "text-white/20",
        bg: "bg-white/[0.02]",
        border: "border-white/[0.06]",
        label: "N/A",
      };
  }
}

function sectionScore(items: CheckItem[]): {
  pass: number;
  fail: number;
  warning: number;
  total: number;
  pct: number;
} {
  const scorable = items.filter((i) => i.status !== "na");
  const pass = items.filter((i) => i.status === "pass").length;
  const fail = items.filter((i) => i.status === "fail").length;
  const warning = items.filter((i) => i.status === "warning").length;
  const total = scorable.length;
  const pct = total > 0 ? Math.round((pass / total) * 100) : 0;
  return { pass, fail, warning, total, pct };
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function SectionHeader({
  name,
  score,
  index,
}: {
  name: string;
  score: ReturnType<typeof sectionScore>;
  index: number;
}) {
  const barColor =
    score.pct >= 80
      ? "bg-emerald-400"
      : score.pct >= 50
        ? "bg-amber-400"
        : "bg-red-400";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.06 }}
      className="flex items-center gap-3"
    >
      <span className="text-xs font-semibold uppercase tracking-wider text-white/60 flex-1">
        {name}
      </span>
      <div className="flex items-center gap-2">
        <div className="w-20 h-1.5 rounded-full bg-white/[0.04] overflow-hidden">
          <motion.div
            className={cn("h-full rounded-full", barColor)}
            initial={{ width: 0 }}
            animate={{ width: `${score.pct}%` }}
            transition={{ duration: 0.6, ease: "easeOut", delay: 0.2 + index * 0.06 }}
          />
        </div>
        <span className="text-[10px] font-bold tabular-nums text-white/40 w-8 text-right">
          {score.pass}/{score.total}
        </span>
      </div>
    </motion.div>
  );
}

function CheckRow({
  item,
  delay,
}: {
  item: CheckItem;
  delay: number;
}) {
  const config = statusConfig(item.status);

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: "easeOut", delay }}
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-2.5",
        config.bg,
        config.border,
      )}
    >
      <config.Icon className={cn("h-4 w-4 shrink-0 mt-0.5", config.color)} />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-medium text-white/80 leading-tight">
          {item.label}
        </p>
        {item.detail && (
          <p className="text-[10px] text-white/35 leading-relaxed mt-0.5">
            {item.detail}
          </p>
        )}
      </div>
      <span
        className={cn(
          "text-[9px] font-bold uppercase tracking-wider shrink-0 mt-0.5",
          config.color,
        )}
      >
        {config.label}
      </span>
    </motion.div>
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

export default function Checklist({
  title,
  sections,
  insights,
}: ChecklistProps) {
  // Overall score
  const overall = React.useMemo(() => {
    const all = sections.flatMap((s) => s.items);
    return sectionScore(all);
  }, [sections]);

  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-white/90">{title}</h2>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "text-lg font-black tabular-nums",
              overall.pct >= 80
                ? "text-emerald-400"
                : overall.pct >= 50
                  ? "text-amber-400"
                  : "text-red-400",
            )}
          >
            {overall.pct}%
          </span>
          <span className="text-[10px] text-white/30">
            ({overall.pass}/{overall.total} passed)
          </span>
        </div>
      </div>

      {/* Sections */}
      <div className="space-y-5">
        {sections.map((section, si) => {
          const score = sectionScore(section.items);
          return (
            <div key={si} className="space-y-2.5">
              <SectionHeader name={section.name} score={score} index={si} />
              <div className="space-y-1.5 pl-0.5">
                {section.items.map((item, ii) => (
                  <CheckRow
                    key={ii}
                    item={item}
                    delay={0.1 + si * 0.06 + ii * 0.03}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
