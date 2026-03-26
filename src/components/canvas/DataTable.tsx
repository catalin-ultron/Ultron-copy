"use client";

import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { brand, text, tpl } from "./shared/tokens";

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
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isNumericType(type?: string): boolean {
  return type === "number" || type === "percentage" || type === "currency";
}

function formatCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return "-";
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
  recommendations,
}: DataTableProps) {
  const safeCols = columns ?? [];
  const safeRows = rows ?? [];

  return (
    <div className="w-full">
      {/* Header */}
      <h2 className={cn("mb-5", text.title)}>{title}</h2>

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
              <tr className={tpl.headerBorder}>
                {safeCols.map((col) => (
                  <th
                    key={col.key}
                    className={cn(
                      "px-3 py-2.5",
                      text.columnHeader,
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
                      tpl.rowBorder,
                      "transition-colors duration-150",
                      "hover:bg-white/[0.05]",
                      hl ? "border-l-2" : "",
                    )}
                    style={hl ? { borderLeftColor: hl.color ?? brand.hex } : undefined}
                  >
                    {safeCols.map((col) => {
                      const val = row[col.key];
                      const display = formatCell(val);

                      return (
                        <td
                          key={col.key}
                          className={cn(
                            "px-3 py-2.5",
                            text.bodySecondary,
                            isNumericType(col.type)
                              ? "text-right tabular-nums"
                              : "text-left",
                          )}
                        >
                          {col.type === "percentage" && typeof val === "number" ? (
                            <div className="flex items-center justify-end gap-2">
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.04]">
                                <motion.div
                                  className={cn("h-full rounded-full", brand.bgSolid)}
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
                    tpl.cardEmphasis,
                  )}
                >
                  {safeCols.map((col) => {
                    const val = totals[col.key];
                    const display = val !== undefined ? formatCell(val) : "";
                    return (
                      <td
                        key={col.key}
                        className={cn(
                          "px-3 py-3",
                          text.bodySecondary,
                          "font-bold text-white/90",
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

      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
