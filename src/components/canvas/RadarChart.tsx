"use client";

import React from "react";
import { motion } from "framer-motion";
import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RadarAxis {
  label: string;
  value: number; // 0–100
  max?: number;  // defaults to 100
}

export interface RadarChartProps {
  title?: string;
  axes: RadarAxis[];
  /** Optional second dataset for comparison */
  comparison?: { label: string; values: number[] };
  insights?: string[];
}

// ---------------------------------------------------------------------------
// SVG Radar generator
// ---------------------------------------------------------------------------

const SIZE = 280;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 110;
const RINGS = 4;

function polarToCartesian(
  angle: number,
  radius: number,
): { x: number; y: number } {
  // Start from top (angle 0 = 12 o'clock), go clockwise
  const rad = ((angle - 90) * Math.PI) / 180;
  return {
    x: CX + radius * Math.cos(rad),
    y: CY + radius * Math.sin(rad),
  };
}

function buildPolygonPoints(
  values: number[],
  maxValues: number[],
  count: number,
): string {
  const angleStep = 360 / count;
  return values
    .map((val, i) => {
      const max = maxValues[i] || 100;
      const r = (Math.min(val, max) / max) * RADIUS;
      const { x, y } = polarToCartesian(i * angleStep, r);
      return `${x},${y}`;
    })
    .join(" ");
}

// ---------------------------------------------------------------------------
// Sub-components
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

export default function RadarChart({
  title,
  axes,
  comparison,
  insights,
}: RadarChartProps) {
  const count = axes.length;
  if (count < 3) return null; // Need at least 3 axes for a radar

  const angleStep = 360 / count;
  const maxValues = axes.map((a) => a.max || 100);
  const values = axes.map((a) => a.value);
  const mainPoints = buildPolygonPoints(values, maxValues, count);

  const compPoints = comparison
    ? buildPolygonPoints(comparison.values, maxValues, count)
    : null;

  // Overall average score
  const avgScore = Math.round(
    values.reduce((sum, v, i) => sum + (v / maxValues[i]) * 100, 0) / count,
  );

  return (
    <div className="w-full">
      {title && (
        <h2 className="mb-4 text-sm font-semibold text-white/90">{title}</h2>
      )}

      <div className="flex flex-col items-center gap-4">
        {/* SVG Radar */}
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="overflow-visible"
        >
          {/* Concentric rings */}
          {Array.from({ length: RINGS }).map((_, ri) => {
            const r = ((ri + 1) / RINGS) * RADIUS;
            const points = Array.from({ length: count })
              .map((_, i) => {
                const { x, y } = polarToCartesian(i * angleStep, r);
                return `${x},${y}`;
              })
              .join(" ");
            return (
              <polygon
                key={ri}
                points={points}
                fill="none"
                stroke="rgba(255,255,255,0.04)"
                strokeWidth="1"
              />
            );
          })}

          {/* Axis lines */}
          {axes.map((_, i) => {
            const { x, y } = polarToCartesian(i * angleStep, RADIUS);
            return (
              <line
                key={i}
                x1={CX}
                y1={CY}
                x2={x}
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />
            );
          })}

          {/* Comparison data polygon */}
          {compPoints && (
            <motion.polygon
              points={compPoints}
              fill="rgba(251,191,36,0.06)"
              stroke="rgba(251,191,36,0.4)"
              strokeWidth="1.5"
              strokeLinejoin="round"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.4 }}
            />
          )}

          {/* Main data polygon */}
          <motion.polygon
            points={mainPoints}
            fill="rgba(218,78,36,0.10)"
            stroke="#DA4E24"
            strokeWidth="2"
            strokeLinejoin="round"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, ease: "easeOut", delay: 0.15 }}
            style={{ transformOrigin: `${CX}px ${CY}px` }}
          />

          {/* Data points */}
          {values.map((val, i) => {
            const max = maxValues[i];
            const r = (Math.min(val, max) / max) * RADIUS;
            const { x, y } = polarToCartesian(i * angleStep, r);
            return (
              <motion.circle
                key={i}
                cx={x}
                cy={y}
                r="4"
                fill="#DA4E24"
                stroke="rgba(10,10,10,0.8)"
                strokeWidth="2"
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3 + i * 0.05, duration: 0.3 }}
              />
            );
          })}

          {/* Axis labels */}
          {axes.map((axis, i) => {
            const labelR = RADIUS + 20;
            const { x, y } = polarToCartesian(i * angleStep, labelR);
            return (
              <text
                key={i}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-white/40 text-[10px] font-medium"
              >
                {axis.label}
              </text>
            );
          })}

          {/* Center score */}
          <text
            x={CX}
            y={CY - 6}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-white/80 text-lg font-bold"
          >
            {avgScore}
          </text>
          <text
            x={CX}
            y={CY + 10}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-white/25 text-[9px] font-medium uppercase tracking-wider"
          >
            avg
          </text>
        </svg>

        {/* Legend */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-1.5 rounded-full bg-[#DA4E24]" />
            <span className="text-[10px] text-white/40">Current</span>
          </div>
          {comparison && (
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-1.5 rounded-full bg-amber-400" />
              <span className="text-[10px] text-white/40">
                {comparison.label}
              </span>
            </div>
          )}
        </div>

        {/* Axis breakdown */}
        <div className="w-full grid grid-cols-2 gap-2 mt-2">
          {axes.map((axis, i) => {
            const max = maxValues[i];
            const pct = Math.round((axis.value / max) * 100);
            const color =
              pct >= 75
                ? "text-emerald-400"
                : pct >= 50
                  ? "text-amber-400"
                  : "text-red-400";
            const barColor =
              pct >= 75
                ? "bg-emerald-400"
                : pct >= 50
                  ? "bg-amber-400"
                  : "bg-red-400";

            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + i * 0.04 }}
                className="flex items-center gap-2"
              >
                <span className="text-[10px] text-white/40 w-24 truncate">
                  {axis.label}
                </span>
                <div className="flex-1 h-1.5 rounded-full bg-white/[0.04] overflow-hidden">
                  <motion.div
                    className={cn("h-full rounded-full", barColor)}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{
                      duration: 0.6,
                      ease: "easeOut",
                      delay: 0.5 + i * 0.04,
                    }}
                  />
                </div>
                <span
                  className={cn(
                    "text-[10px] font-bold tabular-nums w-8 text-right",
                    color,
                  )}
                >
                  {axis.value}
                </span>
              </motion.div>
            );
          })}
        </div>
      </div>

      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
