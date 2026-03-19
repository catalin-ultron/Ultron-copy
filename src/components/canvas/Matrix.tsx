"use client";

import React from "react";
import { motion } from "framer-motion";
import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MatrixItem {
  name: string;
  description?: string;
  icon?: string;
}

export interface MatrixProps {
  /** Title displayed above the quadrant grid */
  title?: string;
  /** Axis labels: [left, right] for X, [bottom, top] for Y */
  x_axis: [string, string];
  y_axis: [string, string];
  /** Quadrant labels – order: top-left, top-right, bottom-left, bottom-right */
  quadrants: [string, string, string, string];
  /** Items placed into quadrants – keys: "tl" | "tr" | "bl" | "br" */
  items: Record<"tl" | "tr" | "bl" | "br", MatrixItem[]>;
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Quadrant accent colours
// ---------------------------------------------------------------------------

const QUADRANT_STYLES: Record<
  string,
  { bg: string; border: string; accent: string; glow: string }
> = {
  tl: {
    bg: "bg-amber-400/[0.04]",
    border: "border-amber-400/[0.10]",
    accent: "text-amber-400",
    glow: "rgba(251,191,36,0.06)",
  },
  tr: {
    bg: "bg-emerald-400/[0.04]",
    border: "border-emerald-400/[0.10]",
    accent: "text-emerald-400",
    glow: "rgba(52,211,153,0.06)",
  },
  bl: {
    bg: "bg-white/[0.02]",
    border: "border-white/[0.06]",
    accent: "text-white/50",
    glow: "rgba(255,255,255,0.02)",
  },
  br: {
    bg: "bg-sky-400/[0.04]",
    border: "border-sky-400/[0.10]",
    accent: "text-sky-400",
    glow: "rgba(56,189,248,0.06)",
  },
};

const QUADRANT_KEYS: Array<"tl" | "tr" | "bl" | "br"> = [
  "tl",
  "tr",
  "bl",
  "br",
];

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function QuadrantCell({
  qKey,
  label,
  items,
  delay,
}: {
  qKey: "tl" | "tr" | "bl" | "br";
  label: string;
  items: MatrixItem[];
  delay: number;
}) {
  const style = QUADRANT_STYLES[qKey];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: "easeOut", delay }}
      className={cn(
        "relative flex flex-col gap-3 rounded-xl border p-4 min-h-[160px]",
        style.bg,
        style.border,
      )}
    >
      {/* Quadrant label */}
      <span
        className={cn(
          "text-[10px] font-bold uppercase tracking-wider",
          style.accent,
        )}
      >
        {label}
      </span>

      {/* Items */}
      <div className="flex flex-col gap-2">
        {items.map((item, i) => (
          <div
            key={i}
            className="flex items-start gap-2 rounded-lg bg-white/[0.03] px-3 py-2 border border-white/[0.04]"
          >
            {item.icon && (
              <span className="text-sm leading-none mt-0.5">{item.icon}</span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-white/80 leading-tight">
                {item.name}
              </p>
              {item.description && (
                <p className="text-[10px] text-white/30 leading-relaxed mt-0.5 line-clamp-2">
                  {item.description}
                </p>
              )}
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <span className="text-[10px] text-white/15 italic">Empty</span>
        )}
      </div>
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

export default function Matrix({
  title,
  x_axis,
  y_axis,
  quadrants,
  items,
  insights,
}: MatrixProps) {
  return (
    <div className="w-full">
      {title && (
        <h2 className="mb-4 text-sm font-semibold text-white/90">{title}</h2>
      )}

      <div className="relative">
        {/* Y-axis labels */}
        <div className="absolute -left-1 top-0 bottom-0 flex flex-col justify-between py-4 pointer-events-none">
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/25 -rotate-90 origin-left translate-x-2">
            {y_axis[1]}
          </span>
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/25 -rotate-90 origin-left translate-x-2">
            {y_axis[0]}
          </span>
        </div>

        {/* 2×2 grid */}
        <div className="ml-6 grid grid-cols-2 gap-3">
          {QUADRANT_KEYS.map((qKey, i) => (
            <QuadrantCell
              key={qKey}
              qKey={qKey}
              label={quadrants[i]}
              items={items[qKey] || []}
              delay={i * 0.08}
            />
          ))}
        </div>

        {/* X-axis labels */}
        <div className="ml-6 mt-2 flex justify-between px-4">
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/25">
            {x_axis[0]}
          </span>
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/25">
            {x_axis[1]}
          </span>
        </div>
      </div>

      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
