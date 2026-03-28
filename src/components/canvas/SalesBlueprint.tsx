"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Layers,
  MessageSquare,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Zap,
  Globe,
  Calendar,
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

          <BenchmarkGauge
            value={data.benchmark}
            benchmarkLabel={data.benchmarkLabel}
          />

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
        "rounded-xl border p-5 flex flex-col",
        surface.normal.border,
        surface.normal.bg,
        "hover:border-white/[0.12] transition-colors",
      )}
    >
      {/* Top: icon + confidence */}
      <div className="flex items-start justify-between mb-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/[0.06] border border-white/[0.10]">
          <Icon className="w-4 h-4 text-white/70" />
        </div>
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2 py-0.5 border",
            conf.bg,
            conf.border,
          )}
        >
          <div className={cn("w-1.5 h-1.5 rounded-full", conf.dot)} />
          <span
            className={cn(
              "text-[9px] font-heading font-bold uppercase tracking-wider",
              conf.text,
            )}
          >
            {conf.label}
          </span>
        </div>
      </div>

      {/* Title */}
      <h4 className="text-sm font-heading font-semibold text-white mb-1.5">
        {opp.title}
      </h4>

      {/* Insight — short */}
      <p className="text-xs font-body text-white/60 leading-relaxed flex-1 mb-3">
        {opp.insight}
      </p>

      {/* Projected impact — prominent */}
      <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
        <span className="text-[10px] font-heading font-semibold uppercase tracking-wider text-white/40">
          Projected Impact
        </span>
        <motion.span
          className="text-xl font-heading font-bold text-[#DA4E24] tabular-nums"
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
// 4. Landscape Position — Horizontal Bar Comparison
// ---------------------------------------------------------------------------

