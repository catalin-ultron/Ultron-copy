"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Globe,
  X,
  Check,
  Target,
  MessageSquare,
  BarChart3,
  Layers,
  Megaphone,
  Search,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { brand, surface, text, tpl } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AuditFinding {
  area: string;
  icon?: string;
  score: number;
  current: {
    label: string;
    detail: string;
  };
  recommended: {
    label: string;
    detail: string;
  };
  findings: string[];
}

interface FlowNode {
  label: string;
  status: "strong" | "weak" | "critical";
  metric?: string;
}

export interface ProspectAuditProps {
  company: {
    name: string;
    url?: string;
    industry?: string;
    tagline?: string;
  };
  overallScore: number;
  auditDate?: string;
  dimensions: AuditFinding[];
  flow?: FlowNode[];
  insights?: string[];
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Icon mapping
// ---------------------------------------------------------------------------

const ICON_MAP: Record<string, React.ElementType> = {
  globe: Globe,
  target: Target,
  "message-square": MessageSquare,
  messaging: MessageSquare,
  "bar-chart": BarChart3,
  analytics: BarChart3,
  layers: Layers,
  content: Layers,
  megaphone: Megaphone,
  outreach: Megaphone,
  search: Search,
  seo: Search,
  zap: Zap,
  automation: Zap,
};

function resolveIcon(name?: string): React.ElementType {
  if (!name) return Globe;
  return ICON_MAP[name.toLowerCase()] || Globe;
}

// ---------------------------------------------------------------------------
// SVG Score Ring
// ---------------------------------------------------------------------------

function ScoreRing({
  score,
  size = 80,
  strokeWidth = 5,
  className,
}: {
  score: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color =
    score >= 70
      ? "#34d399"
      : score >= 45
        ? "#fbbf24"
        : "#f87171";

  return (
    <div className={cn("relative flex items-center justify-center", className)}>
      <svg width={size} height={size} className="-rotate-90">
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={strokeWidth}
        />
        {/* Score arc */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className="text-xl font-bold font-heading tabular-nums"
          style={{ color }}
        >
          {score}
        </span>
        <span className="text-[9px] font-body text-white/40 uppercase tracking-wider">
          / 100
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mini Score Ring (for dimension headers)
// ---------------------------------------------------------------------------

function MiniScoreRing({ score, size = 36 }: { score: number; size?: number }) {
  const strokeWidth = 3;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color =
    score >= 70
      ? "#34d399"
      : score >= 45
        ? "#fbbf24"
        : "#f87171";

  return (
    <div className="relative flex items-center justify-center flex-shrink-0">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1, ease: "easeOut", delay: 0.5 }}
        />
      </svg>
      <span
        className="absolute text-[10px] font-bold font-heading tabular-nums"
        style={{ color }}
      >
        {score}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Flow Arrow Connector (SVG)
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function FlowArrow({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center justify-center py-1", className)}>
      <svg width="24" height="32" viewBox="0 0 24 32" fill="none">
        <path
          d="M12 0 L12 24"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <path
          d="M6 20 L12 28 L18 20"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
          fill="none"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Horizontal Flow Arrow
// ---------------------------------------------------------------------------

function HorizontalArrow() {
  return (
    <div className="flex items-center justify-center px-1 flex-shrink-0">
      <svg width="40" height="20" viewBox="0 0 40 20" fill="none">
        <path
          d="M0 10 L30 10"
          stroke="rgba(255,255,255,0.15)"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <path
          d="M26 5 L34 10 L26 15"
          stroke="#DA4E24"
          strokeWidth="1.5"
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// GTM Flow Pipeline (visual horizontal flow)
// ---------------------------------------------------------------------------

function GtmFlowPipeline({ nodes }: { nodes: FlowNode[] }) {
  const statusStyle = (s: string) => {
    if (s === "strong") return { ring: "border-emerald-400/30", dot: "bg-emerald-400", text: "text-emerald-400" };
    if (s === "weak") return { ring: "border-amber-400/30", dot: "bg-amber-400", text: "text-amber-400" };
    return { ring: "border-red-400/30", dot: "bg-red-400", text: "text-red-400" };
  };

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-center gap-0 min-w-[600px] py-4 px-2">
        {nodes.map((node, i) => {
          const style = statusStyle(node.status);
          return (
            <React.Fragment key={node.label}>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1, duration: 0.4 }}
                className={cn(
                  "flex flex-col items-center gap-2 flex-1 min-w-0",
                )}
              >
                {/* Node circle */}
                <div
                  className={cn(
                    "w-12 h-12 rounded-full border-2 flex items-center justify-center",
                    "bg-white/[0.02]",
                    style.ring,
                  )}
                >
                  <div className={cn("w-3 h-3 rounded-full", style.dot)} />
                </div>
                {/* Label */}
                <span className="text-[10px] font-heading font-semibold text-white/80 text-center leading-tight px-1">
                  {node.label}
                </span>
                {/* Metric */}
                {node.metric && (
                  <span className={cn("text-[10px] font-body tabular-nums", style.text)}>
                    {node.metric}
                  </span>
                )}
              </motion.div>
              {/* Connector line between nodes */}
              {i < nodes.length - 1 && (
                <div className="flex items-center flex-shrink-0 -mx-1 mt-[-28px]">
                  <svg width="48" height="12" viewBox="0 0 48 12" fill="none" className="flex-shrink-0">
                    <path
                      d="M0 6 L38 6"
                      stroke="rgba(255,255,255,0.10)"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <path
                      d="M34 2 L42 6 L34 10"
                      stroke="rgba(255,255,255,0.20)"
                      strokeWidth="1"
                      fill="none"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Before / After Card (visual comparison)
// ---------------------------------------------------------------------------

interface BeforeAfterCardProps {
  dimension: AuditFinding;
  index: number;
}

function BeforeAfterCard({
  dimension,
  index,
}: BeforeAfterCardProps) {
  const Icon = resolveIcon(dimension.icon);
  const scoreColor =
    dimension.score >= 70
      ? "text-emerald-400"
      : dimension.score >= 45
        ? "text-amber-400"
        : "text-red-400";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 + index * 0.1, duration: 0.5 }}
      className={cn(
        "rounded-xl border overflow-hidden",
        surface.normal.border,
        surface.normal.bg,
      )}
    >
      {/* Dimension header */}
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-white/[0.06]">
        <div
          className={cn(
            "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
            brand.iconBox,
          )}
        >
          <Icon className="w-4 h-4 text-[#DA4E24]" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="text-[13px] font-heading font-semibold text-white truncate">
            {dimension.area}
          </h4>
        </div>
        <MiniScoreRing score={dimension.score} />
      </div>

      {/* Before → After comparison */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch">
        {/* Current State (Before) */}
        <div className="p-4 space-y-2">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-4 h-4 rounded-full bg-red-400/10 flex items-center justify-center flex-shrink-0">
              <X className="w-2.5 h-2.5 text-red-400" />
            </div>
            <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-red-400/80">
              Current
            </span>
          </div>
          <p className="text-[12px] font-heading font-medium text-white/80 leading-snug">
            {dimension.current.label}
          </p>
          <p className="text-[11px] font-body text-white/50 leading-relaxed">
            {dimension.current.detail}
          </p>
        </div>

        {/* Arrow connector */}
        <div className="flex items-center justify-center border-x border-white/[0.04]">
          <HorizontalArrow />
        </div>

        {/* Recommended (After) */}
        <div className="p-4 space-y-2">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-4 h-4 rounded-full bg-emerald-400/10 flex items-center justify-center flex-shrink-0">
              <Check className="w-2.5 h-2.5 text-emerald-400" />
            </div>
            <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-emerald-400/80">
              Recommended
            </span>
          </div>
          <p className="text-[12px] font-heading font-medium text-white/80 leading-snug">
            {dimension.recommended.label}
          </p>
          <p className="text-[11px] font-body text-white/50 leading-relaxed">
            {dimension.recommended.detail}
          </p>
        </div>
      </div>

      {/* Key Findings - minimal visual dots */}
      {dimension.findings.length > 0 && (
        <div className="px-5 pb-4 pt-1 border-t border-white/[0.04]">
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {dimension.findings.map((f, fi) => (
              <div key={fi} className="flex items-start gap-2 max-w-[280px]">
                <div className={cn("w-1 h-1 rounded-full mt-[6px] flex-shrink-0", scoreColor === "text-red-400" ? "bg-red-400/60" : scoreColor === "text-amber-400" ? "bg-amber-400/60" : "bg-emerald-400/60")} />
                <span className="text-[10px] font-body text-white/50 leading-relaxed">
                  {f}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function ProspectAudit({
  company,
  overallScore,
  auditDate,
  dimensions = [],
  flow,
  insights,
  recommendations,
}: ProspectAuditProps) {
  // Calculate dimension averages for the header stats
  const _avgScore =
    dimensions.length > 0
      ? Math.round(dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length)
      : overallScore;
  const criticalCount = dimensions.filter((d) => d.score < 45).length;
  const strongCount = dimensions.filter((d) => d.score >= 70).length;

  return (
    <div className="w-full space-y-6">
      {/* ── Header ──────────────────────────────────────── */}
      <div className="flex items-start gap-5">
        {/* Score ring */}
        <ScoreRing score={overallScore} size={88} strokeWidth={5} />

        {/* Company info */}
        <div className="flex-1 min-w-0 space-y-2 pt-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-heading font-bold text-white truncate">
              {company.name}
            </h2>
            {company.industry && (
              <span className={tpl.badge}>{company.industry}</span>
            )}
          </div>
          {company.tagline && (
            <p className="text-[12px] font-body text-white/50 leading-relaxed">
              {company.tagline}
            </p>
          )}
          {company.url && (
            <div className="flex items-center gap-1.5">
              <Globe className="w-3 h-3 text-white/30" />
              <span className="text-[11px] font-body text-white/40">
                {company.url}
              </span>
            </div>
          )}

          {/* Quick stats */}
          <div className="flex items-center gap-4 pt-1">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] font-body text-white/50">
                <span className="text-emerald-400 font-semibold">{strongCount}</span> strong
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-red-400" />
              <span className="text-[10px] font-body text-white/50">
                <span className="text-red-400 font-semibold">{criticalCount}</span> critical
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-white/30" />
              <span className="text-[10px] font-body text-white/50">
                <span className="text-white/70 font-semibold">{dimensions.length}</span> areas audited
              </span>
            </div>
            {auditDate && (
              <span className="text-[10px] font-body text-white/30 ml-auto">
                {auditDate}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── GTM Flow Pipeline ──────────────────────────── */}
      {flow && flow.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className={cn("h-4 w-0.5 rounded-full", brand.dot)} />
            <h3 className={text.sectionLabel}>GTM Pipeline Health</h3>
          </div>
          <div className={cn("rounded-xl border p-4", surface.normal.border, surface.normal.bg)}>
            <GtmFlowPipeline nodes={flow} />
          </div>
        </div>
      )}

      {/* ── Dimension Audit Cards (Before → After) ───── */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className={cn("h-4 w-0.5 rounded-full", brand.dot)} />
          <h3 className={text.sectionLabel}>Audit Findings</h3>
        </div>
        <div className="space-y-3">
          {dimensions.map((dim, i) => (
            <BeforeAfterCard key={dim.area} dimension={dim} index={i} />
          ))}
        </div>
      </div>

      {/* ── Score Overview Bar ──────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className={cn("h-4 w-0.5 rounded-full", brand.dot)} />
          <h3 className={text.sectionLabel}>Score Overview</h3>
        </div>
        <div className={cn("rounded-xl border p-5", surface.normal.border, surface.normal.bg)}>
          <div className="space-y-3">
            {dimensions.map((dim, i) => {
              const pct = dim.score;
              const color =
                pct >= 70
                  ? "#34d399"
                  : pct >= 45
                    ? "#fbbf24"
                    : "#f87171";
              return (
                <motion.div
                  key={dim.area}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.08, duration: 0.4 }}
                  className="flex items-center gap-3"
                >
                  <span className="text-[11px] font-heading font-medium text-white/60 w-[120px] truncate flex-shrink-0">
                    {dim.area}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-white/[0.04] overflow-hidden">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 1, ease: "easeOut", delay: 0.5 + i * 0.1 }}
                    />
                  </div>
                  <span
                    className="text-[11px] font-heading font-bold tabular-nums w-[28px] text-right"
                    style={{ color }}
                  >
                    {pct}
                  </span>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Insights & Recommendations ───────────────── */}
      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
