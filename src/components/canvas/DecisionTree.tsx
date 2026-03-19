"use client";

import React from "react";
import { motion } from "framer-motion";
import { GitBranch, CircleDot, Play, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { hoverCard } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TreeNode {
  id: string;
  label: string;
  description?: string;
  type: "question" | "action" | "outcome";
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
// Helpers
// ---------------------------------------------------------------------------

function nodeStyle(type: TreeNode["type"]) {
  switch (type) {
    case "question":
      return {
        bg: "bg-sky-400/[0.06]",
        border: "border-sky-400/[0.12]",
        accent: "text-sky-400",
        accentHex: "#38bdf8",
        Icon: CircleDot,
      };
    case "action":
      return {
        bg: "bg-amber-400/[0.06]",
        border: "border-amber-400/[0.12]",
        accent: "text-amber-400",
        accentHex: "#fbbf24",
        Icon: Play,
      };
    case "outcome":
      return {
        bg: "bg-emerald-400/[0.06]",
        border: "border-emerald-400/[0.12]",
        accent: "text-emerald-400",
        accentHex: "#34d399",
        Icon: Flag,
      };
  }
}

const TYPE_LABELS: Record<TreeNode["type"], string> = {
  question: "Decision",
  action: "Action",
  outcome: "Outcome",
};

/** Count nodes by type recursively */
function countNodes(node: TreeNode): Record<string, number> {
  const counts: Record<string, number> = { question: 0, action: 0, outcome: 0 };
  function walk(n: TreeNode) {
    counts[n.type] = (counts[n.type] || 0) + 1;
    n.children?.forEach((c) => walk(c.node));
  }
  walk(node);
  return counts;
}

/** Calculate max depth */
function maxDepth(node: TreeNode): number {
  if (!node.children || node.children.length === 0) return 1;
  return 1 + Math.max(...node.children.map((c) => maxDepth(c.node)));
}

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
  const delay = depth * 0.1 + index * 0.05;
  const hasChildren = node.children && node.children.length > 0;

  return (
    <div className="relative">
      {/* Node card */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut", delay }}
        className={cn(
          "relative rounded-xl border p-4",
          style.bg,
          style.border,
          hoverCard,
        )}
      >
        {/* Type badge with icon */}
        <div className="flex items-center gap-1.5 mb-2">
          <style.Icon className={cn("h-3 w-3", style.accent)} />
          <span
            className={cn(
              "text-[10px] font-bold uppercase tracking-wider",
              style.accent,
            )}
          >
            {TYPE_LABELS[node.type]}
          </span>
        </div>

        {/* Label */}
        <p className="text-[13px] font-semibold text-white/90 leading-snug">
          {node.label}
        </p>

        {/* Description */}
        {node.description && (
          <p className="text-[11px] text-white/40 leading-relaxed mt-1.5">
            {node.description}
          </p>
        )}
      </motion.div>

      {/* Children branches */}
      {hasChildren && (
        <div className="mt-2 ml-4 pl-4 border-l-2 border-white/[0.08] space-y-2">
          {node.children!.map((branch, bi) => {
            const childStyle = nodeStyle(branch.node.type);

            return (
              <div key={bi} className="relative">
                {/* Edge connector — horizontal line from the border-left */}
                <motion.div
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: delay + 0.08 + bi * 0.04, duration: 0.25 }}
                  className="flex items-center gap-2 mb-2"
                >
                  {/* Horizontal stub */}
                  <div
                    className="w-4 h-0.5 rounded-full -ml-4"
                    style={{ background: `${childStyle.accentHex}40` }}
                  />
                  {/* Edge label pill */}
                  <span
                    className="text-[10px] font-medium px-2 py-0.5 rounded-md border"
                    style={{
                      color: `${childStyle.accentHex}cc`,
                      background: `${childStyle.accentHex}08`,
                      borderColor: `${childStyle.accentHex}20`,
                    }}
                  >
                    {branch.edge_label}
                  </span>
                </motion.div>

                {/* Recurse */}
                <NodeCard
                  node={branch.node}
                  depth={depth + 1}
                  index={bi}
                />
              </div>
            );
          })}
        </div>
      )}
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
  const counts = React.useMemo(() => countNodes(root), [root]);
  const depth = React.useMemo(() => maxDepth(root), [root]);

  return (
    <div className="w-full">
      {/* Summary header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-400/[0.08] border border-sky-400/[0.12] flex items-center justify-center">
            <GitBranch className="w-4 h-4 text-sky-400" />
          </div>
          {title ? (
            <h2 className="text-sm font-semibold text-white/90">{title}</h2>
          ) : (
            <h2 className="text-sm font-semibold text-white/90">Decision Tree</h2>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <CircleDot className="h-3 w-3 text-sky-400" />
            <span className="text-[10px] font-bold tabular-nums text-white/40">
              {counts.question}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Play className="h-3 w-3 text-amber-400" />
            <span className="text-[10px] font-bold tabular-nums text-white/40">
              {counts.action}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Flag className="h-3 w-3 text-emerald-400" />
            <span className="text-[10px] font-bold tabular-nums text-white/40">
              {counts.outcome}
            </span>
          </div>
          <span className="text-[10px] text-white/20 ml-1">
            {depth} levels
          </span>
        </div>
      </div>

      <NodeCard node={root} depth={0} index={0} />
      <InsightsSection insights={insights || []} />
    </div>
  );
}
