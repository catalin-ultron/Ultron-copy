"use client";

import React from "react";
import { motion } from "framer-motion";
import { ExternalLink, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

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
          transition={{ duration: 0.6, ease: "easeOut", delay }}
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

export default function ComparisonTable({
  entities,
  insights,
}: ComparisonTableProps) {
  // Collect all unique dimension keys, maintaining insertion order from the
  // first entity that declares them.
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

  // Pre-compute best entity index per dimension (highest score wins).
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

  // Column width: dimension label gets a fixed min, entities share the rest.
  const entityColStyle: React.CSSProperties = {
    minWidth: entities.length > 3 ? 220 : undefined,
  };

  return (
    <div className="w-full">
      {/* Scrollable wrapper */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          {/* ---- Header row: entity cards ---- */}
          <thead>
            <tr>
              {/* Spacer for the dimension label column */}
              <th className="min-w-[180px] p-5" />
              {entities.map((entity, i) => (
                <th key={i} className="p-5" style={entityColStyle}>
                  <EntityHeader entity={entity} />
                </th>
              ))}
            </tr>
          </thead>

          {/* ---- Dimension rows ---- */}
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
                className="border-t border-white/[0.04]"
              >
                {/* Dimension label */}
                <td className="min-w-[180px] p-5 align-top">
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/40">
                    {dim.replace(/_/g, " ")}
                  </span>
                </td>

                {/* Entity values */}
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

      {/* ---- Insights ---- */}
      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
