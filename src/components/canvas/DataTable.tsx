"use client";

import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { surface } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Column {
  key: string;
  label: string;
  type?: "text" | "number" | "percentage" | "currency";
}

export interface DataTableProps {
  title: string;
  columns: Column[];
  rows: Array<Record<string, string | number>>;
  totals?: Record<string, string | number>;
  highlights?: Array<{ row: number; color?: string }>;
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isNumericType(type?: string): boolean {
  return type === "number" || type === "percentage" || type === "currency";
}

function formatCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return "—";
  return String(value);
}

function highlightForRow(
  rowIndex: number,
  highlights?: Array<{ row: number; color?: string }>,
): { color?: string } | undefined {
  if (!highlights) return undefined;
  return highlights.find((h) => h.row === rowIndex);
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function DataTable({
  title,
  columns,
  rows,
  totals,
  highlights,
  insights,
}: DataTableProps) {
  const safeCols = columns ?? [];
  const safeRows = rows ?? [];

  return (
    <div className="w-full">
      {/* Header */}
      <h2 className="mb-5 text-sm font-semibold text-white/90">{title}</h2>

      {safeCols.length === 0 || safeRows.length === 0 ? (
        <div className="flex items-center justify-center py-10">
          <span className="text-xs text-white/30">No data</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <motion.table
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full border-collapse"
          >
            {/* Header row */}
            <thead>
              <tr className={cn("border-b", surface.normal.border)}>
                {safeCols.map((col) => (
                  <th
                    key={col.key}
                    className={cn(
                      "px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-white/40",
                      isNumericType(col.type) ? "text-right" : "text-left",
                    )}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>

            {/* Body rows */}
            <tbody>
              {safeRows.map((row, ri) => {
                const hl = highlightForRow(ri, highlights);
                return (
                  <motion.tr
                    key={ri}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: 0.05 + ri * 0.03 }}
                    className={cn(
                      "border-b transition-colors duration-150",
                      surface.subtle.border,
                      "hover:bg-white/[0.05]",
                      hl ? "border-l-2" : "",
                    )}
                    style={hl ? { borderLeftColor: hl.color ?? "#DA4E24" } : undefined}
                  >
                    {safeCols.map((col) => {
                      const val = row[col.key];
                      const display = formatCell(val);

                      return (
                        <td
                          key={col.key}
                          className={cn(
                            "px-3 py-2.5 text-[12px] text-white/80",
                            isNumericType(col.type)
                              ? "text-right tabular-nums"
                              : "text-left",
                          )}
                        >
                          {col.type === "percentage" && typeof val === "number" ? (
                            <div className="flex items-center justify-end gap-2">
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.04]">
                                <motion.div
                                  className="h-full rounded-full bg-[#DA4E24]"
                                  initial={{ width: 0 }}
                                  animate={{
                                    width: `${Math.min(Math.abs(val), 100)}%`,
                                  }}
                                  transition={{
                                    duration: 0.6,
                                    ease: "easeOut",
                                    delay: 0.1 + ri * 0.03,
                                  }}
                                />
                              </div>
                              <span>{display}</span>
                            </div>
                          ) : (
                            display
                          )}
                        </td>
                      );
                    })}
                  </motion.tr>
                );
              })}
            </tbody>

            {/* Totals row */}
            {totals && (
              <tfoot>
                <tr
                  className={cn(
                    "border-t",
                    surface.emphasis.border,
                    surface.emphasis.bg,
                  )}
                >
                  {safeCols.map((col) => {
                    const val = totals[col.key];
                    const display = val !== undefined ? formatCell(val) : "";
                    return (
                      <td
                        key={col.key}
                        className={cn(
                          "px-3 py-3 text-[12px] font-bold text-white/90",
                          isNumericType(col.type)
                            ? "text-right tabular-nums"
                            : "text-left",
                        )}
                      >
                        {display}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </motion.table>
        </div>
      )}

      <InsightsSection insights={insights || []} />
    </div>
  );
}
