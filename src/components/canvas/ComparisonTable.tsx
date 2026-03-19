"use client";

import React from "react";
import { motion } from "framer-motion";
import { ExternalLink, Scale } from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { cn } from "@/lib/utils";
import { surface } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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

export interface ComparisonTableProps {
  entities: Entity[];
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function scoreColor(score: number): string {
  if (score >= 8) return "bg-emerald-400";
  if (score >= 6) return "bg-sky-400";
  if (score >= 4) return "bg-amber-400";
  return "bg-red-400";
}

function initial(name: string): string {
  return name.charAt(0).toUpperCase();
}

function initialBg(name: string): string {
  const colors = [
    "bg-[#DA4E24]/20 text-[#DA4E24]",
    "bg-sky-500/20 text-sky-400",
    "bg-emerald-500/20 text-emerald-400",
    "bg-violet-500/20 text-violet-400",
    "bg-amber-500/20 text-amber-400",
    "bg-pink-500/20 text-pink-400",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function EntityHeader({ entity }: { entity: Entity }) {
  return (
    <div className="flex flex-col items-center gap-2.5 px-2">
      {entity.logo ? (
        <img
          src={entity.logo}
          alt={entity.name}
          className="h-10 w-10 rounded-xl object-cover"
        />
      ) : (
        <div
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-xl text-base font-bold",
            initialBg(entity.name),
          )}
        >
          {initial(entity.name)}
        </div>
      )}
      <span className="text-center text-sm font-semibold text-white/90">
        {entity.name}
      </span>
    </div>
  );
}

function ScoreBar({
  score,
  delay,
  isBest,
}: {
  score: number;
  delay: number;
  isBest: boolean;
}) {
  const pct = Math.min(Math.max((score / 10) * 100, 0), 100);

  return (
    <div className="mt-2 flex items-center gap-2">
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.04]">
        <motion.div
          className={cn("absolute inset-y-0 left-0 rounded-full", scoreColor(score))}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: "easeOut", delay }}
        />
      </div>
      {isBest && (
        <span className="shrink-0 rounded bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-400">
          Best
        </span>
      )}
    </div>
  );
}

function CellValue({
  dimValue,
  delay,
  isBest,
}: {
  dimValue: DimensionValue | undefined;
  delay: number;
  isBest: boolean;
}) {
  if (!dimValue) {
    return (
      <div className="p-5 text-sm text-white/20">&mdash;</div>
    );
  }

  return (
    <div className="group relative p-5">
      <div className="flex items-start gap-1.5">
        <span className="text-sm leading-relaxed text-white/70">
          {dimValue.value}
        </span>
        {dimValue.source_url && (
          <a
            href={dimValue.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
          >
            <ExternalLink className="h-3 w-3 text-white/30 hover:text-white/60" />
          </a>
        )}
      </div>
      {dimValue.score !== undefined && (
        <ScoreBar score={dimValue.score} delay={delay} isBest={isBest} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function ComparisonTable({
  entities,
  insights,
}: ComparisonTableProps) {
  const dimensionKeys = React.useMemo(() => {
    const seen = new Set<string>();
    const keys: string[] = [];
    for (const entity of entities) {
      for (const key of Object.keys(entity.dimensions)) {
        if (!seen.has(key)) {
          seen.add(key);
          keys.push(key);
        }
      }
    }
    return keys;
  }, [entities]);

  const bestPerDimension = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const dim of dimensionKeys) {
      let bestIdx = -1;
      let bestScore = -1;
      entities.forEach((entity, idx) => {
        const s = entity.dimensions[dim]?.score;
        if (s !== undefined && s > bestScore) {
          bestScore = s;
          bestIdx = idx;
        }
      });
      if (bestIdx >= 0) map[dim] = bestIdx;
    }
    return map;
  }, [entities, dimensionKeys]);

  // Count how many "Best" badges each entity has
  const winsPerEntity = React.useMemo(() => {
    const wins = new Array(entities.length).fill(0);
    for (const dim of dimensionKeys) {
      const idx = bestPerDimension[dim];
      if (idx !== undefined) wins[idx]++;
    }
    return wins;
  }, [entities, dimensionKeys, bestPerDimension]);

  const entityColStyle: React.CSSProperties = {
    minWidth: entities.length > 3 ? 220 : undefined,
  };

  return (
    <div className="w-full">
      {/* Summary header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-400/[0.08] border border-amber-400/[0.12] flex items-center justify-center">
            <Scale className="w-4 h-4 text-amber-400" />
          </div>
          <h2 className="text-sm font-semibold text-white/90">Comparison</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-bold tabular-nums text-white/40">
            {entities.length} entities
          </span>
          <div className={cn("h-3 w-px", surface.subtle.border)} />
          <span className="text-[10px] font-bold tabular-nums text-white/40">
            {dimensionKeys.length} dimensions
          </span>
        </div>
      </div>

      {/* Scrollable wrapper */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          {/* Header row: entity cards */}
          <thead>
            <tr>
              <th className="min-w-[180px] p-5" />
              {entities.map((entity, i) => (
                <th key={i} className="p-5" style={entityColStyle}>
                  <EntityHeader entity={entity} />
                  {winsPerEntity[i] > 0 && (
                    <div className="mt-2 text-center">
                      <span className="text-[9px] font-bold text-emerald-400/60 tabular-nums">
                        {winsPerEntity[i]} best
                      </span>
                    </div>
                  )}
                </th>
              ))}
            </tr>
          </thead>

          {/* Dimension rows */}
          <tbody>
            {dimensionKeys.map((dim, rowIdx) => (
              <motion.tr
                key={dim}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.35,
                  ease: "easeOut",
                  delay: rowIdx * 0.03,
                }}
                className={cn("border-t", surface.subtle.border)}
              >
                <td className="min-w-[180px] p-5 align-top">
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/40">
                    {dim.replace(/_/g, " ")}
                  </span>
                </td>
                {entities.map((entity, eIdx) => (
                  <td
                    key={eIdx}
                    className="align-top"
                    style={entityColStyle}
                  >
                    <CellValue
                      dimValue={entity.dimensions[dim]}
                      delay={rowIdx * 0.03 + 0.15}
                      isBest={bestPerDimension[dim] === eIdx}
                    />
                  </td>
                ))}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      <InsightsSection insights={insights || []} />
    </div>
  );
}
