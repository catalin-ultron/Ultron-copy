"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  CheckCircle2,
  PlayCircle,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Zap,
  Globe,
  Layers,
  MessageSquare,
  Calendar,
  ArrowRight,
  FileText,
  Clock,
  Eye,
  Award,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { brand, surface, status, text, tpl } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SituationData {
  metric: string;
  label: string;
  benchmark: number;
  benchmarkLabel: string;
  summary: string;
}

interface OpportunityData {
  title: string;
  insight: string;
  projectedImpact: string;
  confidence: "high" | "medium" | "low";
  dataPoints?: string[];
  icon?: string;
}

interface LandscapePosition {
  label: string;
  title: string;
  value: number;
}

interface LandscapeData {
  title?: string;
  subtitle?: string;
  currentValue: number;
  currentLabel?: string;
  positions: LandscapePosition[];
  unit?: string;
  milestoneValue?: number;
  milestoneLabel?: string;
}

interface DemoData {
  mode: "embedded" | "screenshare" | "none";
  embedUrl?: string;
  title?: string;
  items?: string[];
}

interface ApproachStep {
  step: number;
  title: string;
  description: string;
  duration?: string;
}

interface EvidenceData {
  company: string;
  metric: string;
  story: string;
  similarity?: string;
}

interface NextStepsData {
  headline: string;
  deliverables: string[];
  timeline?: string;
  note?: string;
}

export interface SalesBlueprintProps {
  prospectName: string;
  preparedBy?: string;
  date?: string;
  situation: SituationData;
  opportunities: OpportunityData[];
  landscape?: LandscapeData;
  demo?: DemoData;
  approach?: ApproachStep[];
  evidence?: EvidenceData;
  nextSteps: NextStepsData;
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
// Confidence config
// ---------------------------------------------------------------------------

const confidenceConfig = {
  high: { label: "High", ...status.good },
  medium: { label: "Medium", ...status.warning },
  low: { label: "Low", ...status.critical },
} as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatVal(value: number, unit?: string): string {
  if (unit === "$" && value >= 1000)
    return `$${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  if (unit === "$") return `$${value}`;
  if (value >= 1000)
    return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return String(value);
}

// ---------------------------------------------------------------------------
// Section Header
// ---------------------------------------------------------------------------

function SectionHeader({
  icon: Icon,
  label,
}: {
  icon: React.ElementType;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon className="w-4 h-4 text-[#DA4E24]" />
      <h3 className={text.sectionLabel}>{label}</h3>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Context Bar
// ---------------------------------------------------------------------------

function ContextBar({
  prospectName,
  preparedBy,
  date,
}: {
  prospectName: string;
  preparedBy?: string;
  date?: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-heading font-bold text-white leading-snug">
            Growth Blueprint for {prospectName}
          </h1>
          <p className="text-sm font-body text-white/60">
            A personalized strategy built from what we already know
          </p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0 pt-1">
          {preparedBy && (
            <span className="text-xs font-heading text-white/50">
              Prepared by {preparedBy}
            </span>
          )}
          {date && (
            <span className="text-xs font-heading text-white/50">{date}</span>
          )}
        </div>
      </div>
      <div className="h-px bg-gradient-to-r from-[#DA4E24]/50 via-[#DA4E24]/10 to-transparent" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Situation Snapshot (with BenchmarkGauge)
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
          style={{
            background: `linear-gradient(90deg, ${color}44, ${color})`,
          }}
          initial={{ width: 0 }}
          animate={{ width: `${clamped}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.4 }}
        />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs font-heading text-white/60">0</span>
        <span className="text-xs font-heading font-medium text-white/70">
          {benchmarkLabel}
        </span>
        <span className="text-xs font-heading text-white/60">100</span>
      </div>
    </div>
  );
}

