"use client";

import React from "react";
import { motion } from "framer-motion";
import { Grid3X3 } from "lucide-react";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { hoverCard, surface, brand } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Normalise whatever the AI sends into {name, description} */
function normalizeItem(raw: unknown): { name: string; description?: string } {
  if (typeof raw === "string") return { name: raw };
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const name =
      typeof obj.name === "string"
        ? obj.name
        : typeof obj.label === "string"
          ? obj.label
          : typeof obj.title === "string"
            ? (obj.title as string)
            : JSON.stringify(raw);
    const description =
      typeof obj.description === "string"
        ? obj.description
        : typeof obj.detail === "string"
          ? (obj.detail as string)
          : undefined;
    return { name, description };
  }
  return { name: String(raw) };
}

export interface MatrixProps {
  /** Title displayed above the quadrant grid */
  title?: string;
  /** Axis labels: [left, right] for X, [bottom, top] for Y */
  x_axis: [string, string];
  y_axis: [string, string];
  /** Quadrant labels – order: top-left, top-right, bottom-left, bottom-right. May be strings or objects. */
  quadrants: unknown[];
  /** Items placed into quadrants – keys: "tl" | "tr" | "bl" | "br" */
  items: Record<"tl" | "tr" | "bl" | "br", unknown[]>;
  insights?: string[];
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Quadrant accent colours
// ---------------------------------------------------------------------------

/** All quadrants use the same neutral styling — differentiated by label, not hue */
const QUADRANT_STYLES: Record<
  string,
  { bg: string; border: string; accent: string }
> = {
  tl: {
    bg: "bg-white/[0.03]",
    border: surface.normal.border,
    accent: "text-white/60",
  },
  tr: {
    bg: "bg-[#DA4E24]/[0.03]",
    border: "border-[#DA4E24]/[0.08]",
    accent: "text-[#DA4E24]",
  },
  bl: {
    bg: "bg-white/[0.02]",
    border: surface.subtle.border,
    accent: "text-white/60",
  },
  br: {
    bg: "bg-white/[0.03]",
    border: surface.normal.border,
    accent: "text-white/60",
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
  items: unknown[];
  delay: number;
}) {
  const style = QUADRANT_STYLES[qKey];
  const normalized = items.map(normalizeItem);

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
        <span className="text-[10px] font-bold tabular-nums text-white/50">
          {normalized.length}
        </span>
      </div>

      {/* Items */}
      <div className="flex flex-col gap-2">
        {normalized.map((item, i) => (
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
                <p className="text-[11px] text-white/70 leading-relaxed mt-0.5 line-clamp-2">
                  {item.description}
                </p>
              )}
            </div>
          </div>
        ))}
        {normalized.length === 0 && (
          <span className="text-[10px] text-white/50 italic">Empty</span>
        )}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

/** Safely extract a display string from a quadrant entry that may be a string or object */
function quadrantLabel(q: unknown): string {
  if (typeof q === "string") return q;
  if (q && typeof q === "object") {
    const obj = q as Record<string, unknown>;
    if (typeof obj.label === "string") return obj.label;
    if (typeof obj.name === "string") return obj.name;
    if (typeof obj.title === "string") return obj.title as string;
  }
  return String(q ?? "");
}

/** If the AI sends quadrant objects with embedded items, pull them out */
function extractItemsFromQuadrants(
  quadrants: unknown[],
  existingItems: Record<string, unknown[]>,
): Record<"tl" | "tr" | "bl" | "br", unknown[]> {
  const result: Record<string, unknown[]> = {
    tl: existingItems.tl || [],
    tr: existingItems.tr || [],
    bl: existingItems.bl || [],
    br: existingItems.br || [],
  };
  // If quadrants contain {items: [...]} and the main items are empty, use them
  const totalExisting = QUADRANT_KEYS.reduce((s, k) => s + (result[k]?.length || 0), 0);
  if (totalExisting === 0) {
    quadrants.forEach((q, i) => {
      if (q && typeof q === "object" && Array.isArray((q as Record<string, unknown>).items)) {
        result[QUADRANT_KEYS[i]] = (q as Record<string, unknown>).items as unknown[];
      }
    });
  }
  return result as Record<"tl" | "tr" | "bl" | "br", unknown[]>;
}

export default function Matrix({
  title,
  x_axis,
  y_axis,
  quadrants,
  items = { tl: [], tr: [], bl: [], br: [] },
  insights,
  recommendations,
}: MatrixProps) {
  // Defensive: ensure axes are arrays with 2 elements (AI may omit them)
  const safeX: [string, string] = Array.isArray(x_axis) && x_axis.length >= 2 ? [x_axis[0], x_axis[1]] : ["", ""];
  const safeY: [string, string] = Array.isArray(y_axis) && y_axis.length >= 2 ? [y_axis[0], y_axis[1]] : ["", ""];

  // Normalise: quadrants may be strings or objects with {position, label, items}
  const quadrantLabels = (quadrants || []).map(quadrantLabel);
  const resolvedItems = extractItemsFromQuadrants(quadrants || [], items);
  const totalItems = QUADRANT_KEYS.reduce(
    (sum, k) => sum + (resolvedItems[k]?.length || 0),
    0,
  );

  return (
    <div className="w-full">
      {/* Summary header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", brand.iconBox)}>
            <Grid3X3 className="w-4 h-4 text-[#DA4E24]" />
          </div>
          <h2 className="text-sm font-semibold text-white">
            {title || "Matrix"}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-bold tabular-nums text-white/60">
            {totalItems} items
          </span>
          <span className="text-[10px] text-white/50">4 quadrants</span>
        </div>
      </div>

      <div className="relative">
        {/* Y-axis labels */}
        <div className="absolute -left-2 top-0 bottom-0 flex flex-col justify-between py-8 pointer-events-none">
          <span className="text-[8px] font-bold uppercase tracking-wider text-white/50 -rotate-90 origin-left translate-x-1 whitespace-nowrap">
            {safeY[1]}
          </span>
          <span className="text-[8px] font-bold uppercase tracking-wider text-white/50 -rotate-90 origin-left translate-x-1 whitespace-nowrap">
            {safeY[0]}
          </span>
        </div>

        {/* 2x2 grid */}
        <div className="ml-6 grid grid-cols-2 gap-3">
          {QUADRANT_KEYS.map((qKey, i) => (
            <QuadrantCell
              key={qKey}
              qKey={qKey}
              label={quadrantLabels[i] || `Q${i + 1}`}
              items={resolvedItems[qKey] || []}
              delay={i * 0.08}
            />
          ))}
        </div>

        {/* X-axis labels */}
        <div className="ml-6 mt-2 flex justify-between px-4">
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/60">
            {safeX[0]}
          </span>
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/60">
            {safeX[1]}
          </span>
        </div>
      </div>

      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
