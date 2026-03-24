"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  BarChart3,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { surface, brand, status, hoverCard } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface KPI {
  label: string;
  value: string;
  change?: string;
  trend?: "up" | "down" | "flat";
  status?: "good" | "warning" | "critical";
}

interface Stage {
  name: string;
  range: string;
  status: "completed" | "active" | "upcoming";
  description: string;
  milestones: string[];
}

interface ChartConfig {
  type: "line" | "bar" | "area";
  data: Array<{ name: string; value: number; [key: string]: unknown }>;
  xKey?: string;
  yKey?: string;
}

interface BreakdownItem {
  label: string;
  value: string;
  percentage?: number;
}

export interface MetricsDashboardProps {
  title: string;
  period?: string;
  kpis: KPI[];
  stages?: Stage[];
  chart?: ChartConfig;
  breakdown?: BreakdownItem[];
  insights?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const trendIcons = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus,
} as const;

function trendColor(trend?: string, kpiStatus?: string): string {
  if (kpiStatus && kpiStatus in status) {
    return status[kpiStatus as keyof typeof status].text;
  }
  if (trend === "up") return "text-emerald-400";
  if (trend === "down") return "text-red-400";
  return "text-white/40";
}

function statusBorder(s?: string): string {
  if (s === "good") return "border-l-emerald-400";
  if (s === "warning") return "border-l-amber-400";
  if (s === "critical") return "border-l-red-400";
  return "border-l-transparent";
}

function stageStyle(s: string) {
  if (s === "completed")
    return {
      dot: "bg-emerald-400",
      line: "bg-emerald-400",
      text: "text-white/80",
      bg: "bg-emerald-400/[0.06]",
      border: "border-emerald-400/[0.10]",
    };
  if (s === "active")
    return {
      dot: brand.bg.replace("bg-", "bg-").replace("/[0.06]", "") || "bg-[#DA4E24]",
      line: "bg-[#DA4E24]/40",
      text: "text-[#DA4E24]",
      bg: brand.bg,
      border: brand.border,
    };
  return {
    dot: "bg-white/20",
    line: "bg-white/[0.06]",
    text: "text-white/40",
    bg: "bg-white/[0.02]",
    border: "border-white/[0.06]",
  };
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function KPICard({ kpi, index }: { kpi: KPI; index: number }) {
  const TrendIcon = kpi.trend ? trendIcons[kpi.trend] : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.06 }}
      className={cn(
        "rounded-xl border-l-2 border p-4",
        surface.normal.border,
        surface.normal.bg,
        statusBorder(kpi.status),
        hoverCard,
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">
        {kpi.label}
      </p>
      <p className="mt-1.5 text-2xl font-bold tabular-nums text-white/90">
        {kpi.value}
      </p>
      {kpi.change && (
        <div className="mt-2 flex items-center gap-1.5">
          {TrendIcon && (
            <TrendIcon
              className={cn("h-3 w-3", trendColor(kpi.trend, kpi.status))}
            />
          )}
          <span
            className={cn(
              "text-[10px] font-semibold tabular-nums",
              trendColor(kpi.trend, kpi.status),
            )}
          >
            {kpi.change}
          </span>
        </div>
      )}
    </motion.div>
  );
}

