"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
  Target,
  BarChart3,
  Globe,
  Layers,
  MessageSquare,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { brand, surface } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface HookData {
  metric: string;
  label: string;
  benchmark: number;
  benchmarkLabel: string;
  insight: string;
}

interface QuickWin {
  title: string;
  metric?: string;
  description: string;
  icon?: string;
  impact?: number;
}

interface ImpactPhase {
  label: string;
  title: string;
  value: number;
}

interface ImpactData {
  title?: string;
  subtitle?: string;
  currentValue: number;
  currentLabel?: string;
  phases: ImpactPhase[];
  unit?: string;
  yAxisLabel?: string;
  milestoneValue?: number;
  milestoneLabel?: string;
}

interface ProcessStep {
  step: number;
  title: string;
  description: string;
  status?: "ready" | "in-progress" | "planned";
}

interface ProofData {
  metric: string;
  context: string;
  detail?: string;
}

interface CtaData {
  label: string;
  url?: string;
  note?: string;
}

export interface LeadMagnetProps {
  headline: string;
  subheadline?: string;
  preparedFor: string;
  preparedBy?: string;
  date?: string;
  hook: HookData;
  quickWins: QuickWin[];
  impact?: ImpactData;
  process: ProcessStep[];
  proof?: ProofData;
  cta: CtaData;
}

// ---------------------------------------------------------------------------
// Icon mapping
// ---------------------------------------------------------------------------

const ICON_MAP: Record<string, React.ElementType> = {
  "trending-up": TrendingUp,
  growth: TrendingUp,
  users: Users,
  audience: Users,
  zap: Zap,
  automation: Zap,
  target: Target,
  "bar-chart": BarChart3,
  analytics: BarChart3,
  globe: Globe,
  website: Globe,
  layers: Layers,
  content: Layers,
  "message-square": MessageSquare,
  messaging: MessageSquare,
  calendar: Calendar,
  sparkles: Sparkles,
};

function resolveIcon(name?: string): React.ElementType {
  if (!name) return Sparkles;
  return ICON_MAP[name.toLowerCase()] || Sparkles;
}

// ---------------------------------------------------------------------------
// Horizontal Benchmark Gauge
// ---------------------------------------------------------------------------

function BenchmarkGauge({
  value,
  benchmarkLabel,
}: {
  value: number;
  benchmarkLabel: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const color =
    clamped >= 70 ? "#34d399" : clamped >= 40 ? "#fbbf24" : "#f87171";

  return (
    <div className="w-full space-y-3">
      <div className="relative w-full h-3 rounded-full bg-white/[0.06] overflow-hidden">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}44, ${color})` }}
          initial={{ width: 0 }}
          animate={{ width: `${clamped}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.4 }}
        />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs font-heading text-white/60">0</span>
        <span className="text-xs font-heading font-medium text-white/70">{benchmarkLabel}</span>
        <span className="text-xs font-heading text-white/60">100</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Impact Insight — Ladder chart: stepped columns rising left-to-right
// ---------------------------------------------------------------------------

