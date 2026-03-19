"use client";

import React from "react";
import { motion } from "framer-motion";
import { ChevronRight, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TreeNode {
  id: string;
  label: string;
  description?: string;
  type: "question" | "action" | "outcome";
  /** Child branches – label is the answer/path text */
  children?: Array<{
    edge_label: string;
    node: TreeNode;
  }>;
}

export interface DecisionTreeProps {
  title?: string;
  root: TreeNode;
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Style helpers
// ---------------------------------------------------------------------------

function nodeStyle(type: TreeNode["type"]) {
  switch (type) {
    case "question":
      return {
        bg: "bg-sky-400/[0.06]",
        border: "border-sky-400/[0.15]",
        accent: "text-sky-400",
        dot: "bg-sky-400",
        glow: "rgba(56,189,248,0.08)",
      };
    case "action":
      return {
        bg: "bg-amber-400/[0.06]",
        border: "border-amber-400/[0.15]",
        accent: "text-amber-400",
        dot: "bg-amber-400",
        glow: "rgba(251,191,36,0.08)",
      };
    case "outcome":
      return {
        bg: "bg-emerald-400/[0.06]",
        border: "border-emerald-400/[0.15]",
        accent: "text-emerald-400",
        dot: "bg-emerald-400",
        glow: "rgba(52,211,153,0.08)",
      };
  }
}

const TYPE_LABELS: Record<TreeNode["type"], string> = {
  question: "Decision",
  action: "Action",
  outcome: "Outcome",
};

// ---------------------------------------------------------------------------
// Recursive node renderer
// ---------------------------------------------------------------------------

function NodeCard({
  node,
  depth,
  index,
}: {
  node: TreeNode;
  depth: number;
  index: number;
}) {
  const style = nodeStyle(node.type);
  const delay = depth * 0.12 + index * 0.06;

  return (
    <div className="space-y-2">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut", delay }}
        className={cn(
          "relative rounded-xl border p-4",
          style.bg,
          style.border,
        )}
      >
        {/* Type badge */}
        <span
          className={cn(
            "inline-block text-[9px] font-bold uppercase tracking-wider mb-2",
            style.accent,
          )}
        >
          {TYPE_LABELS[node.type]}
        </span>

        {/* Label */}
        <p className="text-[13px] font-semibold text-white/90 leading-snug">
          {node.label}
        </p>

        {/* Description */}
        {node.description && (
          <p className="text-[11px] text-white/35 leading-relaxed mt-1">
            {node.description}
          </p>
        )}
      </motion.div>

      {/* Children branches */}
      {node.children && node.children.length > 0 && (
        <div className="pl-5 space-y-2 relative">
          {/* Vertical connector */}
          <div className="absolute left-2 top-0 bottom-4 w-px bg-white/[0.06]" />

          {node.children.map((branch, bi) => (
            <div key={bi} className="relative">
              {/* Horizontal connector + edge label */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: delay + 0.1 + bi * 0.04 }}
                className="flex items-center gap-2 mb-1.5 pl-1"
              >
                {/* Dot on vertical line */}
                <div
                  className={cn("w-1.5 h-1.5 rounded-full shrink-0", style.dot)}
                />
                <ChevronRight className="w-3 h-3 text-white/15 shrink-0" />
                <span className="text-[10px] font-medium text-white/40 italic">
                  {branch.edge_label}
                </span>
              </motion.div>

              {/* Recurse */}
              <div className="pl-4">
                <NodeCard
                  node={branch.node}
                  depth={depth + 1}
                  index={bi}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Insights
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

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function DecisionTree({
  title,
  root,
  insights,
}: DecisionTreeProps) {
  return (
    <div className="w-full">
      {title && (
        <h2 className="mb-4 text-sm font-semibold text-white/90">{title}</h2>
      )}
      <NodeCard node={root} depth={0} index={0} />
      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
