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
import { brand, surface, text, tpl } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface HookData {
  metric: string;
  label: string;
  benchmark: number; // 0-100 position on gauge
  benchmarkLabel: string;
  insight: string;
}

interface QuickWin {
  title: string;
  metric?: string;
  description: string;
  icon?: string;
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
// Horizontal Benchmark Gauge (SVG)
// ---------------------------------------------------------------------------

function BenchmarkGauge({
  value,
  benchmarkLabel,
}: {
  value: number;
  benchmarkLabel: string;
}) {
  const clampedValue = Math.max(0, Math.min(100, value));
  // Color based on performance
  const color =
    clampedValue >= 70 ? "#34d399" : clampedValue >= 40 ? "#fbbf24" : "#f87171";

  return (
    <div className="w-full space-y-2">
      {/* Gauge track */}
      <div className="relative w-full h-3 rounded-full bg-white/[0.04] overflow-hidden">
        {/* Gradient fill */}
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            background: `linear-gradient(90deg, ${color}33, ${color})`,
          }}
          initial={{ width: 0 }}
          animate={{ width: `${clampedValue}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.4 }}
        />
        {/* Marker line */}
        <motion.div
          className="absolute top-0 bottom-0 w-0.5 bg-white/60"
          initial={{ left: "0%" }}
          animate={{ left: `${clampedValue}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.4 }}
        />
      </div>
      {/* Labels */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-body text-white/40">0</span>
        <span className="text-[10px] font-body text-white/50">{benchmarkLabel}</span>
        <span className="text-[10px] font-body text-white/40">100</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Donut Chart (SVG) — for the proof section
// ---------------------------------------------------------------------------

function DonutStat({
  percentage,
  label,
  className,
}: {
  percentage: number;
  label: string;
  className?: string;
}) {
  const size = 64;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="relative flex-shrink-0">
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.04)"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#DA4E24"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1, ease: "easeOut", delay: 0.6 }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[11px] font-heading font-bold text-[#DA4E24] tabular-nums">
            {percentage}%
          </span>
        </div>
      </div>
      <span className="text-[11px] font-body text-white/50 leading-snug">
        {label}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Process Flow (vertical connected nodes with SVG lines)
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
      ring: "border-white/10",
      icon: Circle,
      iconColor: "text-white/30",
      label: "Planned",
      labelColor: "text-white/30",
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
            {/* Left: Node + connector line */}
            <div className="flex flex-col items-center flex-shrink-0 w-10">
              {/* Node */}
              <div
                className={cn(
                  "w-10 h-10 rounded-xl border-2 flex items-center justify-center bg-white/[0.02]",
                  config.ring,
                )}
              >
                <StepIcon className={cn("w-4 h-4", config.iconColor)} />
              </div>
              {/* Vertical connector */}
              {!isLast && (
                <div className="w-px flex-1 min-h-[24px] bg-gradient-to-b from-white/10 to-white/[0.03]" />
              )}
            </div>

            {/* Right: Content */}
            <div className={cn("flex-1 pb-6", isLast && "pb-0")}>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-heading font-bold text-white/30 uppercase tracking-wider">
                  Step {step.step}
                </span>
                <span className={cn("text-[9px] font-heading font-semibold uppercase tracking-wider", config.labelColor)}>
                  {config.label}
                </span>
              </div>
              <h4 className="text-[13px] font-heading font-semibold text-white/90 mb-1">
                {step.title}
              </h4>
              <p className="text-[11px] font-body text-white/45 leading-relaxed">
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
  process = [],
  proof,
  cta,
}: LeadMagnetProps) {
  return (
    <div className="w-full space-y-8">
      {/* ── HERO ─────────────────────────────────────── */}
      <div className="space-y-4">
        {/* Top bar: prepared for / by */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[#DA4E24]" />
            <span className="text-[11px] font-heading font-medium text-white/50">
              Prepared for{" "}
              <span className="text-white/90 font-semibold">{preparedFor}</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            {preparedBy && (
              <span className="text-[10px] font-body text-white/35">
                by {preparedBy}
              </span>
            )}
            {date && (
              <span className="text-[10px] font-body text-white/25">{date}</span>
            )}
          </div>
        </div>

        {/* Headline */}
        <div className="space-y-2">
          <h1 className="text-xl font-heading font-bold text-white leading-tight">
            {headline}
          </h1>
          {subheadline && (
            <p className="text-[13px] font-body text-white/50 leading-relaxed max-w-xl">
              {subheadline}
            </p>
          )}
        </div>

        {/* Accent line */}
        <div className="h-px bg-gradient-to-r from-[#DA4E24]/40 via-[#DA4E24]/10 to-transparent" />
      </div>

      {/* ── THE HOOK — One big finding ────────────────── */}
      <div className="space-y-4">
        <div
          className={cn(
            "rounded-xl border overflow-hidden",
            "border-[#DA4E24]/[0.15]",
            "bg-gradient-to-b from-[#DA4E24]/[0.04] to-transparent",
          )}
        >
          {/* Top gradient line */}
          <div className="h-[2px] bg-gradient-to-r from-transparent via-[#DA4E24]/60 to-transparent" />

          <div className="p-5 space-y-4">
            {/* Metric + Label */}
            <div className="flex items-end gap-3">
              <motion.span
                className="text-4xl font-heading font-bold text-white tabular-nums tracking-tight"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
              >
                {hook.metric}
              </motion.span>
              <span className="text-[12px] font-heading font-medium text-white/50 pb-1.5">
                {hook.label}
              </span>
            </div>

            {/* Benchmark gauge */}
            <BenchmarkGauge
              value={hook.benchmark}
              benchmarkLabel={hook.benchmarkLabel}
            />

            {/* Insight callout */}
            <div className="flex items-start gap-3 pt-1">
              <div className="w-1 h-full min-h-[20px] rounded-full bg-[#DA4E24]/40 flex-shrink-0 mt-0.5" />
              <p className="text-[12px] font-body text-white/70 leading-relaxed">
                {hook.insight}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── QUICK WINS — 3 cards grid ─────────────────── */}
      {quickWins.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-[#DA4E24]" />
            <h3 className="text-[11px] font-heading font-bold uppercase tracking-wider text-white/60">
              Quick Wins We Identified
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {quickWins.map((win, i) => {
              const Icon = resolveIcon(win.icon);
              return (
                <motion.div
                  key={win.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 + i * 0.1, duration: 0.4 }}
                  className={cn(
                    "rounded-xl border p-4 space-y-3",
                    surface.normal.border,
                    surface.normal.bg,
                    "hover:border-white/[0.12] transition-colors",
                  )}
                >
                  {/* Icon + metric */}
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        "w-9 h-9 rounded-xl flex items-center justify-center",
                        "bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)]",
                      )}
                    >
                      <Icon className="w-4 h-4 text-[rgba(255,255,255,0.7)]" />
                    </div>
                    {win.metric && (
                      <span className="text-lg font-heading font-bold text-[#DA4E24] tabular-nums">
                        {win.metric}
                      </span>
                    )}
                  </div>

                  {/* Title + Description */}
                  <div>
                    <h4 className="text-[12px] font-heading font-semibold text-white/90 mb-1">
                      {win.title}
                    </h4>
                    <p className="text-[11px] font-body text-white/45 leading-relaxed">
                      {win.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── PROCESS FLOW ──────────────────────────────── */}
      {process.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <ArrowRight className="w-3.5 h-3.5 text-[#DA4E24]" />
            <h3 className="text-[11px] font-heading font-bold uppercase tracking-wider text-white/60">
              How We&apos;d Do It
            </h3>
          </div>

          <div className={cn("rounded-xl border p-5", surface.normal.border, surface.normal.bg)}>
            <ProcessFlow steps={process} />
          </div>
        </div>
      )}

      {/* ── SOCIAL PROOF ──────────────────────────────── */}
      {proof && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8, duration: 0.5 }}
          className={cn(
            "rounded-xl border p-5",
            surface.subtle.border,
            surface.subtle.bg,
          )}
        >
          <div className="flex items-center gap-5">
            {/* Big metric */}
            <div className="flex-shrink-0">
              <span className="text-3xl font-heading font-bold text-white tabular-nums">
                {proof.metric}
              </span>
            </div>
            {/* Context */}
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-heading font-medium text-white/70 leading-snug">
                {proof.context}
              </p>
              {proof.detail && (
                <p className="text-[10px] font-body text-white/35 mt-1">
                  {proof.detail}
                </p>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* ── CTA ───────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1, duration: 0.5 }}
        className={cn(
          "rounded-xl border overflow-hidden",
          surface.normal.border,
        )}
      >
        {/* Top accent */}
        <div className="h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-[13px] font-heading font-semibold text-white">
              {cta.label}
            </h3>
            {cta.note && (
              <p className="text-[11px] font-body text-white/40">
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
                "flex items-center gap-2 px-5 py-2.5 rounded-xl text-[12px] font-heading font-semibold",
                "bg-[#DA4E24] text-white",
                "hover:bg-[#E8622C] transition-colors",
                "shadow-[0_0_20px_rgba(218,78,36,0.15)]",
              )}
            >
              Schedule Call
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <div
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-xl text-[12px] font-heading font-semibold",
                "bg-[#DA4E24] text-white",
              )}
            >
              Schedule Call
              <Calendar className="w-3.5 h-3.5" />
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