function LandscapeChart({ data }: { data: LandscapeData }) {
  const {
    positions,
    currentValue,
    unit = "",
    currentLabel = "You today",
  } = data;
  if (!positions || positions.length === 0) return null;

  const allRows = [
    { value: currentValue, label: currentLabel, title: "", isCurrent: true },
    ...positions.map((p) => ({ ...p, isCurrent: false })),
  ];
  const maxVal = Math.max(...allRows.map((r) => r.value));

  return (
    <div className="space-y-4">
      <SectionHeader icon={BarChart3} label={data.title || "Landscape Position"} />
      {data.subtitle && (
        <p className="text-xs font-body text-white/50 leading-relaxed">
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
        <div className="p-5 space-y-3">
          {allRows.map((row, i) => {
            const pct = Math.max(6, (row.value / maxVal) * 100);
            const barColor = row.isCurrent
              ? "rgba(255,255,255,0.08)"
              : `rgba(218, 78, 36, ${0.15 + (i / (allRows.length - 1)) * 0.55})`;
            const borderColor = row.isCurrent
              ? "rgba(255,255,255,0.10)"
              : `rgba(218, 78, 36, ${0.20 + (i / (allRows.length - 1)) * 0.40})`;

            return (
              <div key={row.label} className="space-y-1.5">
                {/* Label row */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "text-xs font-heading font-semibold",
                        row.isCurrent ? "text-white/70" : "text-[#DA4E24]",
                      )}
                    >
                      {row.label}
                    </span>
                    {row.title && (
                      <span className="text-[10px] font-body text-white/40">
                        {row.title}
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-sm font-heading font-bold tabular-nums",
                      row.isCurrent ? "text-white/80" : "text-[#DA4E24]",
                    )}
                  >
                    {formatVal(row.value, unit)}
                  </span>
                </div>

                {/* Bar */}
                <div className="w-full h-7 rounded-lg bg-white/[0.02] overflow-hidden">
                  <motion.div
                    className="h-full rounded-lg"
                    style={{
                      backgroundColor: barColor,
                      borderRight: `2px solid ${borderColor}`,
                    }}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{
                      duration: 0.7,
                      ease: "easeOut",
                      delay: 0.2 + i * 0.1,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Session Agenda (replaces Live Walkthrough)
// ---------------------------------------------------------------------------

function SessionAgenda({ data }: { data: DemoData }) {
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

  // screenshare mode → visual agenda cards
  const items = data.items || [];
  if (items.length === 0) return null;

  return (
    <div className="space-y-4">
      <SectionHeader icon={Layers} label="What We'll Cover" />
      <div className={cn(
        "grid gap-2",
        items.length <= 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4",
      )}>
        {items.map((item, i) => (
          <motion.div
            key={item}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.08, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-4 flex flex-col",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <span className="text-2xl font-heading font-bold text-[#DA4E24]/30 mb-2">
              {String(i + 1).padStart(2, "0")}
            </span>
            <p className="text-xs font-heading font-medium text-white/80 leading-snug">
              {item}
            </p>
          </motion.div>
        ))}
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
          "rounded-xl border p-5 overflow-x-auto",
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
                <div className="flex flex-col items-center text-center flex-1 min-w-0 px-2">
                  {/* Circle node */}
                  <div className="w-9 h-9 rounded-full border-2 border-[#DA4E24]/40 flex items-center justify-center bg-[#DA4E24]/[0.06] flex-shrink-0">
                    <span className="text-xs font-heading font-bold text-[#DA4E24]">
                      {step.step}
                    </span>
                  </div>

                  <h4 className="text-xs font-heading font-semibold text-white mt-2.5 leading-snug">
                    {step.title}
                  </h4>

                  <p className="text-[10px] font-body text-white/50 leading-relaxed mt-1 max-w-[130px]">
                    {step.description}
                  </p>

                  {step.duration && (
                    <div className="flex items-center gap-1 mt-1.5">
                      <Clock className="w-2.5 h-2.5 text-white/35" />
                      <span className="text-[9px] font-heading font-medium text-white/45">
                        {step.duration}
                      </span>
                    </div>
                  )}
                </div>

                {!isLast && (
                  <div className="flex items-center flex-shrink-0 pt-[16px]">
                    <div className="w-6 h-px bg-gradient-to-r from-[#DA4E24]/30 to-[#DA4E24]/10" />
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
          "rounded-xl border p-5",
          surface.normal.border,
          surface.normal.bg,
        )}
      >
        <div className="flex items-start gap-5">
          <motion.span
            className="text-3xl font-heading font-bold text-white tabular-nums flex-shrink-0"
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
            <p className="text-xs font-body text-white/55 leading-relaxed">
              {data.story}
            </p>
            {data.similarity && (
              <div className="flex items-center gap-2 mt-2.5">
                <div className="w-1.5 h-1.5 rounded-full bg-[#DA4E24]/60" />
                <span className="text-[10px] font-heading font-medium text-[#DA4E24]/70 italic">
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
        <div className="p-5 space-y-4">
          <h3 className="text-base font-heading font-semibold text-white">
            {data.headline}
          </h3>

          <ul className="space-y-2.5">
            {data.deliverables.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#DA4E24] flex-shrink-0 mt-0.5" />
                <span className="text-xs font-body text-white/70 leading-relaxed">
                  {item}
                </span>
              </li>
            ))}
          </ul>

          {data.timeline && (
            <div className="flex items-center gap-2 pt-1">
              <Clock className="w-3.5 h-3.5 text-white/45" />
              <span className="text-xs font-heading font-medium text-white/65">
                {data.timeline}
              </span>
            </div>
          )}

          {data.note && (
            <div
              className={cn(
                "rounded-lg border-l-2 p-3",
                brand.border,
                brand.bg,
              )}
            >
              <p className="text-xs font-body text-white/55 leading-relaxed">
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

      {/* 5. Session Agenda / Demo */}
      {demo && <SessionAgenda data={demo} />}

      {/* 6. Approach Overview */}
      {approach && <ApproachTimeline steps={approach} />}

      {/* 7. Evidence */}
      {evidence && <EvidenceCard data={evidence} />}

      {/* 8. What Happens Next */}
      <NextStepsSection data={nextSteps} />
    </div>
  );
}
