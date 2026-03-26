"use client";

import React from "react";
import { motion } from "framer-motion";
import { Crosshair, AlertCircle } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { cn } from "@/lib/utils";
import { surface, brand, text, tpl } from "./shared/tokens";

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
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function PositioningMap({
  title,
  anchors = [],
  recommendation,
  insights,
  recommendations,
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
        <div className={cn(tpl.iconBox)}>
          <Crosshair className={cn("w-4 h-4", brand.text)} />
        </div>
        <div className="flex items-center gap-3">
          <h2 className={cn(text.title)}>{title}</h2>
          <span className={cn(text.faint, "tabular-nums")}>
            {anchors.length} dimensions
          </span>
          <div className={cn("h-3 w-px", surface.subtle.border)} />
          <span className={cn(text.faint, "tabular-nums")}>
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
                <span className={cn(text.columnHeader, "text-white/60")}>
                  Dimension
                </span>
              </th>
              <th className="min-w-[180px] p-4 text-left">
                <span className={cn(text.columnHeader, brand.text, "opacity-70")}>
                  Your Product
                </span>
              </th>
              {competitorNames.map((name) => (
                <th key={name} className="min-w-[160px] p-4 text-left">
                  <span className={cn(text.columnHeader)}>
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
                className={cn(tpl.rowBorder)}
              >
                {/* Dimension column */}
                <td className="min-w-[180px] p-4 align-top">
                  <span className="font-heading text-xs font-semibold text-white/80">
                    {anchor.dimension}
                  </span>
                  {anchor.description && (
                    <p className={cn(text.detail, "mt-1 leading-relaxed")}>
                      {anchor.description}
                    </p>
                  )}
                </td>

                {/* Your product column — highlighted */}
                <td
                  className={cn(
                    "min-w-[180px] p-4 align-top border-l-2",
                    brand.bg, brand.border,
                  )}
                >
                  <span className={cn(text.body)}>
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
                    <span className={cn(text.body)}>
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
          className={cn(tpl.callout, "mt-5")}
        >
          <div className="mb-1.5 flex items-center gap-1.5">
            <AlertCircle className={cn("h-3.5 w-3.5 opacity-60", brand.text)} />
            <span className={cn(text.micro, brand.text, "opacity-50")}>
              Recommendation
            </span>
          </div>
          <p className={cn(text.body)}>{recommendation}</p>
        </motion.div>
      )}

      {/* ---- Insights ---- */}
      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
