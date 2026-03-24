"use client";

import React from "react";
import { motion } from "framer-motion";
import { Crosshair, AlertCircle } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { cn } from "@/lib/utils";
import { surface, brand } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Anchor {
  dimension: string;
  description?: string;
  your_product: string;
  competitors: Record<string, string>;
}

export interface PositioningMapProps {
  title: string;
  anchors: Anchor[];
  recommendation?: string;
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function PositioningMap({
  title,
  anchors = [],
  recommendation,
  insights,
}: PositioningMapProps) {
  // Collect all competitor names across anchors
  const competitorNames = React.useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const anchor of anchors) {
      for (const name of Object.keys(anchor.competitors)) {
        if (!seen.has(name)) {
          seen.add(name);
          names.push(name);
        }
      }
    }
    return names;
  }, [anchors]);

  return (
    <div className="w-full">
      {/* ---- Header ---- */}
      <div className="flex items-center gap-2.5 mb-5">
        <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", brand.iconBox)}>
          <Crosshair className="w-4 h-4 text-[#DA4E24]" />
        </div>
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-white/90">{title}</h2>
          <span className="text-[10px] font-bold tabular-nums text-white/40">
            {anchors.length} dimensions
          </span>
          <div className={cn("h-3 w-px", surface.subtle.border)} />
          <span className="text-[10px] font-bold tabular-nums text-white/40">
            {competitorNames.length + 1} entities
          </span>
        </div>
      </div>

      {/* ---- Scrollable table ---- */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          {/* Column headers */}
          <thead>
            <tr>
              <th className="min-w-[180px] p-4 text-left">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/30">
                  Dimension
                </span>
              </th>
              <th className="min-w-[180px] p-4 text-left">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#DA4E24]/70">
                  Your Product
                </span>
              </th>
              {competitorNames.map((name) => (
                <th key={name} className="min-w-[160px] p-4 text-left">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                    {name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>

          {/* Anchor rows */}
          <tbody>
            {anchors.map((anchor, rowIdx) => (
              <motion.tr
                key={anchor.dimension}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.35,
                  ease: "easeOut",
                  delay: rowIdx * 0.04,
                }}
                className={cn("border-t", surface.subtle.border)}
              >
                {/* Dimension column */}
                <td className="min-w-[180px] p-4 align-top">
                  <span className="text-xs font-semibold text-white/80">
                    {anchor.dimension}
                  </span>
                  {anchor.description && (
                    <p className="mt-1 text-[11px] leading-relaxed text-white/40">
                      {anchor.description}
                    </p>
                  )}
                </td>

                {/* Your product column — highlighted */}
                <td
                  className={cn(
                    "min-w-[180px] p-4 align-top",
                    "bg-[#DA4E24]/[0.04] border-l-2 border-l-[#DA4E24]/20",
                  )}
                >
                  <span className="text-[12px] leading-relaxed text-white/70">
                    {anchor.your_product}
                  </span>
                </td>

                {/* Competitor columns */}
                {competitorNames.map((name) => (
                  <td
                    key={name}
                    className={cn(
                      "min-w-[160px] p-4 align-top",
                      surface.normal.bg,
                    )}
                  >
                    <span className="text-[12px] leading-relaxed text-white/60">
                      {anchor.competitors[name] || "\u2014"}
                    </span>
                  </td>
                ))}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ---- Recommendation callout ---- */}
      {recommendation && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay: anchors.length * 0.04 + 0.1 }}
          className={cn(
            "mt-5 rounded-lg border-l-2 border-l-[#DA4E24]/40 bg-[#DA4E24]/[0.03] p-4",
          )}
        >
          <div className="mb-1.5 flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 text-[#DA4E24]/60" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#DA4E24]/50">
              Recommendation
            </span>
          </div>
          <p className="text-[12px] leading-relaxed text-white/70">{recommendation}</p>
        </motion.div>
      )}

      {/* ---- Insights ---- */}
      <InsightsSection insights={insights || []} />
    </div>
  );
}
