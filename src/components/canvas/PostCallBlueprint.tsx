"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe,
  Layers,
  Mail,
  MessageSquare,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Zap,
  Calendar,
  BarChart3,
  Shield,
  LineChart,
  Package,
  ArrowUpRight,
  Lightbulb,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { surface } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RecapPoint {
  label: string;
  detail: string;
}

interface AudiencePersona {
  title: string;
  description: string;
  channels: string[];
}

interface ContentPiece {
  title: string;
  platform: string;
  preview: string;
  status?: "ready" | "draft";
}

interface OutreachEmail {
  day: number;
  subject: string;
  preview: string;
}

interface CompetitorCard {
  name: string;
  description: string;
  weakness: string;
  yourEdge: string;
}

interface PlaybookWeek {
  week: string;
  title: string;
  actions: string[];
}

interface OutcomeCard {
  icon?: string;
  label: string;
  value: string;
  sub?: string;
}

interface ProofCard {
  company: string;
  metric: string;
  quote: string;
}

interface QuickWin {
  title: string;
  description: string;
  effort: "5 min" | "30 min" | "1 hour";
}

export interface PostCallBlueprintProps {
  // Header
  prospectName: string;
  preparedBy?: string;
  date?: string;
  type?: "product" | "service";
  // Context recap
  recap?: RecapPoint[];
  // Audience
  audience?: AudiencePersona[];
  // Content sprint
  content?: ContentPiece[];
  // Outreach sequence
  outreach?: OutreachEmail[];
  // Competitive intel
  competitors?: CompetitorCard[];
  // Growth playbook
  playbook?: PlaybookWeek[];
  // Expected outcomes
  outcomes?: OutcomeCard[];
  // Social proof
  proof?: ProofCard[];
  // Quick wins
  quickWins?: QuickWin[];
  // CTA
  cta?: { label: string; sublabel?: string; href?: string };
}

// ---------------------------------------------------------------------------
// Icon mapping
// ---------------------------------------------------------------------------

const ICON_MAP: Record<string, React.ElementType> = {
  "trending-up": TrendingUp, growth: TrendingUp,
  users: Users, audience: Users,
  zap: Zap, automation: Zap,
  target: Target, "bar-chart": BarChart3,
  analytics: BarChart3, globe: Globe,
  layers: Layers, "message-square": MessageSquare,
  messaging: MessageSquare, calendar: Calendar,
  sparkles: Sparkles, shield: Shield,
  "line-chart": LineChart, package: Package,
  "arrow-up-right": ArrowUpRight, mail: Mail,
};

function resolveIcon(name?: string): React.ElementType {
  if (!name) return Sparkles;
  return ICON_MAP[name.toLowerCase()] || Sparkles;
}

const PLATFORM_ICONS: Record<string, React.ElementType> = {
  linkedin: Globe, twitter: MessageSquare, x: MessageSquare,
  email: Mail, blog: FileText, instagram: Globe,
};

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
    <div className="flex items-center gap-2.5 mb-5">
      <Icon className="w-4.5 h-4.5 text-[#DA4E24]" />
      <h3 className="text-xs font-semibold font-heading uppercase tracking-wider text-white/80">
        {label}
      </h3>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Header
// ---------------------------------------------------------------------------

