"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface DimensionValue {
  value: string;
  score?: number;
  source_url?: string;
}

interface Entity {
  name: string;
  logo?: string;
  dimensions: Record<string, DimensionValue>;
}

interface ComparisonTableProps {
  entities: Entity[];
}

function scoreColor(score?: number): string {
  if (score === undefined) return "text-[rgba(255,255,255,0.6)]";
  if (score >= 7) return "text-[#34C759]";
  if (score >= 4) return "text-[#FFD60A]";
  return "text-[#FF453A]";
}

function scoreBg(score?: number): string {
  if (score === undefined) return "";
  if (score >= 7) return "bg-[rgba(52,199,89,0.06)]";
  if (score >= 4) return "bg-[rgba(255,214,10,0.06)]";
  return "bg-[rgba(255,69,58,0.06)]";
}

export default function ComparisonTable({ entities }: ComparisonTableProps) {
  const [tooltip, setTooltip] = useState<{ key: string; url: string } | null>(null);

  if (entities.length === 0) return null;

  const dimensions = Object.keys(entities[0].dimensions);

  return (
    <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/[0.06]">
            <th className="text-left px-4 py-3 text-[11px] font-medium text-[rgba(255,255,255,0.4)] uppercase tracking-wider">
              Dimension
            </th>
            {entities.map((entity) => (
              <th key={entity.name} className="text-left px-4 py-3">
                <div className="flex items-center gap-2">
                  {entity.logo && (
                    <div className="w-6 h-6 rounded-md bg-white/[0.06] flex items-center justify-center text-[10px] font-bold text-white/60">
                      {entity.name[0]}
                    </div>
                  )}
                  <span className="text-xs font-semibold text-white">{entity.name}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dimensions.map((dim, i) => (
            <tr
              key={dim}
              className={cn(
                "border-b border-white/[0.03] transition-colors hover:bg-white/[0.02]",
                i === dimensions.length - 1 && "border-b-0"
              )}
            >
              <td className="px-4 py-3 text-xs font-medium text-[rgba(255,255,255,0.5)] capitalize">
                {dim.replace(/_/g, " ")}
              </td>
              {entities.map((entity) => {
                const cell = entity.dimensions[dim];
                if (!cell) return <td key={entity.name} className="px-4 py-3 text-xs text-white/30">—</td>;

                const cellKey = `${entity.name}-${dim}`;

                return (
                  <td
                    key={entity.name}
                    className={cn("px-4 py-3 relative", scoreBg(cell.score))}
                    onMouseEnter={() => cell.source_url && setTooltip({ key: cellKey, url: cell.source_url })}
                    onMouseLeave={() => setTooltip(null)}
                  >
                    <div className="flex items-center gap-2">
                      <span className={cn("text-xs", scoreColor(cell.score))}>
                        {cell.value}
                      </span>
                      {cell.score !== undefined && (
                        <span className={cn(
                          "text-[9px] font-mono px-1.5 py-0.5 rounded-md border",
                          cell.score >= 7
                            ? "border-[rgba(52,199,89,0.2)] text-[#34C759]"
                            : cell.score >= 4
                            ? "border-[rgba(255,214,10,0.2)] text-[#FFD60A]"
                            : "border-[rgba(255,69,58,0.2)] text-[#FF453A]"
                        )}>
                          {cell.score}/10
                        </span>
                      )}
                    </div>
                    {tooltip?.key === cellKey && (
                      <div className="absolute z-10 bottom-full left-4 mb-1 px-2.5 py-1.5 text-[10px] bg-[#1a1a1f] border border-white/10 rounded-lg text-white/60 whitespace-nowrap shadow-xl">
                        Source: {tooltip.url}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
