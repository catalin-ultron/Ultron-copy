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
  impact?: number; // 0-100 impact bar fill
}

interface ImpactPoint {
  label: string;
  current: number;
  projected: number;
}

interface ImpactData {
  title?: string;
  subtitle?: string;
  points: ImpactPoint[];
  unit?: string;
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
    <div className="w-full space-y-2.5">
      <div className="relative w-full h-3.5 rounded-full bg-white/[0.04] overflow-hidden">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}33, ${color})` }}
          initial={{ width: 0 }}
          animate={{ width: `${clamped}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.4 }}
        />
        <motion.div
          className="absolute top-0 bottom-0 w-0.5 bg-white/60"
          initial={{ left: "0%" }}
          animate={{ left: `${clamped}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.4 }}
        />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-body text-white/50">0</span>
        <span className="text-[12px] font-heading font-medium text-white/60">{benchmarkLabel}</span>
        <span className="text-[11px] font-body text-white/50">100</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Impact Projection Chart (SVG area chart — the WOW section)
// ---------------------------------------------------------------------------

function ImpactProjection({ data }: { data: ImpactData }) {
  const { points, unit = "" } = data;
  if (!points || points.length === 0) return null;

  // Chart dimensions
  const width = 520;
  const height = 200;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 20;
  const padBottom = 32;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  // Compute max value for scale
  const allVals = points.flatMap((p) => [p.current, p.projected]);
  const maxVal = Math.max(...allVals) * 1.15;

  // Point positions
  const xStep = chartW / Math.max(points.length - 1, 1);
  const yScale = (v: number) => padTop + chartH - (v / maxVal) * chartH;
  const xPos = (i: number) => padLeft + i * xStep;

  // Build SVG paths
  const currentPath = points.map((p, i) => `${i === 0 ? "M" : "L"}${xPos(i)},${yScale(p.current)}`).join(" ");
  const projectedPath = points.map((p, i) => `${i === 0 ? "M" : "L"}${xPos(i)},${yScale(p.projected)}`).join(" ");

  // Fill area between the two lines (the "gap" = opportunity)
  const gapArea =
    projectedPath +
    " " +
    points
      .map((p, i) => `L${xPos(points.length - 1 - i)},${yScale(points[points.length - 1 - i].current)}`)
      .join(" ") +
    " Z";

  // Projected area fill (from projected line down to bottom)
  const projectedArea =
    projectedPath +
    ` L${xPos(points.length - 1)},${yScale(0)} L${xPos(0)},${yScale(0)} Z`;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <TrendingUp className="w-4 h-4 text-[#DA4E24]" />
        <h3 className="text-[12px] font-heading font-bold uppercase tracking-wider text-white/70">
          {data.title || "Impact Projection"}
        </h3>
      </div>
      {data.subtitle && (
        <p className="text-[13px] font-body text-white/60 leading-relaxed -mt-1">
          {data.subtitle}
        </p>
      )}

      <div className={cn("rounded-xl border p-5 overflow-hidden", surface.normal.border, surface.normal.bg)}>
        {/* Legend */}
        <div className="flex items-center gap-5 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-[3px] rounded-full bg-white/30" />
            <span className="text-[11px] font-heading font-medium text-white/50">Current path</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-[3px] rounded-full bg-[#DA4E24]" />
            <span className="text-[11px] font-heading font-medium text-white/50">With optimization</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm bg-[#DA4E24]/10 border border-[#DA4E24]/20" />
            <span className="text-[11px] font-heading font-medium text-white/50">Opportunity gap</span>
          </div>
        </div>

        {/* SVG Chart */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full"
            style={{ minWidth: 320 }}
            preserveAspectRatio="xMidYMid meet"
          >
            {/* Horizontal grid lines */}
            {[0.25, 0.5, 0.75, 1].map((frac) => (
              <line
                key={frac}
                x1={padLeft}
                x2={width - padRight}
                y1={padTop + chartH * (1 - frac)}
                y2={padTop + chartH * (1 - frac)}
                stroke="rgba(255,255,255,0.05)"
                strokeWidth={1}
              />
            ))}

            {/* Gap fill area */}
            <motion.path
              d={gapArea}
              fill="rgba(218, 78, 36, 0.10)"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.6 }}
            />

            {/* Current line */}
            <motion.path
              d={currentPath}
              fill="none"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth={2}
              strokeDasharray="6 4"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
            />

            {/* Projected line */}
            <motion.path
              d={projectedPath}
              fill="none"
              stroke="#DA4E24"
              strokeWidth={2.5}
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2, ease: "easeOut", delay: 0.5 }}
            />

            {/* Data points on projected line */}
            {points.map((p, i) => (
              <motion.circle
                key={`dot-${p.label}`}
                cx={xPos(i)}
                cy={yScale(p.projected)}
                r={4}
                fill="#DA4E24"
                stroke="#0A0A0A"
                strokeWidth={2}
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.8 + i * 0.1 }}
              />
            ))}

            {/* X-axis labels */}
            {points.map((p, i) => (
              <text
                key={`xlabel-${p.label}`}
                x={xPos(i)}
                y={height - 6}
                textAnchor="middle"
                className="fill-white/50"
                style={{ fontSize: 11, fontFamily: "var(--font-heading, Outfit, sans-serif)" }}
              >
                {p.label}
              </text>
            ))}

            {/* End values */}
            {points.length > 0 && (
              <>
                {/* Projected end value */}
                <text
                  x={xPos(points.length - 1) + 8}
                  y={yScale(points[points.length - 1].projected) + 4}
                  className="fill-[#DA4E24]"
                  style={{ fontSize: 13, fontWeight: 700, fontFamily: "var(--font-heading, Outfit, sans-serif)" }}
                >
                  {unit}{points[points.length - 1].projected.toLocaleString()}
                </text>
                {/* Current end value */}
                <text
                  x={xPos(points.length - 1) + 8}
                  y={yScale(points[points.length - 1].current) + 4}
                  className="fill-white/40"
                  style={{ fontSize: 11, fontFamily: "var(--font-heading, Outfit, sans-serif)" }}
                >
                  {unit}{points[points.length - 1].current.toLocaleString()}
                </text>
              </>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quick Win Card (visual redesign — big metric, impact bar)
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
        "rounded-xl border p-5 space-y-4",
        surface.normal.border,
        surface.normal.bg,
        "hover:border-white/[0.12] transition-colors",
      )}
    >
      {/* Top row: icon + big metric */}
      <div className="flex items-start justify-between">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)]"
        >
          <Icon className="w-4.5 h-4.5 text-[rgba(255,255,255,0.70)]" />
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
      <h4 className="text-[14px] font-heading font-semibold text-white leading-snug">
        {win.title}
      </h4>

      {/* Description */}
      <p className="text-[13px] font-body text-white/60 leading-relaxed">
        {win.description}
      </p>

      {/* Impact bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-white/40">
            Impact
          </span>
          <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-white/40">
            {impactFill}%
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-white/[0.04] overflow-hidden">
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
// Process Flow (vertical connected nodes)
// ---------------------------------------------------------------------------

function ProcessFlow({ steps }: { steps: ProcessStep[] }) {
  const statusConfig = (s?: string) => {
    if (s === "ready")
      return {
        ring: "border-emerald-400/40",
        icon: CheckCircle2,
        iconColor: "text-emerald-400",
        label: "Ready",
        labelColor: "text-emerald-400/70",
      };
    if (s === "in-progress")
      return {
        ring: "border-[#DA4E24]/40",
        icon: Clock,
        iconColor: "text-[#DA4E24]",
        label: "In Progress",
        labelColor: "text-[#DA4E24]/70",
      };
    return {
      ring: "border-white/15",
      icon: Circle,
      iconColor: "text-white/40",
      label: "Planned",
      labelColor: "text-white/40",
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
                <div className="w-px flex-1 min-h-[28px] bg-gradient-to-b from-white/10 to-white/[0.03]" />
              )}
            </div>

            {/* Right: Content */}
            <div className={cn("flex-1 pb-7", isLast && "pb-0")}>
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="text-[11px] font-heading font-bold text-white/40 uppercase tracking-wider">
                  Step {step.step}
                </span>
                <span className={cn("text-[10px] font-heading font-semibold uppercase tracking-wider", config.labelColor)}>
                  {config.label}
                </span>
              </div>
              <h4 className="text-[14px] font-heading font-semibold text-white mb-1.5">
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
            <span className="text-[13px] font-heading font-medium text-white/60">
              Prepared for{" "}
              <span className="text-white font-semibold">{preparedFor}</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            {preparedBy && (
              <span className="text-[12px] font-body text-white/45">
                by {preparedBy}
              </span>
            )}
            {date && (
              <span className="text-[11px] font-body text-white/35">{date}</span>
            )}
          </div>
        </div>

        {/* Headline */}
        <div className="space-y-3">
          <h1 className="text-2xl font-heading font-bold text-white leading-snug">
            {headline}
          </h1>
          {subheadline && (
            <p className="text-[14px] font-body text-white/60 leading-relaxed">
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
            <span className="text-[14px] font-heading font-medium text-white/60 pb-2">
              {hook.label}
            </span>
          </div>

          {/* Gauge */}
          <BenchmarkGauge value={hook.benchmark} benchmarkLabel={hook.benchmarkLabel} />

          {/* Insight */}
          <div className="flex items-start gap-3 pt-1">
            <div className="w-1 h-full min-h-[20px] rounded-full bg-[#DA4E24]/40 flex-shrink-0 mt-1" />
            <p className="text-[14px] font-body text-white/70 leading-relaxed">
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
            <h3 className="text-[12px] font-heading font-bold uppercase tracking-wider text-white/70">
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

      {/* ── IMPACT PROJECTION (WOW section) ──────────── */}
      {impact && <ImpactProjection data={impact} />}

      {/* ── PROCESS FLOW ─────────────────────────────── */}
      {process.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <ArrowRight className="w-4 h-4 text-[#DA4E24]" />
            <h3 className="text-[12px] font-heading font-bold uppercase tracking-wider text-white/70">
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
          className={cn(
            "rounded-xl border p-6",
            surface.normal.border,
            surface.normal.bg,
          )}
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
              <p className="text-[14px] font-heading font-medium text-white/70 leading-snug">
                {proof.context}
              </p>
              {proof.detail && (
                <p className="text-[12px] font-body text-white/45 mt-1.5">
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
        className={cn(
          "rounded-xl border overflow-hidden",
          surface.normal.border,
        )}
      >
        <div className="h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        <div className="p-6 flex items-center justify-between gap-4 flex-wrap">
          <div className="space-y-1.5">
            <h3 className="text-[15px] font-heading font-semibold text-white">
              {cta.label}
            </h3>
            {cta.note && (
              <p className="text-[13px] font-body text-white/50">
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
                "flex items-center gap-2 px-6 py-3 rounded-xl text-[13px] font-heading font-semibold",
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
                "flex items-center gap-2 px-6 py-3 rounded-xl text-[13px] font-heading font-semibold",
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
