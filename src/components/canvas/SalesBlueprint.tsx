"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Globe,
  Layers,
  MessageSquare,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Zap,
  Calendar,
  AlertTriangle,
  Quote,
  ArrowUpRight,
  Package,
  Shield,
  LineChart,
  DollarSign,
  Award,
  Rocket,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { brand, surface, status, text as textTokens, tpl } from "./shared/tokens";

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

interface OutcomeData {
  icon?: string;
  label: string;
  value: string;
  sub?: string;
}

interface TestimonialData {
  company: string;
  metric: string;
  quote: string;
  similarity?: string;
}

interface EvidenceData {
  company: string;
  metric: string;
  story: string;
  similarity?: string;
}

interface CostOfInactionData {
  headline: string;
  points: string[];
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
  // Slide 2: Market shift
  marketInsight?: string;
  // Slide 3: The problem
  situation: SituationData;
  // Slide 4-5: Status quo + opportunities
  opportunities: OpportunityData[];
  // Slide 4: Where you stand
  landscape?: LandscapeData;
  // Slide 6-7: What we'll cover + demo
  demo?: DemoData;
  approach?: ApproachStep[];
  // Slide 8: Expected outcomes
  outcomes?: OutcomeData[];
  // Slide 9: Social proof
  testimonials?: TestimonialData[];
  evidence?: EvidenceData; // backwards compat
  // Slide 11: Why now
  costOfInaction?: CostOfInactionData;
  // Slide 13: Next steps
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
  shield: Shield,
  "line-chart": LineChart,
  package: Package,
  "arrow-up-right": ArrowUpRight,
  "dollar-sign": DollarSign,
  award: Award,
  rocket: Rocket,
  search: Search,
  clock: Clock,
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

function SectionHeader({
  icon: Icon,
  label,
}: {
  icon: React.ElementType;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2.5 mb-5">
      <Icon className="w-4.5 h-4.5 text-[#DA4E24]" />
      <h3 className="text-xs font-semibold font-heading uppercase tracking-wider text-white/80">
        {label}
      </h3>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Context Bar (Cover Slide)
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
          <p className="text-sm font-body text-white/70">
            A personalized strategy built from what we already know
          </p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0 pt-1">
          {preparedBy && (
            <span className="text-sm font-heading font-medium text-white/70">
              {preparedBy}
            </span>
          )}
          {date && (
            <span className="text-sm font-heading text-white/60">{date}</span>
          )}
        </div>
      </div>
      <div className="h-px bg-gradient-to-r from-[#DA4E24]/50 via-[#DA4E24]/10 to-transparent" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Market Insight (The Shift)
// ---------------------------------------------------------------------------

function MarketInsight({ insight }: { insight: string }) {
  return (
    <div>
      <SectionHeader icon={TrendingUp} label="The Shift" />
      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          "border-[#DA4E24]/[0.15]",
          "bg-gradient-to-b from-[#DA4E24]/[0.04] to-transparent",
        )}
      >
        <div className="h-[2px] bg-gradient-to-r from-transparent via-[#DA4E24]/60 to-transparent" />
        <div className="p-6">
          <p className="text-base font-heading font-medium text-white leading-relaxed">
            {insight}
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Situation Snapshot (The Problem)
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
        <span className="text-xs font-heading font-medium text-white/80">
          {benchmarkLabel}
        </span>
        <span className="text-xs font-heading text-white/60">100</span>
      </div>
    </div>
  );
}

function SituationSnapshot({ data }: { data: SituationData }) {
  return (
    <div>
      <SectionHeader icon={Eye} label="Where You Are Today" />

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
            <span className="text-lg font-heading font-medium text-white/80 pb-1.5">
              {data.label}
            </span>
          </div>

          <BenchmarkGauge
            value={data.benchmark}
            benchmarkLabel={data.benchmarkLabel}
          />

          <div className="flex items-start gap-3 pt-1">
            <div className="w-1 self-stretch rounded-full bg-[#DA4E24]/40 flex-shrink-0" />
            <p className="text-sm font-body text-white/75 leading-relaxed">
              {data.summary}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Where You Stand — Horizontal Bars (Status Quo)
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
    <div>
      <SectionHeader icon={BarChart3} label={data.title || "Where You Stand"} />
      {data.subtitle && (
        <p className="text-sm font-body text-white/60 leading-relaxed -mt-3 mb-4">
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
        <div className="p-6 space-y-4">
          {allRows.map((row, i) => {
            const pct = Math.max(6, (row.value / maxVal) * 100);
            const barColor = row.isCurrent
              ? "rgba(255,255,255,0.06)"
              : `rgba(218, 78, 36, ${0.15 + (i / (allRows.length - 1)) * 0.55})`;
            const borderColor = row.isCurrent
              ? "rgba(255,255,255,0.10)"
              : `rgba(218, 78, 36, ${0.20 + (i / (allRows.length - 1)) * 0.40})`;

            return (
              <div key={row.label} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "text-sm font-heading font-semibold",
                        row.isCurrent ? "text-white/80" : "text-[#DA4E24]",
                      )}
                    >
                      {row.label}
                    </span>
                    {row.title && (
                      <span className="text-xs font-body text-white/50">
                        {row.title}
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-base font-heading font-bold tabular-nums",
                      row.isCurrent ? "text-white/90" : "text-[#DA4E24]",
                    )}
                  >
                    {formatVal(row.value, unit)}
                  </span>
                </div>

                <div className="w-full h-8 rounded-lg bg-white/[0.02] overflow-hidden">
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
// 5. Growth Levers (Opportunity Breakdown — cleaner)
// ---------------------------------------------------------------------------

function OpportunityCard({
  opp,
  index,
}: {
  opp: OpportunityData;
  index: number;
}) {
  if (!opp.title && !opp.insight) return null;
  const Icon = resolveIcon(opp.icon);
  const conf = confidenceConfig[opp.confidence?.toLowerCase() as keyof typeof confidenceConfig] || confidenceConfig.medium;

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
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/[0.06] border border-white/[0.08]">
          <Icon className="w-5 h-5 text-white/70" />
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

      <h4 className="text-sm font-heading font-bold text-white mb-2">
        {opp.title}
      </h4>

      <p className="text-sm font-body text-white/65 leading-relaxed flex-1 mb-4">
        {opp.insight}
      </p>

      <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
        <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-white/45">
          Projected Impact
        </span>
        <motion.span
          className="text-2xl font-heading font-bold text-[#DA4E24] tabular-nums max-w-[140px] text-right truncate"
          title={opp.projectedImpact}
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
    <div>
      <SectionHeader icon={Target} label="Growth Levers" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {opps.map((opp, i) => (
          <OpportunityCard key={opp.title} opp={opp} index={i} />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Session Agenda (What We'll Cover)
// ---------------------------------------------------------------------------

function SessionAgenda({ data }: { data: DemoData }) {
  if (!data || data.mode === "none") return null;

  if (data.mode === "embedded") {
    return (
      <div>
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
              <span className="text-sm font-body text-white/60">
                Demo content will appear here
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const items = data.items || [];
  if (items.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={Layers} label="What We'll Cover" />
      <div className={cn(
        "grid gap-3",
        items.length <= 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4",
      )}>
        {items.map((item, i) => (
          <motion.div
            key={item}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.08, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-5 flex flex-col",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <span className="text-3xl font-heading font-bold text-[#DA4E24]/25 mb-3">
              {String(i + 1).padStart(2, "0")}
            </span>
            <p className="text-sm font-heading font-medium text-white leading-snug">
              {item}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Our Approach (Timeline)
// ---------------------------------------------------------------------------

function ApproachTimeline({ steps }: { steps: ApproachStep[] }) {
  if (!steps || steps.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={ArrowRight} label="Our Approach" />
      <div
        className={cn(
          "rounded-xl border p-6 overflow-x-auto",
          surface.normal.border,
          surface.normal.bg,
        )}
      >
        <div className="flex items-stretch min-w-0">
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
                <div className="flex flex-col items-center text-center flex-1 min-w-0 px-2 h-full">
                  <div className="w-10 h-10 rounded-full border-2 border-[#DA4E24]/40 flex items-center justify-center bg-[#DA4E24]/[0.06] flex-shrink-0">
                    <span className="text-sm font-heading font-bold text-[#DA4E24]">
                      {step.step}
                    </span>
                  </div>

                  <h4 className="text-sm font-heading font-semibold text-white mt-3 leading-snug">
                    {step.title}
                  </h4>

                  <p className="text-xs font-body text-white/60 leading-relaxed mt-1.5 max-w-[160px] flex-1">
                    {step.description}
                  </p>

                  {step.duration && (
                    <div className="flex items-center gap-1.5 mt-3">
                      <Clock className="w-3 h-3 text-white/45" />
                      <span className="text-[10px] font-heading font-medium text-white/55">
                        {step.duration}
                      </span>
                    </div>
                  )}
                </div>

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
// 8. Expected Outcomes — 2×2 stat cards (like deals dashboard)
// ---------------------------------------------------------------------------

function ExpectedOutcomes({ outcomes }: { outcomes: OutcomeData[] }) {
  if (!outcomes || outcomes.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={ArrowUpRight} label="Expected Outcomes" />
      <div className="grid grid-cols-2 gap-3">
        {outcomes.map((o, i) => {
          const Icon = resolveIcon(o.icon);
          return (
            <motion.div
              key={o.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + i * 0.1, duration: 0.4 }}
              className={cn(
                "rounded-xl border p-5",
                surface.normal.border,
                surface.normal.bg,
              )}
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/[0.06] border border-white/[0.08]">
                  <Icon className="w-4 h-4 text-white/60" />
                </div>
                <span className="text-xs font-heading font-semibold text-white/60 uppercase tracking-wider">
                  {o.label}
                </span>
              </div>
              <p className="text-2xl font-heading font-bold text-white">
                {o.value}
              </p>
              {o.sub && (
                <p className="text-xs font-body text-white/50 mt-1">
                  {o.sub}
                </p>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 9. What Others Achieved — Social Proof cards
// ---------------------------------------------------------------------------

function SocialProofSection({
  testimonials,
  evidence,
}: {
  testimonials?: TestimonialData[];
  evidence?: EvidenceData;
}) {
  // Build cards from either testimonials or legacy evidence
  const cards: TestimonialData[] = testimonials && testimonials.length > 0
    ? testimonials
    : evidence
      ? [{ company: evidence.company, metric: evidence.metric, quote: evidence.story, similarity: evidence.similarity }]
      : [];

  if (cards.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={Quote} label="What Others Achieved" />
      <div className={cn("grid gap-3", cards.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
        {cards.map((t, i) => (
          <motion.div
            key={t.company}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + i * 0.12, duration: 0.45 }}
            className={cn(
              "rounded-xl border p-5",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            {/* Top: metric big + company */}
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-heading font-bold text-white mb-0.5">
                  {t.company}
                </p>
                {t.similarity && (
                  <p className="text-xs font-body text-[#DA4E24]/70 italic">
                    {t.similarity}
                  </p>
                )}
              </div>
              <motion.span
                className="text-3xl font-heading font-bold text-[#DA4E24] tabular-nums whitespace-nowrap flex-shrink-0"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.7 + i * 0.12, type: "spring" }}
              >
                {(() => {
                  const raw = t.metric || "";
                  const m = raw.match(/^([<>]?\$?[+-]?\d[\d.,]*[%xXkKmMbB]?)/);
                  return m ? m[1] : raw.split(/\s+/)[0] || raw;
                })()}
              </motion.span>
            </div>

            {/* Quote */}
            <div className="flex items-start gap-3">
              <div className="w-1 self-stretch rounded-full bg-white/[0.08] flex-shrink-0" />
              <p className="text-sm font-body text-white/70 leading-relaxed">
                {t.quote}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 10. Why Now — Cost of Inaction
// ---------------------------------------------------------------------------

function CostOfInaction({ data }: { data: CostOfInactionData }) {
  return (
    <div>
      <SectionHeader icon={AlertTriangle} label="Why Now" />
      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          "border-amber-400/[0.12]",
          "bg-gradient-to-b from-amber-400/[0.03] to-transparent",
        )}
      >
        <div className="h-[2px] bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />
        <div className="p-6">
          <h4 className="text-base font-heading font-bold text-white mb-4">
            {data.headline}
          </h4>
          <div className="space-y-3">
            {data.points.map((point, i) => (
              <motion.div
                key={point}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + i * 0.1, duration: 0.4 }}
                className="flex items-start gap-3"
              >
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm font-body text-white/75 leading-relaxed">
                  {point}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 11. After This Call — Next Steps (full section)
// ---------------------------------------------------------------------------

function NextStepsSection({ data }: { data: NextStepsData }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1, duration: 0.5 }}
    >
      <SectionHeader icon={CheckCircle2} label="After This Call" />

      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          "border-[#DA4E24]/[0.15]",
          "bg-gradient-to-b from-[#DA4E24]/[0.04] to-transparent",
        )}
      >
        <div className="h-[2px] bg-gradient-to-r from-transparent via-[#DA4E24]/60 to-transparent" />
        <div className="p-6">
          <h3 className="text-lg font-heading font-bold text-white mb-5">
            {data.headline}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
            {data.deliverables.map((item, i) => (
              <motion.div
                key={item}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.1 + i * 0.08, duration: 0.35 }}
                className={cn(
                  "rounded-xl border p-4 flex items-start gap-3",
                  surface.normal.border,
                  surface.normal.bg,
                )}
              >
                <CheckCircle2 className="w-5 h-5 text-[#DA4E24] flex-shrink-0 mt-0.5" />
                <span className="text-sm font-heading font-medium text-white leading-snug">
                  {item}
                </span>
              </motion.div>
            ))}
          </div>

          {data.timeline && (
            <div className="flex items-center gap-2.5 pt-2 border-t border-white/[0.06]">
              <Clock className="w-4 h-4 text-white/50" />
              <span className="text-sm font-heading font-medium text-white/75">
                {data.timeline}
              </span>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Data normalizer — Claude generates varying structures
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeSalesProps(raw: Record<string, any>): Partial<SalesBlueprintProps> {
  const prospectName = raw.prospectName || raw.prospect_name || raw.prospect?.name || raw.company || "Prospect";

  // Situation: normalize field names
  let situation: SituationData | undefined;
  const rawSit = raw.situation || raw.current_state || raw.currentState;
  if (rawSit) {
    const rawBenchmark = typeof rawSit.benchmark === "number" ? rawSit.benchmark : parseInt(rawSit.benchmark) || 0;
    situation = {
      metric: rawSit.metric || rawSit.stat || rawSit.value || "0%",
      label: rawSit.label || rawSit.context || rawSit.description || "Key Metric",
      benchmark: rawBenchmark > 0 ? rawBenchmark : 25, // Default to 25 for visible gauge
      benchmarkLabel: rawSit.benchmarkLabel || rawSit.benchmark_label || rawSit.benchmarkContext || "Industry Average",
      summary: rawSit.summary || rawSit.insight || rawSit.detail || "",
    };
  }

  // Opportunities: normalize confidence + field names, cap at 3
  const rawOppsInput = raw.opportunities || raw.growth_levers || raw.levers || [];
  const rawOpps: unknown[] = Array.isArray(rawOppsInput) ? rawOppsInput : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const opportunities: OpportunityData[] = rawOpps.slice(0, 3).map((o: any) => ({
    title: o.title || o.name || "Opportunity",
    insight: o.insight || o.description || o.detail || "",
    projectedImpact: (() => {
      const raw = o.projectedImpact || o.projected_impact || o.impact || "+20%";
      // Strip trailing words: "+65% Enterprise" → "+65%", "+3x Content" → "+3x"
      const m = String(raw).match(/^([<>]?\$?[+-]?\d[\d.,]*[%xX]?(?:\s*-\s*\d[\d.,]*[%xX]?)?)/);
      return m ? m[1] : String(raw).split(/\s+/)[0] || raw;
    })(),
    confidence: (o.confidence || "medium").toLowerCase().replace("very ", "") as "high" | "medium" | "low",
    dataPoints: Array.isArray(o.dataPoints || o.data_points || o.evidence) ? (o.dataPoints || o.data_points || o.evidence) : [],
    icon: o.icon,
  }));

  // Approach: might be "approach" or "processSteps" or "steps"
  const rawApproachInput = raw.approach || raw.processSteps || raw.process_steps || raw.steps || [];
  const rawApproach: unknown[] = Array.isArray(rawApproachInput) ? rawApproachInput : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const approach: ApproachStep[] = rawApproach.map((s: any, i: number) => ({
    step: s.step || i + 1,
    title: s.title || s.name || "",
    description: s.description || s.detail || "",
    duration: s.duration || s.timeline,
  }));

  // Outcomes: cap at 4, filter empty, add defaults
  const rawOutcomesInput = raw.outcomes || raw.expected_outcomes || [];
  const rawOutcomes: unknown[] = Array.isArray(rawOutcomesInput) ? rawOutcomesInput : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const outcomes: OutcomeData[] = rawOutcomes
    .slice(0, 4)
    .map((o: any) => ({
      icon: o.icon || "trending-up",
      label: o.label || o.title || o.name || "",
      value: o.value || o.metric || o.result || "",
      sub: o.sub || o.subtitle || o.detail || o.description || "",
    }))
    .filter((o: OutcomeData) => o.label && o.value); // Both label AND value must be non-empty

  // CostOfInaction: only show if there are actual points
  let costOfInaction: CostOfInactionData | undefined;
  const rawCoi = raw.costOfInaction || raw.cost_of_inaction || raw.whyNow || raw.why_now || raw.urgency;
  if (rawCoi) {
    const coiPoints: string[] = (rawCoi.points || rawCoi.items || rawCoi.reasons || []).filter(Boolean);
    if (coiPoints.length > 0) {
      costOfInaction = {
        headline: rawCoi.headline || rawCoi.title || "Why Act Now",
        points: coiPoints,
      };
    }
  }

  // NextSteps: only show if there are actual deliverables
  let nextSteps: NextStepsData | undefined;
  const rawNext = raw.nextSteps || raw.next_steps || raw.afterThisCall || raw.callToAction || raw.cta;
  if (rawNext && typeof rawNext === "object" && !Array.isArray(rawNext)) {
    const nextDeliverables: string[] = (rawNext.deliverables || rawNext.items || rawNext.actions || []).filter(Boolean);
    if (nextDeliverables.length > 0) {
      nextSteps = {
        headline: rawNext.headline || rawNext.title || "Next Steps",
        deliverables: nextDeliverables,
        timeline: rawNext.timeline,
        note: rawNext.note,
      };
    }
  }

  return {
    prospectName: String(prospectName),
    preparedBy: raw.preparedBy || raw.prepared_by,
    date: raw.date,
    marketInsight: raw.marketInsight || raw.market_insight || raw.theShift || raw.the_shift,
    situation,
    opportunities,
    landscape: raw.landscape,
    demo: raw.demo,
    approach: approach.length > 0 ? approach : undefined,
    outcomes: outcomes.length > 0 ? outcomes : undefined,
    testimonials: Array.isArray(raw.testimonials || raw.socialProof || raw.social_proof)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? (raw.testimonials || raw.socialProof || raw.social_proof).filter((t: any) => t.company || t.quote || t.metric)
      : [],
    evidence: raw.evidence,
    costOfInaction,
    nextSteps,
  };
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function SalesBlueprint(rawProps: Record<string, any>) {
  const {
    prospectName = "Prospect",
    preparedBy,
    date,
    marketInsight,
    situation,
  opportunities = [],
  landscape,
  demo,
  approach,
  outcomes,
  testimonials,
  evidence,
  costOfInaction,
  nextSteps,
} = normalizeSalesProps(rawProps);
  return (
    <div className="w-full space-y-10">
      {/* 1. Cover */}
      <ContextBar
        prospectName={prospectName}
        preparedBy={preparedBy}
        date={date}
      />

      {/* 2. Market Insight */}
      {marketInsight && <MarketInsight insight={marketInsight} />}

      {/* 3. The Problem */}
      {situation && <SituationSnapshot data={situation} />}

      {/* 4. Where You Stand */}
      {landscape && <LandscapeChart data={landscape} />}

      {/* 5. Growth Levers */}
      {opportunities && opportunities.length > 0 && <OpportunityBreakdown opps={opportunities} />}

      {/* 6. What We'll Cover */}
      {demo && <SessionAgenda data={demo} />}

      {/* 7. Our Approach */}
      {approach && <ApproachTimeline steps={approach} />}

      {/* 8. Expected Outcomes */}
      {outcomes && <ExpectedOutcomes outcomes={outcomes} />}

      {/* 9. Social Proof */}
      <SocialProofSection testimonials={testimonials} evidence={evidence} />

      {/* 10. Why Now */}
      {costOfInaction && <CostOfInaction data={costOfInaction} />}

      {/* 11. After This Call */}
      {nextSteps && <NextStepsSection data={nextSteps} />}
    </div>
  );
}
