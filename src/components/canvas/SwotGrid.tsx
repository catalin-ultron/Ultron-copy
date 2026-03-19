"use client";

import React from "react";
import { motion } from "framer-motion";
import { Shield, Zap, AlertTriangle, Target, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SwotItem {
  text: string;
  detail?: string;
}

export interface SwotGridProps {
  title?: string;
  strengths: SwotItem[];
  weaknesses: SwotItem[];
  opportunities: SwotItem[];
  threats: SwotItem[];
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Quadrant config
// ---------------------------------------------------------------------------

const QUADRANTS = [
  {
    key: "strengths" as const,
    label: "Strengths",
    Icon: Shield,
    color: "text-emerald-400",
    bg: "bg-emerald-400/[0.04]",
    border: "border-emerald-400/[0.10]",
    itemBg: "bg-emerald-400/[0.06]",
    itemBorder: "border-emerald-400/[0.08]",
    dot: "bg-emerald-400",
  },
  {
    key: "weaknesses" as const,
    label: "Weaknesses",
    Icon: AlertTriangle,
    color: "text-red-400",
    bg: "bg-red-400/[0.04]",
    border: "border-red-400/[0.10]",
    itemBg: "bg-red-400/[0.06]",
    itemBorder: "border-red-400/[0.08]",
    dot: "bg-red-400",
  },
  {
    key: "opportunities" as const,
    label: "Opportunities",
    Icon: Target,
    color: "text-sky-400",
    bg: "bg-sky-400/[0.04]",
    border: "border-sky-400/[0.10]",
    itemBg: "bg-sky-400/[0.06]",
    itemBorder: "border-sky-400/[0.08]",
    dot: "bg-sky-400",
  },
  {
    key: "threats" as const,
    label: "Threats",
    Icon: Zap,
    color: "text-amber-400",
    bg: "bg-amber-400/[0.04]",
    border: "border-amber-400/[0.10]",
    itemBg: "bg-amber-400/[0.06]",
    itemBorder: "border-amber-400/[0.08]",
    dot: "bg-amber-400",
  },
];

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function SwotQuadrant({
  config,
  items,
  delay,
}: {
  config: (typeof QUADRANTS)[number];
  items: SwotItem[];
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: "easeOut", delay }}
      className={cn(
        "relative flex flex-col gap-3 rounded-xl border p-4 min-h-[140px]",
        config.bg,
        config.border,
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-2">
        <config.Icon className={cn("h-4 w-4", config.color)} />
        <span
          className={cn(
            "text-[11px] font-bold uppercase tracking-wider",
            config.color,
          )}
        >
          {config.label}
        </span>
        <span className="ml-auto text-[10px] font-bold tabular-nums text-white/20">
          {items.length}
        </span>
      </div>

      {/* Items */}
      <div className="flex flex-col gap-1.5">
        {items.map((item, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: delay + 0.1 + i * 0.04, duration: 0.25 }}
            className={cn(
              "flex items-start gap-2 rounded-lg border px-3 py-2",
              config.itemBg,
              config.itemBorder,
            )}
          >
            <div
              className={cn(
                "w-1.5 h-1.5 rounded-full shrink-0 mt-1.5",
                config.dot,
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-white/80 leading-tight">
                {item.text}
              </p>
              {item.detail && (
                <p className="text-[10px] text-white/30 leading-relaxed mt-0.5">
                  {item.detail}
                </p>
              )}
            </div>
          </motion.div>
        ))}
        {items.length === 0 && (
          <span className="text-[10px] text-white/15 italic">
            No items identified
          </span>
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

export default function SwotGrid({
  title,
  strengths,
  weaknesses,
  opportunities,
  threats,
  insights,
}: SwotGridProps) {
  const data: Record<string, SwotItem[]> = {
    strengths,
    weaknesses,
    opportunities,
    threats,
  };

  return (
    <div className="w-full">
      {title && (
        <h2 className="mb-4 text-sm font-semibold text-white/90">{title}</h2>
      )}

      {/* 2×2 grid */}
      <div className="grid grid-cols-2 gap-3">
        {QUADRANTS.map((q, i) => (
          <SwotQuadrant
            key={q.key}
            config={q}
            items={data[q.key]}
            delay={i * 0.08}
          />
        ))}
      </div>

      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