function SituationSnapshot({ data }: { data: SituationData }) {
  return (
    <div className="space-y-4">
      <SectionHeader icon={Eye} label="What We Already Identified" />

      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          "border-[#DA4E24]/[0.15]",
          "bg-gradient-to-b from-[#DA4E24]/[0.04] to-transparent",
        )}
      >
        <div className="h-[2px] bg-gradient-to-r from-transparent via-[#DA4E24]/60 to-transparent" />
        <div className="p-6 space-y-5">
          {/* Metric display */}
          <div className="flex items-end gap-3">
            <motion.span
              className="text-5xl font-heading font-bold text-white tabular-nums tracking-tight"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
            >
              {data.metric}
            </motion.span>
            <span className="text-base font-heading font-medium text-white/70 pb-2">
              {data.label}
            </span>
          </div>

          {/* Gauge */}
          <BenchmarkGauge
            value={data.benchmark}
            benchmarkLabel={data.benchmarkLabel}
          />

          {/* Summary */}
          <div className="flex items-start gap-3 pt-1">
            <div className="w-1 self-stretch rounded-full bg-[#DA4E24]/40 flex-shrink-0" />
            <p className="text-sm font-body text-white/70 leading-relaxed">
              {data.summary}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Opportunity Breakdown
// ---------------------------------------------------------------------------

