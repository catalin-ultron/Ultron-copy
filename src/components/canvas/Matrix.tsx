"use client";

import React from "react";
import { motion } from "framer-motion";
import { Grid3X3 } from "lucide-react";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { hoverCard, surface } from "./shared/tokens";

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
    border: surface.subtle.border,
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
      transition={{ duration: 0.35, ease: "easeOut", delay }}
      className={cn(
        "relative flex flex-col gap-3 rounded-xl border p-4 min-h-[160px]",
        style.bg,
        style.border,
      )}
    >
      {/* Quadrant label + count */}
      <div className="flex items-center justify-between">
        <span
          className={cn(
            "text-[10px] font-bold uppercase tracking-wider",
            style.accent,
          )}
        >
          {label}
        </span>
        <span className="text-[10px] font-bold tabular-nums text-white/20">
          {items.length}
        </span>
      </div>

      {/* Items */}
      <div className="flex flex-col gap-2">
        {items.map((item, i) => (
          <div
            key={i}
            className={cn(
              "flex items-start gap-2 rounded-lg px-3 py-2 border",
              surface.subtle.bg,
              surface.subtle.border,
              hoverCard,
            )}
          >
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-white/80 leading-tight">
                {item.name}
              </p>
              {item.description && (
                <p className="text-[11px] text-white/35 leading-relaxed mt-0.5 line-clamp-2">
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
  const totalItems = QUADRANT_KEYS.reduce(
    (sum, k) => sum + (items[k]?.length || 0),
    0,
  );

  return (
    <div className="w-full">
      {/* Summary header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-400/[0.08] border border-sky-400/[0.12] flex items-center justify-center">
            <Grid3X3 className="w-4 h-4 text-sky-400" />
          </div>
          <h2 className="text-sm font-semibold text-white/90">
            {title || "Matrix"}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-bold tabular-nums text-white/40">
            {totalItems} items
          </span>
          <span className="text-[10px] text-white/20">4 quadrants</span>
        </div>
      </div>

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

        {/* 2x2 grid */}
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

      <InsightsSection insights={insights || []} />
    </div>
  );
}