function formatVal(value: number, unit?: string): string {
  if (unit === "$" && value >= 1000) return `$${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  if (unit === "$") return `$${value}`;
  if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return String(value);
}

function ImpactProjection({ data }: { data: ImpactData }) {
  const {
    phases: stages,
    currentValue,
    unit = "",
    milestoneValue,
    milestoneLabel,
    currentLabel = "You today",
  } = data;
  if (!stages || stages.length === 0) return null;

  // All columns: "you" + each stage
  const allCols = [
    { value: currentValue, label: currentLabel, title: "" },
    ...stages,
  ];
  const n = allCols.length;
  const maxVal = Math.max(...allCols.map((c) => c.value)) * 1.15;

  // Layout — using HTML/CSS for clean text rendering with our fonts
  const chartH = 220;
  const hPct = (v: number) => Math.max(4, (v / maxVal) * 100);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <BarChart3 className="w-4 h-4 text-[#DA4E24]" />
        <h3 className="text-sm font-heading font-bold uppercase tracking-wider text-white/80">
          {data.title || "Growth Insight"}
        </h3>
      </div>
      {data.subtitle && (
        <p className="text-sm font-body text-white/60 leading-relaxed">
          {data.subtitle}
        </p>
      )}

      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          surface.normal.border,
          surface.normal.bg,
        )}
      >
        <div className="p-6 pb-4">
          {/* Y-axis + chart area */}
          <div className="flex gap-3">
            {/* Y-axis labels */}
            <div
              className="flex flex-col justify-between flex-shrink-0 w-12 py-1"
              style={{ height: chartH }}
            >
              {[1, 0.75, 0.5, 0.25, 0].map((f) => (
                <span
                  key={f}
                  className="text-[10px] font-heading font-medium text-white/40 tabular-nums text-right leading-none"
                >
                  {formatVal(Math.round(maxVal * f), unit)}
                </span>
              ))}
            </div>

            {/* Chart area */}
            <div className="flex-1 relative" style={{ height: chartH }}>
              {/* Grid lines */}
              {[0.25, 0.5, 0.75, 1].map((f) => (
                <div
                  key={f}
                  className="absolute left-0 right-0 border-t border-dashed border-white/[0.05]"
                  style={{ bottom: `${f * 100}%` }}
                />
              ))}

              {/* Milestone line */}
              {milestoneValue != null && (
                <div
                  className="absolute left-0 right-0 z-10"
                  style={{ bottom: `${hPct(milestoneValue)}%` }}
                >
                  <div className="border-t-[1.5px] border-dashed border-[#DA4E24]/30 w-full" />
                  {milestoneLabel && (
                    <span className="absolute right-0 -top-[18px] text-[9px] font-heading font-bold text-[#DA4E24]/60 uppercase tracking-wider">
                      {milestoneLabel}
                    </span>
                  )}
                </div>
              )}

              {/* Columns — ladder style, NO text inside */}
              <div className="absolute inset-0 flex items-end gap-[3px]">
                {allCols.map((col, i) => {
                  const isFirst = i === 0;
                  const height = `${hPct(col.value)}%`;
                  const opacity = isFirst
                    ? 1
                    : 0.06 + (i / (n - 1)) * 0.16;

                  return (
                    <div key={col.label} className="flex-1 relative flex flex-col items-end justify-end">
                      {/* Value label — ABOVE column */}
                      <div className="w-full text-center mb-2">
                        <span
                          className={cn(
                            "text-sm font-heading font-bold tabular-nums",
                            isFirst ? "text-white/90" : "text-[#DA4E24]",
                          )}
                        >
                          {formatVal(col.value, unit)}
                        </span>
                      </div>

                      {/* Column bar */}
                      <motion.div
                        className="w-full rounded-t-lg"
                        style={{
                          backgroundColor: isFirst
                            ? "rgba(255,255,255,0.04)"
                            : `rgba(218, 78, 36, ${opacity})`,
                          border: isFirst
                            ? "1px solid rgba(255,255,255,0.06)"
                            : `1px solid rgba(218, 78, 36, ${opacity + 0.06})`,
                          borderBottom: "none",
                        }}
                        initial={{ height: 0 }}
                        animate={{ height }}
                        transition={{
                          duration: 0.6,
                          ease: "easeOut",
                          delay: 0.2 + i * 0.1,
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Bottom axis */}
              <div className="absolute bottom-0 left-0 right-0 h-px bg-white/[0.08]" />
            </div>
          </div>

          {/* X-axis labels — BELOW the chart, outside columns */}
          <div className="flex gap-[3px] mt-3" style={{ marginLeft: 60 }}>
            {allCols.map((col, i) => {
              const isFirst = i === 0;
              return (
                <div key={`label-${col.label}`} className="flex-1 text-center space-y-0.5">
                  <p
                    className={cn(
                      "text-xs font-heading font-bold leading-tight",
                      isFirst ? "text-white/80" : "text-[#DA4E24]",
                    )}
                  >
                    {col.label}
                  </p>
                  {col.title && (
                    <p className="text-[10px] font-heading font-medium text-white/50 leading-tight">
                      {col.title}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quick Win Card
// ---------------------------------------------------------------------------

interface QuickWinCardProps {
  win: QuickWin;
  index: number;
}

function QuickWinCard({ win, index }: QuickWinCardProps) {
  const Icon = resolveIcon(win.icon);
  const impactFill = win.impact ?? 70;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 + index * 0.12, duration: 0.45 }}
      className={cn(
        "rounded-xl border p-5 flex flex-col",
        surface.normal.border,
        surface.normal.bg,
        "hover:border-white/[0.12] transition-colors",
      )}
    >
      {/* Top row: icon + metric */}
      <div className="flex items-start justify-between mb-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/[0.06] border border-white/[0.10]">
          <Icon className="w-[18px] h-[18px] text-white/70" />
        </div>
        {win.metric && (
          <motion.span
            className="text-2xl font-heading font-bold text-[#DA4E24] tabular-nums"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.6 + index * 0.12, duration: 0.35, type: "spring" }}
          >
            {win.metric}
          </motion.span>
        )}
      </div>

      {/* Title */}
      <h4 className="text-sm font-heading font-semibold text-white mb-2">
        {win.title}
      </h4>

      {/* Description */}
      <p className="text-[13px] font-body text-white/65 leading-relaxed flex-1 mb-4">
        {win.description}
      </p>

      {/* Impact bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-heading font-semibold uppercase tracking-wider text-white/50">
            Impact
          </span>
          <span className="text-[11px] font-heading font-bold tabular-nums text-white/50">
            {impactFill}%
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-[#DA4E24]"
            initial={{ width: 0 }}
            animate={{ width: `${impactFill}%` }}
            transition={{ duration: 0.8, ease: "easeOut", delay: 0.7 + index * 0.1 }}
          />
        </div>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Process Flow
// ---------------------------------------------------------------------------

function ProcessFlow({ steps }: { steps: ProcessStep[] }) {
  const statusConfig = (s?: string) => {
    if (s === "ready")
      return {
        ring: "border-emerald-400/40",
        icon: CheckCircle2,
        iconColor: "text-emerald-400",
        label: "Ready",
        labelColor: "text-emerald-400/80",
      };
    if (s === "in-progress")
      return {
        ring: "border-[#DA4E24]/40",
        icon: Clock,
        iconColor: "text-[#DA4E24]",
        label: "In Progress",
        labelColor: "text-[#DA4E24]/80",
      };
    return {
      ring: "border-white/15",
      icon: Circle,
      iconColor: "text-white/40",
      label: "Planned",
      labelColor: "text-white/50",
    };
  };

  return (
    <div className="relative">
      {steps.map((step, i) => {
        const config = statusConfig(step.status);
        const StepIcon = config.icon;
        const isLast = i === steps.length - 1;

        return (
          <motion.div
            key={step.step}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 + i * 0.12, duration: 0.4 }}
            className="relative flex gap-4"
          >
            {/* Left: Node + connector */}
            <div className="flex flex-col items-center flex-shrink-0 w-11">
              <div
                className={cn(
                  "w-11 h-11 rounded-xl border-2 flex items-center justify-center bg-white/[0.02]",
                  config.ring,
                )}
              >
                <StepIcon className={cn("w-5 h-5", config.iconColor)} />
              </div>
              {!isLast && (
                <div className="w-px flex-1 min-h-[24px] bg-gradient-to-b from-white/10 to-white/[0.04]" />
              )}
            </div>

            {/* Right: Content */}
            <div className={cn("flex-1", isLast ? "pb-0" : "pb-6")}>
              <div className="flex items-center gap-2.5 mb-1">
                <span className="text-xs font-heading font-bold text-white/50 uppercase tracking-wider">
                  Step {step.step}
                </span>
                <span className={cn("text-[11px] font-heading font-bold uppercase tracking-wider", config.labelColor)}>
                  {config.label}
                </span>
              </div>
              <h4 className="text-sm font-heading font-semibold text-white mb-1">
                {step.title}
              </h4>
              <p className="text-[13px] font-body text-white/60 leading-relaxed">
                {step.description}
              </p>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function LeadMagnet({
  headline,
  subheadline,
  preparedFor,
  preparedBy,
  date,
  hook,
  quickWins = [],
  impact,
  process = [],
  proof,
  cta,
}: LeadMagnetProps) {
  return (
    <div className="w-full space-y-8">
      {/* ── HERO ─────────────────────────────────────── */}
      <div className="space-y-4">
        {/* Top bar */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-2 h-2 rounded-full bg-[#DA4E24]" />
            <span className="text-sm font-heading font-medium text-white/70">
              Prepared for{" "}
              <span className="text-white font-semibold">{preparedFor}</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            {preparedBy && (
              <span className="text-xs font-heading text-white/50">
                by {preparedBy}
              </span>
            )}
            {date && (
              <span className="text-xs font-heading text-white/40">{date}</span>
            )}
          </div>
        </div>

        {/* Headline */}
        <div className="space-y-3">
          <h1 className="text-2xl font-heading font-bold text-white leading-snug">
            {headline}
          </h1>
          {subheadline && (
            <p className="text-sm font-body text-white/65 leading-relaxed">
              {subheadline}
            </p>
          )}
        </div>

        {/* Accent line */}
        <div className="h-px bg-gradient-to-r from-[#DA4E24]/50 via-[#DA4E24]/10 to-transparent" />
      </div>

      {/* ── THE HOOK ─────────────────────────────────── */}
      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          "border-[#DA4E24]/[0.15]",
          "bg-gradient-to-b from-[#DA4E24]/[0.04] to-transparent",
        )}
      >
        <div className="h-[2px] bg-gradient-to-r from-transparent via-[#DA4E24]/60 to-transparent" />
        <div className="p-6 space-y-5">
          {/* Metric */}
          <div className="flex items-end gap-3">
            <motion.span
              className="text-5xl font-heading font-bold text-white tabular-nums tracking-tight"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
            >
              {hook.metric}
            </motion.span>
            <span className="text-base font-heading font-medium text-white/70 pb-2">
              {hook.label}
            </span>
          </div>

          {/* Gauge */}
          <BenchmarkGauge value={hook.benchmark} benchmarkLabel={hook.benchmarkLabel} />

          {/* Insight */}
          <div className="flex items-start gap-3 pt-1">
            <div className="w-1 self-stretch rounded-full bg-[#DA4E24]/40 flex-shrink-0" />
            <p className="text-sm font-body text-white/70 leading-relaxed">
              {hook.insight}
            </p>
          </div>
        </div>
      </div>

      {/* ── QUICK WINS ───────────────────────────────── */}
      {quickWins.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-[#DA4E24]" />
            <h3 className="text-sm font-heading font-bold uppercase tracking-wider text-white/80">
              Quick Wins We Identified
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {quickWins.map((win, i) => (
              <QuickWinCard key={win.title} win={win} index={i} />
            ))}
          </div>
        </div>
      )}

      {/* ── IMPACT PROJECTION ────────────────────────── */}
      {impact && <ImpactProjection data={impact} />}

      {/* ── PROCESS FLOW ─────────────────────────────── */}
      {process.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <ArrowRight className="w-4 h-4 text-[#DA4E24]" />
            <h3 className="text-sm font-heading font-bold uppercase tracking-wider text-white/80">
              How We&apos;d Do It
            </h3>
          </div>

          <div className={cn("rounded-xl border p-6", surface.normal.border, surface.normal.bg)}>
            <ProcessFlow steps={process} />
          </div>
        </div>
      )}

      {/* ── SOCIAL PROOF ─────────────────────────────── */}
      {proof && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8, duration: 0.5 }}
          className={cn("rounded-xl border p-6", surface.normal.border, surface.normal.bg)}
        >
          <div className="flex items-center gap-6">
            <motion.span
              className="text-4xl font-heading font-bold text-white tabular-nums flex-shrink-0"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 1, type: "spring" }}
            >
              {proof.metric}
            </motion.span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-heading font-semibold text-white/80 leading-snug">
                {proof.context}
              </p>
              {proof.detail && (
                <p className="text-[13px] font-body text-white/50 mt-1.5">
                  {proof.detail}
                </p>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* ── CTA ──────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1, duration: 0.5 }}
        className={cn("rounded-xl border overflow-hidden", surface.normal.border)}
      >
        <div className="h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        <div className="p-6 flex items-center justify-between gap-4 flex-wrap">
          <div className="space-y-1.5 flex-1 min-w-0">
            <h3 className="text-base font-heading font-semibold text-white">
              {cta.label}
            </h3>
            {cta.note && (
              <p className="text-sm font-body text-white/55">
                {cta.note}
              </p>
            )}
          </div>

          {cta.url ? (
            <a
              href={cta.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-heading font-semibold flex-shrink-0",
                "bg-[#DA4E24] text-white",
                "hover:bg-[#E8622C] transition-colors",
                "shadow-[0_0_20px_rgba(218,78,36,0.15)]",
              )}
            >
              Schedule Call
              <ExternalLink className="w-4 h-4" />
            </a>
          ) : (
            <div
              className={cn(
                "flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-heading font-semibold flex-shrink-0",
                "bg-[#DA4E24] text-white",
              )}
            >
              Schedule Call
              <Calendar className="w-4 h-4" />
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