function Header({
  prospectName,
  preparedBy,
  date,
  type,
}: {
  prospectName: string;
  preparedBy?: string;
  date?: string;
  type?: "product" | "service";
}) {
  const subtitle = type === "product"
    ? "Here's your onboarding plan and what we built so far"
    : "Here's what we already started building for you";

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-heading font-bold text-white leading-snug">
            Growth Blueprint for {prospectName}
          </h1>
          <p className="text-sm font-body text-white/70">
            {subtitle}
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
// 2. Context Recap — what we discussed
// ---------------------------------------------------------------------------

function ContextRecap({ points }: { points: RecapPoint[] }) {
  if (!points || points.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={MessageSquare} label="What We Discussed" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {points.map((p, i) => (
          <motion.div
            key={p.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.08, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-4 flex items-start gap-3",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <div className="w-1 self-stretch rounded-full bg-[#DA4E24]/40 flex-shrink-0" />
            <div>
              <p className="text-sm font-heading font-semibold text-white mb-1">
                {p.label}
              </p>
              <p className="text-xs font-body text-white/65 leading-relaxed">
                {p.detail}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Audience Map
// ---------------------------------------------------------------------------

function AudienceMap({ personas }: { personas: AudiencePersona[] }) {
  if (!personas || personas.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={Users} label="Who We're Targeting" />
      <div className={cn(
        "grid gap-3",
        personas.length <= 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-3",
      )}>
        {personas.map((p, i) => (
          <motion.div
            key={p.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.1, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-5",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/[0.06] border border-white/[0.08] mb-3">
              <Target className="w-5 h-5 text-white/60" />
            </div>
            <h4 className="text-sm font-heading font-bold text-white mb-1.5">
              {p.title}
            </h4>
            <p className="text-xs font-body text-white/60 leading-relaxed mb-3">
              {p.description}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {p.channels.map((ch) => (
                <span
                  key={ch}
                  className="text-[10px] font-heading font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.06] text-white/55"
                >
                  {ch}
                </span>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Content Sprint — real posts preview
// ---------------------------------------------------------------------------

function ContentSprint({ pieces }: { pieces: ContentPiece[] }) {
  if (!pieces || pieces.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={FileText} label="Content Sprint — Ready to Publish" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {pieces.map((p, i) => {
          const PlatformIcon = PLATFORM_ICONS[p.platform.toLowerCase()] || Globe;
          return (
            <motion.div
              key={p.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 + i * 0.08, duration: 0.4 }}
              className={cn(
                "rounded-xl border p-5",
                surface.normal.border,
                surface.normal.bg,
              )}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <PlatformIcon className="w-3.5 h-3.5 text-white/45" />
                  <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-white/45">
                    {p.platform}
                  </span>
                </div>
                {p.status === "ready" && (
                  <span className="text-[9px] font-heading font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Ready
                  </span>
                )}
              </div>
              <h4 className="text-sm font-heading font-semibold text-white mb-2">
                {p.title}
              </h4>
              <p className="text-xs font-body text-white/55 leading-relaxed line-clamp-3">
                {p.preview}
              </p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Outreach Sequence — email timeline
// ---------------------------------------------------------------------------

function OutreachSequence({ emails }: { emails: OutreachEmail[] }) {
  if (!emails || emails.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={Mail} label="Outreach Sequence — 5 Emails Ready" />
      <div className={cn(
        "rounded-xl border overflow-hidden",
        surface.normal.border,
        surface.normal.bg,
      )}>
        <div className="divide-y divide-white/[0.06]">
          {emails.map((email, i) => (
            <motion.div
              key={email.day}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 + i * 0.08, duration: 0.4 }}
              className="p-4 flex items-start gap-4"
            >
              <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-[#DA4E24]/[0.06] border border-[#DA4E24]/[0.12] flex-shrink-0">
                <span className="text-xs font-heading font-bold text-[#DA4E24]">
                  D{email.day}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-heading font-semibold text-white mb-1">
                  {email.subject}
                </h4>
                <p className="text-xs font-body text-white/55 leading-relaxed line-clamp-2">
                  {email.preview}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Competitive Intel
// ---------------------------------------------------------------------------

function CompetitiveIntel({ competitors }: { competitors: CompetitorCard[] }) {
  if (!competitors || competitors.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={Search} label="Competitive Landscape" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {competitors.map((c, i) => (
          <motion.div
            key={c.name}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 + i * 0.1, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-5",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <h4 className="text-sm font-heading font-bold text-white mb-1">
              {c.name}
            </h4>
            <p className="text-xs font-body text-white/55 leading-relaxed mb-3">
              {c.description}
            </p>
            <div className="space-y-2 pt-3 border-t border-white/[0.06]">
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-red-400/70 flex-shrink-0 pt-px">
                  Gap
                </span>
                <p className="text-xs font-body text-white/60 leading-relaxed">
                  {c.weakness}
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-emerald-400/70 flex-shrink-0 pt-px">
                  Edge
                </span>
                <p className="text-xs font-body text-white/60 leading-relaxed">
                  {c.yourEdge}
                </p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Growth Playbook — week by week
// ---------------------------------------------------------------------------

function GrowthPlaybook({ weeks }: { weeks: PlaybookWeek[] }) {
  if (!weeks || weeks.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={Calendar} label="Growth Playbook" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {weeks.map((w, i) => (
          <motion.div
            key={w.week}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.1, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-5",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <div className="flex items-center gap-2.5 mb-3">
              <span className="text-2xl font-heading font-bold text-[#DA4E24]/25">
                {w.week}
              </span>
              <h4 className="text-sm font-heading font-bold text-white">
                {w.title}
              </h4>
            </div>
            <ul className="space-y-1.5">
              {w.actions.filter(Boolean).map((a) => (
                <li key={a} className="flex items-start gap-2">
                  <ArrowRight className="w-3 h-3 text-[#DA4E24]/50 flex-shrink-0 mt-0.5" />
                  <span className="text-xs font-body text-white/65 leading-relaxed">
                    {a}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8. Expected Outcomes — 2×2 stat cards
// ---------------------------------------------------------------------------

function ExpectedOutcomes({ outcomes }: { outcomes: OutcomeCard[] }) {
  // Filter out outcomes with empty label AND value
  const filtered = (outcomes || []).filter(o => o.label && o.value);
  if (filtered.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={ArrowUpRight} label="Expected Outcomes" />
      <div className="grid grid-cols-2 gap-3">
        {filtered.map((o, i) => {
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
// 9. Social Proof
// ---------------------------------------------------------------------------

function SocialProof({ cards }: { cards: ProofCard[] }) {
  if (!cards || cards.length === 0) return null;

  return (
    <div>
      <SectionHeader icon={TrendingUp} label="What Others Achieved" />
      <div className={cn("grid gap-3", cards.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
        {cards.map((c, i) => (
          <motion.div
            key={c.company}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + i * 0.1, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-5",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <div className="flex items-start justify-between mb-3">
              <p className="text-sm font-heading font-bold text-white">
                {c.company}
              </p>
              <span className="text-2xl font-heading font-bold text-[#DA4E24] tabular-nums">
                {c.metric}
              </span>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-1 self-stretch rounded-full bg-white/[0.08] flex-shrink-0" />
              <p className="text-xs font-body text-white/65 leading-relaxed">
                {c.quote}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 10. Quick Wins — the safety net
// ---------------------------------------------------------------------------

function QuickWins({ wins }: { wins: QuickWin[] }) {
  if (!wins || wins.length === 0) return null;

  const effortColor: Record<string, string> = {
    "5 min": "text-emerald-400 bg-emerald-400/[0.06] border-emerald-400/[0.10]",
    "30 min": "text-amber-400 bg-amber-400/[0.06] border-amber-400/[0.10]",
    "1 hour": "text-white/60 bg-white/[0.04] border-white/[0.06]",
  };

  return (
    <div>
      <SectionHeader icon={Lightbulb} label="Quick Wins — Start Today" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {wins.map((w, i) => (
          <motion.div
            key={w.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + i * 0.1, duration: 0.4 }}
            className={cn(
              "rounded-xl border p-5",
              surface.normal.border,
              surface.normal.bg,
            )}
          >
            <div className="flex items-center justify-between mb-3">
              <Zap className="w-4 h-4 text-[#DA4E24]/60" />
              <span className={cn(
                "text-[9px] font-heading font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border",
                effortColor[w.effort] || effortColor["1 hour"],
              )}>
                {w.effort}
              </span>
            </div>
            <h4 className="text-sm font-heading font-bold text-white mb-1.5">
              {w.title}
            </h4>
            <p className="text-xs font-body text-white/60 leading-relaxed">
              {w.description}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 11. CTA — single clear next step
// ---------------------------------------------------------------------------

function CtaSection({ cta }: { cta: { label: string; sublabel?: string; href?: string } }) {
  const Wrapper = cta.href ? "a" : "div";
  const linkProps = cta.href ? { href: cta.href, target: "_blank", rel: "noopener noreferrer" } : {};

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1, duration: 0.5 }}
    >
      <Wrapper
        {...linkProps}
        className={cn(
          "rounded-xl border overflow-hidden block",
          "border-[#DA4E24]/[0.20]",
          "bg-gradient-to-b from-[#DA4E24]/[0.06] to-transparent",
          cta.href && "cursor-pointer hover:border-[#DA4E24]/40 transition-colors",
        )}
      >
        <div className="h-[2px] bg-gradient-to-r from-transparent via-[#DA4E24]/60 to-transparent" />
        <div className="p-6 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-heading font-bold text-white">
              {cta.label}
            </h3>
            {cta.sublabel && (
              <p className="text-sm font-body text-white/60 mt-1">
                {cta.sublabel}
              </p>
            )}
          </div>
          <div className="w-10 h-10 rounded-full flex items-center justify-center bg-[#DA4E24] flex-shrink-0">
            {cta.href ? <ExternalLink className="w-5 h-5 text-white" /> : <ArrowRight className="w-5 h-5 text-white" />}
          </div>
        </div>
      </Wrapper>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function PostCallBlueprint(rawProps: Record<string, any>) {
  // Normalize snake_case and variant field names from Claude
  const prospectName = rawProps.prospectName || rawProps.prospect_name || rawProps.prospect?.name || rawProps.company || "Prospect";
  const preparedBy = rawProps.preparedBy || rawProps.prepared_by;
  const date = rawProps.date;
  const type = (rawProps.type || "service") as "product" | "service";

  // ── Item-level field normalizers ──
  // The LLM sometimes bypasses the builder and generates JSON with wrong field names.
  // These normalizers remap variant field names to what the component expects.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normRecap = (r: any): RecapPoint => ({
    label: r.label || r.title || r.topic || r.name || "",
    detail: r.detail || r.description || r.summary || r.content || r.body || "",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normAudience = (a: any): AudiencePersona => ({
    title: a.title || a.name || a.persona || "",
    description: a.description || a.detail || a.summary || "",
    channels: Array.isArray(a.channels) ? a.channels : (a.channel ? [a.channel] : ["LinkedIn"]),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normContent = (c: any): ContentPiece => ({
    title: c.title || c.name || c.headline || "",
    platform: c.platform || c.channel || "LinkedIn",
    preview: c.preview || c.description || c.body || c.text || c.content || "",
    status: c.status || "ready",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normOutreach = (o: any): OutreachEmail => ({
    day: typeof o.day === "number" ? o.day : parseInt(o.day || "0") || 0,
    subject: o.subject || o.title || o.headline || "",
    preview: o.preview || o.body || o.description || o.text || o.content || "",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normCompetitor = (c: any): CompetitorCard => ({
    name: c.name || c.company || c.title || "",
    description: c.description || c.detail || c.summary || "",
    weakness: c.weakness || c.gap || c.limitation || c.con || "",
    yourEdge: c.yourEdge || c.your_edge || c.edge || c.advantage || c.strength || c.pro || "",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normPlaybook = (w: any, i: number): PlaybookWeek => ({
    week: w.week || w.period || w.number || w.w || `W${i + 1}`,
    title: w.title || w.name || w.phase || w.focus || w.goal || w.theme || w.heading || w.label || "",
    actions: Array.isArray(w.actions) ? w.actions.filter(Boolean) : (Array.isArray(w.items) ? w.items.filter(Boolean) : (Array.isArray(w.tasks) ? w.tasks.filter(Boolean) : (Array.isArray(w.steps) ? w.steps.filter(Boolean) : (Array.isArray(w.activities) ? w.activities.filter(Boolean) : (Array.isArray(w.deliverables) ? w.deliverables.filter(Boolean) : []))))),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normOutcome = (o: any): OutcomeCard => ({
    icon: o.icon || "trending-up",
    label: o.label || o.title || o.name || o.metric_label || "",
    value: o.value || o.metric || o.result || "",
    sub: o.sub || o.subtitle || o.detail || o.description || o.timeline || "",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normProof = (p: any): ProofCard => ({
    company: p.company || p.name || p.client || "",
    metric: p.metric || p.value || p.result || "",
    quote: p.quote || p.testimonial || p.text || p.description || "",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normQuickWin = (w: any): QuickWin => ({
    title: w.title || w.name || "",
    description: w.description || w.detail || w.summary || "",
    effort: w.effort || w.time || "30 min",
  });

  // ── Resolve, normalize, filter, cap ──
  const rawRecap = rawProps.recap || rawProps.callRecap || rawProps.call_recap || rawProps.whatWeDiscussed || rawProps.discussion || rawProps.context || [];
  const recap = Array.isArray(rawRecap) ? rawRecap.map(normRecap).filter(r => r.label && r.detail) : [];

  const rawAudience = rawProps.audience || rawProps.targetAudience || rawProps.target_audience || rawProps.personas || rawProps.targets || [];
  const audience = Array.isArray(rawAudience) ? rawAudience.map(normAudience).filter(a => a.title) : [];

  const rawContent = rawProps.content || rawProps.contentSprint || rawProps.content_sprint || rawProps.contentPieces || rawProps.posts || [];
  const content = Array.isArray(rawContent) ? rawContent.map(normContent).filter(c => c.title && c.preview) : [];

  const rawOutreach = rawProps.outreach || rawProps.outreachSequence || rawProps.outreach_sequence || rawProps.emails || rawProps.emailSequence || rawProps.email_sequence || rawProps.sequence || [];
  const outreach = Array.isArray(rawOutreach) ? rawOutreach.map(normOutreach).filter(o => o.subject && o.preview) : [];

  const rawCompetitors = rawProps.competitors || rawProps.competitiveIntel || rawProps.competitive_intel || rawProps.competition || [];
  const competitors = Array.isArray(rawCompetitors) ? rawCompetitors.map(normCompetitor).filter(c => c.name) : [];

  const rawPlaybook = rawProps.playbook || rawProps.growthPlaybook || rawProps.growth_playbook || rawProps.phases || rawProps.plan || [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const playbook = Array.isArray(rawPlaybook) ? rawPlaybook.slice(0, 4).map((w: any, i: number) => normPlaybook(w, i)) : [];

  const rawOutcomes = rawProps.outcomes || rawProps.expectedOutcomes || rawProps.expected_outcomes || rawProps.results || rawProps.metrics || [];
  const outcomes = Array.isArray(rawOutcomes) ? rawOutcomes.slice(0, 4).map(normOutcome).filter(o => o.label && o.value) : [];

  const rawProof = rawProps.proof || rawProps.socialProof || rawProps.social_proof || rawProps.testimonials || rawProps.references || [];
  const proof = Array.isArray(rawProof) ? rawProof.map(normProof).filter(p => p.company && p.quote) : [];

  const rawQuickWins = rawProps.quickWins || rawProps.quick_wins || rawProps.quickActions || rawProps.quick_actions || [];
  const quickWins = Array.isArray(rawQuickWins) ? rawQuickWins.slice(0, 3).map(normQuickWin).filter(w => w.title) : [];

  const cta = rawProps.cta;
  return (
    <div className="w-full space-y-10">
      {/* 1. Header */}
      <Header
        prospectName={prospectName}
        preparedBy={preparedBy}
        date={date}
        type={type}
      />

      {/* 2. Context Recap */}
      {recap.length > 0 && <ContextRecap points={recap} />}

      {/* 3. Audience Map */}
      {audience.length > 0 && <AudienceMap personas={audience} />}

      {/* 4. Content Sprint */}
      {content.length > 0 && <ContentSprint pieces={content} />}

      {/* 5. Outreach Sequence */}
      {outreach.length > 0 && <OutreachSequence emails={outreach} />}

      {/* 6. Competitive Intel */}
      {competitors.length > 0 && <CompetitiveIntel competitors={competitors} />}

      {/* 7. Growth Playbook */}
      {playbook.length > 0 && <GrowthPlaybook weeks={playbook} />}

      {/* 8. Expected Outcomes */}
      {outcomes.length > 0 && <ExpectedOutcomes outcomes={outcomes} />}

      {/* 9. Social Proof */}
      {proof.length > 0 && <SocialProof cards={proof} />}

      {/* 10. Quick Wins */}
      {quickWins.length > 0 && <QuickWins wins={quickWins} />}

      {/* 11. CTA */}
      {cta && <CtaSection cta={cta} />}
    </div>
  );
}