function StagesTimeline({ stages }: { stages: Stage[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
      className="mt-6"
    >
      <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-white/50">
        Stages
      </p>
      <div className="flex items-start gap-0">
        {stages.map((stage, i) => {
          const s = stageStyle(stage.status);
          return (
            <div key={i} className="flex flex-1 flex-col items-center">
              {/* Connector + dot */}
              <div className="flex w-full items-center">
                {i > 0 && (
                  <div className={cn("h-0.5 flex-1", stageStyle(stages[i - 1].status).line)} />
                )}
                <div
                  className={cn(
                    "h-3 w-3 shrink-0 rounded-full border-2",
                    stage.status === "active"
                      ? "border-[#DA4E24] bg-[#DA4E24]"
                      : stage.status === "completed"
                        ? "border-emerald-400 bg-emerald-400"
                        : "border-white/20 bg-transparent",
                  )}
                />
                {i < stages.length - 1 && (
                  <div className={cn("h-0.5 flex-1", s.line)} />
                )}
              </div>
              {/* Label */}
              <div className="mt-3 w-full px-1 text-center">
                <p className={cn("text-[11px] font-semibold", s.text)}>
                  {stage.name}
                </p>
                <p className="mt-0.5 text-[10px] text-white/30">{stage.range}</p>
                <p className="mt-1 text-[10px] leading-relaxed text-white/40">
                  {stage.description}
                </p>
                {stage.milestones.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {stage.milestones.map((m, mi) => (
                      <p key={mi} className="text-[9px] text-white/30">
                        • {m}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

function ChartSection({ chart }: { chart: ChartConfig }) {
  const xKey = chart.xKey ?? "name";
  const yKey = chart.yKey ?? "value";

  const chartContent = () => {
    switch (chart.type) {
      case "bar":
        return (
          <BarChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis
              dataKey={xKey}
              tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                background: "rgba(0,0,0,0.85)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 8,
                fontSize: 11,
                color: "rgba(255,255,255,0.7)",
              }}
            />
            <Bar dataKey={yKey} fill="#DA4E24" radius={[4, 4, 0, 0]} />
          </BarChart>
        );
      case "area":
        return (
          <AreaChart data={chart.data}>
            <defs>
              <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#DA4E24" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#DA4E24" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis
              dataKey={xKey}
              tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                background: "rgba(0,0,0,0.85)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 8,
                fontSize: 11,
                color: "rgba(255,255,255,0.7)",
              }}
            />
            <Area
              type="monotone"
              dataKey={yKey}
              stroke="#DA4E24"
              fill="url(#areaGrad)"
              strokeWidth={2}
            />
          </AreaChart>
        );
      default:
        return (
          <LineChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis
              dataKey={xKey}
              tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                background: "rgba(0,0,0,0.85)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 8,
                fontSize: 11,
                color: "rgba(255,255,255,0.7)",
              }}
            />
            <Line
              type="monotone"
              dataKey={yKey}
              stroke="#DA4E24"
              strokeWidth={2}
              dot={{ fill: "#DA4E24", r: 3 }}
            />
          </LineChart>
        );
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="mt-6"
    >
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/50">
        Trend
      </p>
      <div className={cn("rounded-xl border p-4", surface.normal.border, surface.normal.bg)}>
        <ResponsiveContainer width="100%" height={200}>
          {chartContent()}
        </ResponsiveContainer>
      </div>
    </motion.div>
  );
}

function BreakdownSection({ breakdown }: { breakdown: BreakdownItem[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.35 }}
      className="mt-6"
    >
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/50">
        Breakdown
      </p>
      <div className="space-y-2.5">
        {breakdown.map((item, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4 + i * 0.04 }}
            className={cn(
              "flex items-center gap-3 rounded-lg border px-3 py-2.5",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <span className="flex-1 text-[12px] text-white/70">{item.label}</span>
            {item.percentage !== undefined && (
              <div className="w-20 h-1.5 rounded-full bg-white/[0.04] overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-[#DA4E24]"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(item.percentage, 100)}%` }}
                  transition={{ duration: 0.6, ease: "easeOut", delay: 0.5 + i * 0.04 }}
                />
              </div>
            )}
            <span className="text-[11px] font-semibold tabular-nums text-white/60">
              {item.value}
            </span>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function MetricsDashboard({
  title,
  period,
  kpis,
  stages,
  chart,
  breakdown,
  insights,
}: MetricsDashboardProps) {
  const safeKpis = kpis ?? [];

  return (
    <div className="w-full">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg",
              brand.iconBox,
            )}
          >
            <BarChart3 className="h-4 w-4 text-[#DA4E24]" />
          </div>
          <h2 className="text-sm font-semibold text-white/90">{title}</h2>
        </div>
        {period && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/30">
            {period}
          </span>
        )}
      </div>

      {/* KPI grid */}
      {safeKpis.length > 0 && (
        <div
          className="grid gap-3"
          style={{
            gridTemplateColumns: `repeat(${Math.min(safeKpis.length, 3)}, minmax(0, 1fr))`,
          }}
        >
          {safeKpis.map((kpi, i) => (
            <KPICard key={i} kpi={kpi} index={i} />
          ))}
        </div>
      )}

      {/* Stages */}
      {stages && stages.length > 0 && <StagesTimeline stages={stages} />}

      {/* Chart */}
      {chart && chart.data && chart.data.length > 0 && (
        <ChartSection chart={chart} />
      )}

      {/* Breakdown */}
      {breakdown && breakdown.length > 0 && (
        <BreakdownSection breakdown={breakdown} />
      )}

      <InsightsSection insights={insights || []} />
    </div>
  );
}