function OpportunityCard({
  opp,
  index,
}: {
  opp: OpportunityData;
  index: number;
}) {
  const Icon = resolveIcon(opp.icon);
  const conf = confidenceConfig[opp.confidence];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 + index * 0.12, duration: 0.45 }}
      className={cn(
        "rounded-xl border p-6 flex flex-col",
        surface.normal.border,
        surface.normal.bg,
        "hover:border-white/[0.12] transition-colors",
      )}
    >
      {/* Top: icon + confidence */}
      <div className="flex items-start justify-between mb-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/[0.06] border border-white/[0.10]">
          <Icon className="w-[18px] h-[18px] text-white/70" />
        </div>
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2.5 py-1 border",
            conf.bg,
            conf.border,
          )}
        >
          <div className={cn("w-1.5 h-1.5 rounded-full", conf.dot)} />
          <span
            className={cn(
              "text-[10px] font-heading font-bold uppercase tracking-wider",
              conf.text,
            )}
          >
            {conf.label}
          </span>
        </div>
      </div>

      {/* Title */}
      <h4 className="text-sm font-heading font-semibold text-white mb-2">
        {opp.title}
      </h4>

      {/* Insight */}
      <p className="text-[13px] font-body text-white/65 leading-relaxed flex-1 mb-4">
        {opp.insight}
      </p>

      {/* Data points */}
      {opp.dataPoints && opp.dataPoints.length > 0 && (
        <ul className="space-y-1.5 mb-4">
          {opp.dataPoints.map((dp) => (
            <li key={dp} className="flex items-start gap-2">
              <div className="w-1 h-1 rounded-full bg-white/30 mt-[7px] flex-shrink-0" />
              <span className="text-[11px] font-body text-white/55 leading-snug">
                {dp}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Projected impact */}
      <div className="pt-3 border-t border-white/[0.06]">
        <span className="text-[11px] font-heading font-semibold uppercase tracking-wider text-white/50 block mb-1">
          Projected Impact
        </span>
        <motion.span
          className="text-2xl font-heading font-bold text-[#DA4E24] tabular-nums"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{
            delay: 0.6 + index * 0.12,
            duration: 0.35,
            type: "spring",
          }}
        >
          {opp.projectedImpact}
        </motion.span>
      </div>
    </motion.div>
  );
}

function OpportunityBreakdown({ opps }: { opps: OpportunityData[] }) {
  if (!opps || opps.length === 0) return null;

  return (
    <div className="space-y-4">
      <SectionHeader icon={Target} label="Opportunity Breakdown" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {opps.map((opp, i) => (
          <OpportunityCard key={opp.title} opp={opp} index={i} />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Landscape Position (Ladder Chart — from LeadMagnet)
// ---------------------------------------------------------------------------

function LandscapeChart({ data }: { data: LandscapeData }) {
  const {
    positions,
    currentValue,
    unit = "",
    milestoneValue,
    milestoneLabel,
    currentLabel = "You today",
  } = data;
  if (!positions || positions.length === 0) return null;

  const allCols = [
    { value: currentValue, label: currentLabel, title: "" },
    ...positions,
  ];
  const n = allCols.length;
  const maxVal = Math.max(...allCols.map((c) => c.value)) * 1.15;

  const chartH = 220;
  const hPct = (v: number) => Math.max(4, (v / maxVal) * 100);

  return (
    <div className="space-y-4">
      <SectionHeader icon={BarChart3} label={data.title || "Landscape Position"} />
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

              {/* Columns — NO text inside */}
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
// 5. Demo Slot
// ---------------------------------------------------------------------------

function DemoSlot({ data }: { data: DemoData }) {
  if (!data || data.mode === "none") return null;

  if (data.mode === "embedded") {
    return (
      <div className="space-y-4">
        <SectionHeader icon={Globe} label={data.title || "Interactive Demo"} />
        <div
          className={cn(
            "rounded-xl border-2 border-[#DA4E24]/20 overflow-hidden",
            surface.normal.bg,
          )}
        >
          <div className="h-[1px] bg-gradient-to-r from-transparent via-[#DA4E24]/40 to-transparent" />
          {data.embedUrl ? (
            <iframe
              src={data.embedUrl}
              className="w-full aspect-video border-0"
              title={data.title || "Demo"}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope"
            />
          ) : (
            <div className="w-full aspect-video flex items-center justify-center">
              <span className="text-sm font-body text-white/50">
                Demo content will appear here
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // screenshare mode
  return (
    <div className="space-y-4">
      <SectionHeader icon={PlayCircle} label="Live Walkthrough" />
      <div
        className={cn(
          "rounded-xl border p-6",
          surface.normal.border,
          surface.normal.bg,
        )}
      >
        <div className="flex items-start gap-5">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-[#DA4E24]/[0.08] border border-[#DA4E24]/[0.12] flex-shrink-0">
            <PlayCircle className="w-6 h-6 text-[#DA4E24]" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-base font-heading font-semibold text-white mb-1">
              {data.title || "Live Walkthrough"}
            </h4>
            {data.items && data.items.length > 0 && (
              <ul className="space-y-2 mt-3">
                {data.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#DA4E24]/60 mt-[6px] flex-shrink-0" />
                    <span className="text-[13px] font-body text-white/65 leading-relaxed">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Approach Overview (Horizontal Timeline)
// ---------------------------------------------------------------------------

function ApproachTimeline({ steps }: { steps: ApproachStep[] }) {
  if (!steps || steps.length === 0) return null;

  return (
    <div className="space-y-4">
      <SectionHeader icon={ArrowRight} label="Our Approach" />
      <div
        className={cn(
          "rounded-xl border p-6 overflow-x-auto",
          surface.normal.border,
          surface.normal.bg,
        )}
      >
        <div className="flex items-start min-w-0">
          {steps.map((step, i) => {
            const isLast = i === steps.length - 1;

            return (
              <motion.div
                key={step.step}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.1, duration: 0.4 }}
                className="flex items-start flex-1 min-w-0"
              >
                {/* Node + content */}
                <div className="flex flex-col items-center text-center flex-1 min-w-0 px-2">
                  {/* Circle node */}
                  <div className="w-10 h-10 rounded-full border-2 border-[#DA4E24]/40 flex items-center justify-center bg-[#DA4E24]/[0.06] flex-shrink-0">
                    <span className="text-sm font-heading font-bold text-[#DA4E24]">
                      {step.step}
                    </span>
                  </div>

                  {/* Title */}
                  <h4 className="text-xs font-heading font-semibold text-white mt-3 leading-snug">
                    {step.title}
                  </h4>

                  {/* Description */}
                  <p className="text-[11px] font-body text-white/55 leading-relaxed mt-1.5 max-w-[140px]">
                    {step.description}
                  </p>

                  {/* Duration */}
                  {step.duration && (
                    <div className="flex items-center gap-1 mt-2">
                      <Clock className="w-3 h-3 text-white/40" />
                      <span className="text-[10px] font-heading font-medium text-white/50">
                        {step.duration}
                      </span>
                    </div>
                  )}
                </div>

                {/* Connector line */}
                {!isLast && (
                  <div className="flex items-center flex-shrink-0 pt-[18px]">
                    <div className="w-8 h-px bg-gradient-to-r from-[#DA4E24]/30 to-[#DA4E24]/10" />
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Evidence
// ---------------------------------------------------------------------------

function EvidenceCard({ data }: { data: EvidenceData }) {
  return (
    <div className="space-y-4">
      <SectionHeader icon={Award} label="Proof Point" />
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
        <div className="flex items-start gap-6">
          <motion.span
            className="text-4xl font-heading font-bold text-white tabular-nums flex-shrink-0"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1, type: "spring" }}
          >
            {data.metric}
          </motion.span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-heading font-semibold text-white/90 mb-1">
              {data.company}
            </p>
            <p className="text-[13px] font-body text-white/60 leading-relaxed">
              {data.story}
            </p>
            {data.similarity && (
              <div className="flex items-center gap-2 mt-3">
                <div className="w-1.5 h-1.5 rounded-full bg-[#DA4E24]/60" />
                <span className="text-[11px] font-heading font-medium text-[#DA4E24]/70 italic">
                  {data.similarity}
                </span>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8. What Happens Next
// ---------------------------------------------------------------------------

function NextStepsSection({ data }: { data: NextStepsData }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1, duration: 0.5 }}
      className="space-y-4"
    >
      <SectionHeader icon={FileText} label="What Happens Next" />

      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          surface.normal.border,
        )}
      >
        <div className="h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        <div className="p-6 space-y-5">
          {/* Headline */}
          <h3 className="text-base font-heading font-semibold text-white">
            {data.headline}
          </h3>

          {/* Deliverables checklist */}
          <ul className="space-y-3">
            {data.deliverables.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <CheckCircle2 className="w-[18px] h-[18px] text-[#DA4E24] flex-shrink-0 mt-0.5" />
                <span className="text-[13px] font-body text-white/75 leading-relaxed">
                  {item}
                </span>
              </li>
            ))}
          </ul>

          {/* Timeline */}
          {data.timeline && (
            <div className="flex items-center gap-2.5 pt-2">
              <Clock className="w-4 h-4 text-white/50" />
              <span className="text-sm font-heading font-medium text-white/70">
                {data.timeline}
              </span>
            </div>
          )}

          {/* Note */}
          {data.note && (
            <div
              className={cn(
                "rounded-lg border-l-2 p-4",
                brand.border,
                brand.bg,
              )}
            >
              <p className="text-[13px] font-body text-white/60 leading-relaxed">
                {data.note}
              </p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function SalesBlueprint({
  prospectName,
  preparedBy,
  date,
  situation,
  opportunities = [],
  landscape,
  demo,
  approach,
  evidence,
  nextSteps,
}: SalesBlueprintProps) {
  return (
    <div className="w-full space-y-8">
      {/* 1. Context Bar */}
      <ContextBar
        prospectName={prospectName}
        preparedBy={preparedBy}
        date={date}
      />

      {/* 2. Situation Snapshot */}
      <SituationSnapshot data={situation} />

      {/* 3. Opportunity Breakdown */}
      <OpportunityBreakdown opps={opportunities} />

      {/* 4. Landscape Position */}
      {landscape && <LandscapeChart data={landscape} />}

      {/* 5. Demo Slot */}
      {demo && <DemoSlot data={demo} />}

      {/* 6. Approach Overview */}
      {approach && <ApproachTimeline steps={approach} />}

      {/* 7. Evidence */}
      {evidence && <EvidenceCard data={evidence} />}

      {/* 8. What Happens Next */}
      <NextStepsSection data={nextSteps} />
    </div>
  );
}
