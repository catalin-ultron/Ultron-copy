"use client";

import React from "react";
import { motion } from "framer-motion";
import { Radar } from "lucide-react";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { scoreStatus, status } from "./shared/tokens";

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
// Main component
// ---------------------------------------------------------------------------

export default function RadarChart({
  title,
  axes,
  comparison,
  insights,
}: RadarChartProps) {
  const count = axes.length;
  if (count < 3) return null;

  const angleStep = 360 / count;
  const maxValues = axes.map((a) => a.max || 100);
  const values = axes.map((a) => a.value);
  const mainPoints = buildPolygonPoints(values, maxValues, count);

  const compPoints = comparison
    ? buildPolygonPoints(comparison.values, maxValues, count)
    : null;

  const avgScore = Math.round(
    values.reduce((sum, v, i) => sum + (v / maxValues[i]) * 100, 0) / count,
  );

  const avgStatus = scoreStatus(avgScore);
  const highCount = values.filter((v, i) => (v / maxValues[i]) * 100 >= 75).length;
  const lowCount = values.filter((v, i) => (v / maxValues[i]) * 100 < 50).length;

  return (
    <div className="w-full">
      {/* Summary header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center",
              status[avgStatus].bg,
              status[avgStatus].border,
              "border",
            )}
          >
            <Radar className={cn("w-4 h-4", status[avgStatus].text)} />
          </div>
          <h2 className="text-sm font-semibold text-white/90">
            {title || "Radar Chart"}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <div className={cn("w-2 h-2 rounded-full", status.good.dot)} />
            <span className="text-[10px] font-bold tabular-nums text-white/40">
              {highCount} strong
            </span>
          </div>
          {lowCount > 0 && (
            <div className="flex items-center gap-1.5">
              <div className={cn("w-2 h-2 rounded-full", status.critical.dot)} />
              <span className="text-[10px] font-bold tabular-nums text-white/40">
                {lowCount} weak
              </span>
            </div>
          )}
          <span className={cn("text-[10px] font-bold tabular-nums", status[avgStatus].text)}>
            {avgScore} avg
          </span>
        </div>
      </div>

      <div className="flex flex-col items-center gap-4">
        {/* SVG Radar */}
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="w-full max-w-[320px] overflow-visible"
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
              transition={{ duration: 0.5, delay: 0.4 }}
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
            transition={{ duration: 0.5, ease: "easeOut", delay: 0.15 }}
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
            const s = scoreStatus(pct);
            const barColor = status[s].dot;
            const textColor = status[s].text;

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
                      duration: 0.5,
                      ease: "easeOut",
                      delay: 0.5 + i * 0.04,
                    }}
                  />
                </div>
                <span
                  className={cn(
                    "text-[10px] font-bold tabular-nums w-8 text-right",
                    textColor,
                  )}
                >
                  {axis.value}
                </span>
              </motion.div>
            );
          })}
        </div>
      </div>

      <InsightsSection insights={insights || []} />
    </div>
  );
}
