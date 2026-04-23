"use client";

import { useState, useRef, useEffect, useCallback } from "react";

import { supabase, Lead, Profile } from "@/lib/supabase";
import { INDUSTRIES, ICPS, TONES, STRATEGIES, COMPANY_SIZES, COMPANY_STAGES, PLATFORMS, calcCompleteness } from "@/lib/profile-presets";
import { cn } from "@/lib/utils";
// Demo data removed — deals now shown in sidebar Deals tab
import { Department } from "@/lib/skills";
import { StopCircle, AlertCircle, ChevronRight, ArrowRight, ArrowLeft, ArrowUp, X, ChevronDown, ChevronUp, Globe, Plus, FileText, Brain, Users, LayoutGrid, Search, Check, MessageSquare, Table2, Columns3, Gauge, CalendarDays, Mail, CreditCard, BarChart3, Clock, Triangle, Grid3X3, CheckSquare, GitBranch, Target, Radar, Crosshair, Swords, Activity, Shield, Briefcase, Megaphone, Building2, UserCheck, Cloud, PlusCircle, User, Terminal, DollarSign, Rocket, PenTool, TrendingUp, Compass, Filter, Tag, PieChart, Calculator, Flame, Anchor, Layout, Layers, GitMerge, Pencil, Trash2, FolderOpen, Bookmark, Zap, MessageCircle, Newspaper, Paperclip, Copy, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import MarkdownContent, { cleanTextForPreview } from "@/components/MarkdownContent";
import ClaudeCodeMessage from "@/components/ClaudeCodeMessage";
import type { ToolEvent } from "@/components/ClaudeCodeMessage";
import TemplatePicker, { substituteVariables, TemplateVariable } from "@/components/TemplatePicker";
import GrowthAssessment from "@/components/GrowthAssessment";
import SalesCopilot from "@/components/SalesCopilot";
import { initializeTemplateRegistry, getTemplatesByCategory, type Template } from "@/lib/templates";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: string;
  created_at: string;
  toolActivity?: ToolEvent[];
  attachedFiles?: Array<{ name: string; type: string; preview?: string }>;
  attachedMemories?: Array<{ id: string; text: string }>;
};

type ChatInterfaceProps = {
  conversationId: string | null;
  department: Department;
  onConversationCreated?: (id: string) => void;
  onDepartmentChange?: (department: Department) => void;
  onAgentDispatched?: (agentTab: string) => void;
  onEmptyStateChange?: (isEmpty: boolean) => void;
};

type MemoryItem = {
  id: string;
  agent: string;
  text: string;
  tags: string[];
  created_at: string;
};

// ── Model & Tools selectors (UI-only, not wired to backend) ─────────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const MODELS = [
  { id: "sonnet4", label: "Sonnet 4", logo: "/logo-claude.png" },
  { id: "claude-code", label: "Claude Code", logo: "/logo-claude-code.png" },
  { id: "openclaw", label: "OpenClaw", logo: "/logo-openclaw.png" },
];

const INTEGRATIONS: {
  id: string;
  label: string;
  logo: string;
  /** "none" = always available, "api_key" = paste key, "oauth" = redirect flow */
  authType: "none" | "api_key" | "oauth";
  /** Placeholder text for API key input */
  keyPlaceholder?: string;
  /** Custom connect button label */
  connectLabel?: string;
}[] = [
  // ── Always on (no auth required) ──────────────────────────────────────────
  { id: "claude",    label: "Claude",   logo: "/logo-claude.png",  authType: "none" },
  { id: "kimi_k2",  label: "Kimi K2",  logo: "/kimi%20k2.png",    authType: "none" },
  { id: "openclaw", label: "OpenClaw", logo: "/openclaw.png",      authType: "none" },
  { id: "brave",    label: "Brave",    logo: "/brave.png",         authType: "none" },
  { id: "reddit",   label: "Reddit",   logo: "/reddit.png",        authType: "oauth" },
  { id: "apollo",   label: "Apollo",   logo: "/apollo.png",        authType: "none" },
  { id: "maps",     label: "Maps",     logo: "/maps.png",          authType: "none" },
  { id: "apify",    label: "Apify",    logo: "/apify.png",         authType: "none" },
  { id: "brevo",    label: "Brevo",    logo: "/brevo.png",         authType: "none" },
  // ── Connect required ──────────────────────────────────────────────────────
  { id: "github",          label: "GitHub",         logo: "/github.png",       authType: "oauth" },
  { id: "gmail",           label: "Gmail",          logo: "/gmail.png",        authType: "oauth" },
  { id: "outlook",         label: "Outlook",        logo: "/outlook.png",      authType: "oauth" },
  { id: "google_calendar", label: "Google Calendar",logo: "/g-calendar.png",   authType: "oauth" },
  { id: "google_drive",    label: "Google Drive",   logo: "/google-drive.png", authType: "oauth" },
  { id: "google_sheets",   label: "Google Sheets",  logo: "/google-sheets.png",authType: "oauth" },
  { id: "google_docs",     label: "Google Docs",    logo: "/google-docs.png",  authType: "oauth" },
  { id: "google_analytics",label: "Google Analytics",logo:"/google-analytics.png", authType: "oauth" },
  { id: "google_meet",     label: "Google Meet",    logo: "/google-meet.png",  authType: "oauth" },
  { id: "zoom",            label: "Zoom",           logo: "/zoom.png",         authType: "oauth" },
  { id: "microsoft_teams", label: "Microsoft Teams",logo: "/microsoft-teams.png", authType: "oauth" },
  { id: "calendly",        label: "Calendly",       logo: "/calendly.png",     authType: "oauth" },
  { id: "hubspot",         label: "HubSpot",        logo: "/hubspot.png",      authType: "oauth" },
  { id: "salesforce",      label: "Salesforce",     logo: "/salesforce.png",   authType: "api_key", keyPlaceholder: "Access token or Connected App key" },
  { id: "n8n",             label: "n8n",            logo: "/n8n.png",          authType: "api_key", keyPlaceholder: '{"base_url":"https://your.n8n.cloud","api_key":"your-api-key"}' },
  { id: "make",            label: "Make",           logo: "/make.png",         authType: "api_key", keyPlaceholder: "Make API token" },
  { id: "slack",           label: "Slack",          logo: "/slack.png",        authType: "oauth" },
  { id: "canva",           label: "Canva",          logo: "/canva.png",        authType: "api_key", keyPlaceholder: "Canva API key" },
  { id: "figma",           label: "Figma",          logo: "/figma.png",        authType: "api_key", keyPlaceholder: "Figma personal access token" },
  { id: "miro",            label: "Miro",           logo: "/miro.png",         authType: "api_key", keyPlaceholder: "Miro access token" },
  { id: "notion",          label: "Notion",         logo: "/notion.png",       authType: "oauth" },  // routed through Composio
  { id: "stripe",          label: "Stripe",         logo: "/stripe.png",       authType: "api_key", keyPlaceholder: "sk_live_... or sk_test_..." },
  { id: "supabase",        label: "Supabase",       logo: "/supabase.png",     authType: "api_key", keyPlaceholder: "Supabase service role key" },
  { id: "cloudflare",      label: "Cloudflare",     logo: "/cloudflare.png",   authType: "api_key", keyPlaceholder: "Cloudflare API token" },
  { id: "vercel",          label: "Vercel",         logo: "/vercel.png",       authType: "api_key", keyPlaceholder: "Vercel API token" },
  { id: "monday",          label: "Monday",         logo: "/monday.png",       authType: "api_key", keyPlaceholder: "Monday.com API v2 token" },
  { id: "posthog",         label: "PostHog",        logo: "/posthog.png",      authType: "api_key", keyPlaceholder: "PostHog personal API key" },
  { id: "linear",          label: "Linear",         logo: "/linear.png",       authType: "api_key", keyPlaceholder: "Linear API key" },
  { id: "asana",           label: "Asana",          logo: "/asana.png",        authType: "api_key", keyPlaceholder: "Asana personal access token" },
  { id: "atlassian",       label: "Atlassian",      logo: "/atlassian.png",    authType: "api_key", keyPlaceholder: "Atlassian API token" },
  { id: "sentry",          label: "Sentry",         logo: "/sentry.png",       authType: "api_key", keyPlaceholder: "Sentry auth token" },
];

const CANVAS_TYPES: { id: string; label: string; description: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "comparison_table", label: "Comparison Table", description: "Compare options side by side", icon: Table2 },
  { id: "kanban", label: "Kanban Board", description: "Pipeline & workflow stages", icon: Columns3 },
  { id: "score_card", label: "Score Card", description: "Health checks & metrics", icon: Gauge },
  { id: "content_calendar", label: "Content Calendar", description: "Schedule posts & content", icon: CalendarDays },
  { id: "sequence", label: "Sequence Builder", description: "Email & outreach flows", icon: Mail },
  { id: "pricing_cards", label: "Pricing Cards", description: "Pricing comparison", icon: CreditCard },
  { id: "chart", label: "Chart", description: "Line, bar, or pie charts", icon: BarChart3 },
  { id: "timeline", label: "Timeline", description: "Milestones & roadmaps", icon: Clock },
  { id: "funnel", label: "Funnel Chart", description: "Conversion & pipeline analysis", icon: Triangle },
  { id: "matrix", label: "Matrix", description: "2x2 prioritization grids", icon: Grid3X3 },
  { id: "checklist", label: "Checklist", description: "Audit & readiness checks", icon: CheckSquare },
  { id: "decision_tree", label: "Decision Tree", description: "Qualification & logic flows", icon: GitBranch },
  { id: "swot_grid", label: "SWOT Grid", description: "Strategic analysis", icon: Target },
  { id: "radar_chart", label: "Radar Chart", description: "Multi-dimension scoring", icon: Radar },
  { id: "carousel", label: "Carousel", description: "Slide decks & presentations", icon: Layers },
  { id: "metrics_dashboard", label: "Metrics Dashboard", description: "KPI dashboards & trends", icon: Activity },
  { id: "text_cards", label: "Text Cards", description: "Tips, hooks & card grids", icon: Layout },
  { id: "data_table", label: "Data Table", description: "Structured data & matrices", icon: Table2 },
  { id: "structured_doc", label: "Document", description: "Proposals & structured docs", icon: FileText },
  { id: "positioning_map", label: "Positioning Map", description: "Competitive positioning", icon: Compass },
  { id: "infographic", label: "Infographic", description: "Visual data stories", icon: PieChart },
  { id: "roi_calculator", label: "ROI Calculator", description: "Cost/benefit analysis", icon: Calculator },
];

// Pre-built canvas prompts — kept as fallback for legacy canvas types
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const CANVAS_PROMPTS: Record<string, string> = {
  comparison_table: "Compare [Option A] vs [Option B] vs [Option C] across pricing, features, and ease of use",
  kanban: "Create a kanban board for my sales pipeline with stages: Lead → Qualified → Proposal → Negotiation → Closed",
  score_card: "Build a health score card for my business across revenue, growth, retention, and team metrics",
  content_calendar: "Plan a 2-week content calendar for LinkedIn and Twitter with daily posts",
  sequence: "Build a 5-step cold outreach email sequence for reaching CTOs at Series A startups",
  pricing_cards: "Create pricing cards comparing Starter, Pro, and Enterprise tiers for a SaaS product",
  chart: "Chart my monthly revenue growth over the last 12 months",
  timeline: "Create a product launch timeline with milestones from now to Q4",
  funnel: "Build a conversion funnel from website visitors → signups → activated → paying customers",
  matrix: "Create a priority matrix for my top 8 features based on impact vs effort",
  checklist: "Build a product launch readiness checklist covering marketing, engineering, and support",
  decision_tree: "Create a lead qualification decision tree based on budget, authority, need, and timeline",
  swot_grid: "Run a SWOT analysis for my company entering the [market] space",
  radar_chart: "Score my product against 3 competitors across UX, pricing, features, support, and integrations",
};

// Icon string → Lucide component mapping for template registry icons
const TEMPLATE_ICON_MAP: Record<string, LucideIcon> = {
  mail: Mail, target: Target, columns: Columns3, swords: Swords, "shield-question": Shield,
  "file-text": FileText, users: Users, rocket: Rocket, "check-circle": CheckSquare,
  compass: Compass, "grid-3x3": Grid3X3, calendar: CalendarDays, filter: Filter,
  "layout-grid": LayoutGrid, layers: Layers, "bar-chart-2": BarChart3, anchor: Anchor,
  "message-square": MessageSquare, layout: Layout, "dollar-sign": DollarSign,
  calculator: Calculator, flame: Flame, tag: Tag, "pie-chart": PieChart,
  "trending-up": TrendingUp, presentation: Briefcase, "git-merge": GitMerge,
  "check-square": CheckSquare, grid: Grid3X3, clipboard: CheckSquare,
};

// Template categories with icons matching the agents modal design
const TEMPLATE_CATEGORIES: { id: Template["category"]; label: string; description: string; icon: LucideIcon }[] = [
  { id: "sales", label: "Sales", description: "Revenue & deals", icon: Target },
  { id: "marketing", label: "Marketing", description: "Strategy & growth", icon: Megaphone },
  { id: "content", label: "Content", description: "Visual & posts", icon: PenTool },
  { id: "financials", label: "Financials", description: "Models & metrics", icon: DollarSign },
  { id: "fundraising", label: "Fundraising", description: "Pitch & investors", icon: Rocket },
];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const STYLE_OPTIONS = [
  { id: "custom", label: "Custom" },
  { id: "normal", label: "Normal" },
  { id: "direct", label: "Direct" },
  { id: "formal", label: "Formal" },
  { id: "concise", label: "Concise" },
];

// ── Profile Settings Modal ──────────────────────────────────────────────────

function ProfileSettingsModal({ open, onClose, profile, onSaved }: {
  open: boolean;
  onClose: () => void;
  profile: Partial<Profile> | null;
  onSaved: (p: Profile) => void;
}) {
  const [activeTab, setActiveTab] = useState<"business" | "icp" | "tone" | "industry" | "strategy">("business");
  const [saving, setSaving] = useState(false);

  // ── Editable state, seeded from profile ──
  const [businessName, setBusinessName] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [competitors, setCompetitors] = useState<string[]>([]);
  const [newCompetitor, setNewCompetitor] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [companyStage, setCompanyStage] = useState("");
  const [selectedIcp, setSelectedIcp] = useState("");
  const [icpNotes, setIcpNotes] = useState("");
  const [selectedTone, setSelectedTone] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState("");
  const [selectedStrategy, setSelectedStrategy] = useState("");

  // Seed state when profile arrives or modal opens
  useEffect(() => {
    if (!profile) return;
    setBusinessName(profile.business_name || "");
    setBusinessDescription(profile.business_description || "");
    setSelectedPlatforms(profile.platforms || []);
    setCompetitors(profile.competitors || []);
    setCompanySize(profile.company_size || "");
    setCompanyStage(profile.company_stage || "");
    setSelectedIcp(profile.icp_template || "");
    setIcpNotes(profile.icp_description || "");
    setSelectedTone(profile.voice_tone || "");
    setSelectedIndustry(profile.industry || "");
    setSelectedStrategy(profile.strategy || "");
  }, [profile, open]);

  const togglePlatform = (p: string) => {
    setSelectedPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]);
  };

  const removeCompetitor = (c: string) => setCompetitors(prev => prev.filter(x => x !== c));
  const addCompetitor = () => {
    const v = newCompetitor.trim();
    if (v && !competitors.includes(v)) { setCompetitors(prev => [...prev, v]); setNewCompetitor(""); }
  };

  const currentProfile = {
    business_name: businessName,
    business_description: businessDescription,
    platforms: selectedPlatforms,
    competitors,
    company_size: companySize,
    company_stage: companyStage,
    icp_template: selectedIcp,
    icp_description: icpNotes,
    voice_tone: selectedTone,
    industry: selectedIndustry,
    strategy: selectedStrategy,
  };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const completeness = calcCompleteness(currentProfile);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ ...currentProfile, updated_at: new Date().toISOString() }),
      });
      if (res.ok) {
        const { profile: updated } = await res.json();
        onSaved(updated);
        onClose();
      }
    } finally { setSaving(false); }
  };

  if (!open) return null;

  const tabs = [
    { id: "business" as const, label: "Business", icon: Building2 },
    { id: "icp" as const, label: "ICP", icon: UserCheck },
    { id: "tone" as const, label: "Tone", icon: Megaphone },
    { id: "industry" as const, label: "Industry", icon: Briefcase },
    { id: "strategy" as const, label: "Strategy", icon: Target },
  ];

  const inputCls = "w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-sm text-white placeholder-[rgba(255,255,255,0.3)] outline-none focus:border-[rgba(255,255,255,0.3)] transition-colors";
  const labelCls = "text-xs font-medium text-[rgba(255,255,255,0.6)] mb-2 block";

  const RadioCard = ({ selected, onSelect, label, sub }: { selected: boolean; onSelect: () => void; label: string; sub?: string }) => (
    <button
      onClick={onSelect}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border text-left transition-all",
        selected ? "border-[rgba(255,255,255,0.25)] bg-[rgba(255,255,255,0.06)]" : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] hover:bg-[rgba(255,255,255,0.03)]"
      )}
    >
      <div className={cn("w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0", selected ? "border-white" : "border-[rgba(255,255,255,0.2)]")}>
        {selected && <div className="w-2 h-2 rounded-full bg-white" />}
      </div>
      <div className="flex-1 min-w-0">
        <span className={cn("text-sm font-medium block", selected ? "text-white" : "text-[rgba(255,255,255,0.7)]")}>{label}</span>
        {sub && <span className="text-xs text-[rgba(255,255,255,0.4)] block mt-0.5">{sub}</span>}
      </div>
    </button>
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-white">Ultron Profile</h2>
            <p className="text-sm text-[rgba(255,255,255,0.45)] mt-1">Configure how Ultron understands your business</p>
          </div>
          <div className="flex items-center gap-2">
          </div>
        </div>

        {/* Tab navigation */}
        <div className="flex items-center gap-1 px-6 pb-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm transition-colors",
                activeTab === tab.id ? "bg-[rgba(255,255,255,0.1)] text-white font-medium" : "text-[rgba(255,255,255,0.45)] hover:text-white hover:bg-[rgba(255,255,255,0.05)]"
              )}>
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Divider */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {activeTab === "business" && (
            <div className="space-y-5">
              <div>
                <label className={labelCls}>Business Name</label>
                <input type="text" value={businessName} onChange={e => setBusinessName(e.target.value)} className={inputCls} placeholder="Your company name" />
              </div>
              <div>
                <label className={labelCls}>Business Description</label>
                <textarea value={businessDescription} onChange={e => setBusinessDescription(e.target.value)} rows={3} className={cn(inputCls, "resize-none")} placeholder="What does your business do?" />
              </div>
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className={labelCls}>Company Size</label>
                  <div className="flex flex-wrap gap-2">
                    {COMPANY_SIZES.map(s => (
                      <button key={s.id} onClick={() => setCompanySize(s.id)} className={cn(
                        "px-3 py-2 rounded-lg text-xs border transition-all",
                        companySize === s.id ? "border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.1)] text-white font-medium" : "border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.8)]"
                      )}>{s.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Stage</label>
                  <div className="flex flex-wrap gap-2">
                    {COMPANY_STAGES.map(s => (
                      <button key={s.id} onClick={() => setCompanyStage(s.id)} className={cn(
                        "px-3 py-2 rounded-lg text-xs border transition-all",
                        companyStage === s.id ? "border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.1)] text-white font-medium" : "border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.8)]"
                      )}>{s.label}</button>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label className={labelCls}>Platforms</label>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map(p => (
                    <button key={p} onClick={() => togglePlatform(p)} className={cn(
                      "px-3.5 py-2 rounded-full text-xs border transition-all",
                      selectedPlatforms.includes(p) ? "border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.1)] text-white font-medium" : "border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.8)]"
                    )}>{p}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelCls}>Key Competitors</label>
                <div className="flex flex-wrap gap-2">
                  {competitors.map(c => (
                    <span key={c} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] text-xs text-[rgba(255,255,255,0.7)]">
                      {c}
                      <X className="w-3 h-3 text-[rgba(255,255,255,0.4)] hover:text-white cursor-pointer transition-colors" onClick={() => removeCompetitor(c)} />
                    </span>
                  ))}
                  <form onSubmit={e => { e.preventDefault(); addCompetitor(); }} className="inline-flex items-center gap-1">
                    <input
                      value={newCompetitor}
                      onChange={e => setNewCompetitor(e.target.value)}
                      placeholder="Add competitor"
                      className="w-24 px-3 py-1.5 rounded-full border border-dashed border-[rgba(255,255,255,0.15)] text-xs text-[rgba(255,255,255,0.6)] bg-transparent outline-none focus:border-[rgba(255,255,255,0.35)] placeholder-[rgba(255,255,255,0.35)] transition-colors"
                    />
                    <button type="submit" className="w-6 h-6 rounded-full flex items-center justify-center text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors" title="Add competitor">
                      <PlusCircle className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {activeTab === "icp" && (
            <div className="space-y-3">
              <p className="text-sm text-[rgba(255,255,255,0.5)] mb-5">Select a preset that best describes your ideal customer, then customize the details.</p>
              {ICPS.map(preset => (
                <RadioCard
                  key={preset.id}
                  selected={selectedIcp === preset.id}
                  onSelect={() => setSelectedIcp(preset.id)}
                  label={preset.label}
                  sub={`${preset.buyers} — ${preset.pain}`}
                />
              ))}
              <div className="mt-5 pt-5 border-t border-[rgba(255,255,255,0.08)]">
                <label className={labelCls}>Custom ICP Notes</label>
                <textarea value={icpNotes} onChange={e => setIcpNotes(e.target.value)} placeholder="Add specific details about your ideal customer..." rows={2} className={cn(inputCls, "resize-none")} />
              </div>
            </div>
          )}

          {activeTab === "tone" && (
            <div className="space-y-3">
              <p className="text-sm text-[rgba(255,255,255,0.5)] mb-5">Choose a voice that matches your brand. This affects all content Ultron generates.</p>
              <div className="grid grid-cols-2 gap-2.5">
                {TONES.map(preset => (
                  <button key={preset.id} onClick={() => setSelectedTone(preset.id)} className={cn(
                    "flex items-center gap-3 px-4 py-3.5 rounded-xl border text-left transition-all",
                    selectedTone === preset.id ? "border-[rgba(255,255,255,0.25)] bg-[rgba(255,255,255,0.06)]" : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] hover:bg-[rgba(255,255,255,0.03)]"
                  )}>
                    <div className="flex-1 min-w-0">
                      <span className={cn("text-sm font-medium block", selectedTone === preset.id ? "text-white" : "text-[rgba(255,255,255,0.7)]")}>{preset.label}</span>
                      <span className="text-xs text-[rgba(255,255,255,0.4)] block mt-0.5">{preset.sub}</span>
                    </div>
                    {selectedTone === preset.id && <Check className="w-4 h-4 text-white flex-shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTab === "industry" && (
            <div className="space-y-3">
              <p className="text-sm text-[rgba(255,255,255,0.5)] mb-5">Select your industry for specialized agent behavior and context.</p>
              <div className="grid grid-cols-2 gap-2.5">
                {INDUSTRIES.map(preset => (
                  <button key={preset.id} onClick={() => setSelectedIndustry(preset.id)} className={cn(
                    "flex flex-col items-start gap-1.5 px-4 py-3.5 rounded-xl border text-left transition-all",
                    selectedIndustry === preset.id ? "border-[rgba(255,255,255,0.25)] bg-[rgba(255,255,255,0.06)]" : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] hover:bg-[rgba(255,255,255,0.03)]"
                  )}>
                    <div className="flex items-center gap-2.5 w-full">
                      <div className={cn("w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0", selectedIndustry === preset.id ? "border-white" : "border-[rgba(255,255,255,0.2)]")}>
                        {selectedIndustry === preset.id && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                      <span className={cn("text-sm font-medium", selectedIndustry === preset.id ? "text-white" : "text-[rgba(255,255,255,0.7)]")}>{preset.label}</span>
                    </div>
                    <span className="text-xs text-[rgba(255,255,255,0.35)] pl-6">{preset.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTab === "strategy" && (
            <div className="space-y-3">
              <p className="text-sm text-[rgba(255,255,255,0.5)] mb-5">Pick a content strategy that drives your GTM motion.</p>
              {STRATEGIES.map(preset => (
                <RadioCard
                  key={preset.id}
                  selected={selectedStrategy === preset.id}
                  onSelect={() => setSelectedStrategy(preset.id)}
                  label={preset.label}
                  sub={preset.sub}
                />
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />
        <div className="flex items-center justify-end px-6 py-4">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-[rgba(255,255,255,0.6)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="px-5 py-2 rounded-lg text-sm bg-white text-[#1a1a1a] hover:bg-[rgba(255,255,255,0.9)] transition-colors font-medium disabled:opacity-50">
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Onboarding Wizard ────────────────────────────────────────────────────────

function OnboardingWizard({ open, onClose, firstName, onOpenProfile, onOpenTemplates, onOpenSlash }: {
  open: boolean;
  onClose: () => void;
  firstName: string;
  onOpenProfile: () => void;
  onOpenTemplates: () => void;
  onOpenSlash: () => void;
}) {
  const router = useRouter();
  const [dismissing, setDismissing] = useState(false);

  const handleDismiss = async () => {
    setDismissing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ onboarding_wizard_dismissed: true, updated_at: new Date().toISOString() }),
        });
      }
    } catch { /* ignore */ }
    onClose();
    setDismissing(false);
  };

  if (!open) return null;

  const sections = [
    {
      icon: User,
      title: "Complete your profile",
      subtitle: "Set me up with the right business context",
      description: "Your profile helps me understand:",
      bullets: [
        "Who you sell to",
        "What industry you operate in",
        "How you want me to sound",
        "What kind of outcomes you want me to optimize for",
      ],
      footer: "The better your profile, the better my outputs. Complete your profile before doing anything else.",
      buttonLabel: "Complete Profile",
      action: () => { onClose(); onOpenProfile(); },
    },
    {
      icon: LayoutGrid,
      title: "Use templates for instant value",
      subtitle: "Start with a template and I will do the heavy lifting",
      description: "Inside the chat box, you will find a library of pre-built templates across:",
      bullets: [
        "Marketing",
        "Sales",
        "Content",
        "Finance",
        "Fundraising",
      ],
      footer: "Choose one, and I will generate structured outputs, dashboards, and insights to help you quickly see what is missing, what can be improved, and what to do next. This is the fastest way to get a first result.",
      buttonLabel: "Browse Templates",
      action: () => { onClose(); onOpenTemplates(); },
    },
    {
      icon: Terminal,
      title: "Activate specialized agents",
      subtitle: "Use agents when you want me to execute deeper work in parallel",
      description: "If you want me to route work to specialized agents, use the / slash command in chat.",
      bullets: [
        "I will dispatch the right tasks across research, prospecting, outreach, strategy, and content",
        "Work runs in parallel instead of one step at a time",
      ],
      footer: "Use this when you want more than a simple answer. Use it when you want execution.",
      helperLine: "Best for: deeper research, multi-step tasks, prospecting, and agent workflows",
      buttonLabel: "Learn Agent Commands",
      action: () => { onClose(); onOpenSlash(); },
    },
    {
      icon: Newspaper,
      title: "Manage your content and social media",
      subtitle: "Plan, schedule, and publish across all your channels",
      description: "The Content Hub gives you a full publishing workflow:",
      bullets: [
        "Connect your social accounts (X, LinkedIn, Instagram, Facebook, TikTok, YouTube)",
        "Create and schedule posts with a visual calendar",
        "Preview how your content will look on each platform",
        "Track performance with built-in analytics",
      ],
      footer: "You can also ask me to draft posts, repurpose content across platforms, or build a content calendar for you. Everything lives in one place.",
      buttonLabel: "Go to Content Hub",
      action: () => { onClose(); router.push("/dashboard/content"); },
    },
    {
      icon: Users,
      title: "Track your leads and deals",
      subtitle: "A lightweight CRM built into your workspace",
      description: "Manage your pipeline without leaving Ultron:",
      bullets: [
        "Add and organize leads with status tracking",
        "Create deals and move them through your pipeline",
        "Log activities, tasks, and follow-ups",
        "Connect HubSpot, Apollo, or Apify for enrichment",
      ],
      footer: "You can also ask me to find leads, enrich contacts, create outreach sequences, or update your pipeline directly from chat.",
      buttonLabel: "Go to CRM",
      action: () => { onClose(); router.push("/dashboard/leads"); },
    },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="px-6 pt-6 pb-5">
          <h2 className="text-2xl font-semibold text-white mb-3">
            {firstName ? `Welcome, ${firstName}` : "Welcome"}
          </h2>
          <p className="text-sm text-[rgba(255,255,255,0.7)] leading-relaxed">
            I will point you to a couple of fast tracks to get me set up for your business regardless of your stage.
          </p>
          <p className="text-sm text-[rgba(255,255,255,0.7)] leading-relaxed mt-3">
            Start by completing your profile. The more context I have about your company, market, and goals, the better I can tailor strategy, content, outreach, and research to your exact needs.
          </p>
          <p className="text-sm text-[rgba(255,255,255,0.7)] leading-relaxed mt-3">
            You can also switch my personality and operating mode depending on what you are working on.
          </p>
        </div>

        {/* Divider */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />

        {/* Scrollable sections */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {sections.map((section, idx) => {
            const Icon = section.icon;
            return (
              <div
                key={idx}
                className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 hover:border-[rgba(255,255,255,0.15)] transition-colors"
              >
                {/* Section header */}
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-lg bg-[rgba(255,255,255,0.06)] flex items-center justify-center">
                    <Icon className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{section.title}</h3>
                    <p className="text-xs text-[rgba(255,255,255,0.6)]">{section.subtitle}</p>
                  </div>
                </div>

                {/* Description */}
                <p className="text-sm text-[rgba(255,255,255,0.7)] mb-3">{section.description}</p>

                {/* Bullets */}
                <div className="space-y-2 mb-4">
                  {section.bullets.map((bullet, i) => (
                    <div key={i} className="flex items-start gap-2.5">
                      <div className="w-1 h-1 rounded-full bg-[rgba(255,255,255,0.5)] mt-1.5 flex-shrink-0" />
                      <span className="text-sm text-white">{bullet}</span>
                    </div>
                  ))}
                </div>

                {/* Footer text */}
                <p className="text-sm text-[rgba(255,255,255,0.6)] mb-4 leading-relaxed">{section.footer}</p>

                {/* Helper line */}
                {section.helperLine && (
                  <p className="text-xs text-[rgba(255,255,255,0.5)] mb-4">{section.helperLine}</p>
                )}

                {/* Action button */}
                <button
                  onClick={section.action}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] transition-all"
                >
                  {section.buttonLabel}
                  <ArrowRight className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)]" />
                </button>
              </div>
            );
          })}

          {/* Closing line */}
          <p className="text-sm text-[rgba(255,255,255,0.7)] text-center pt-2 pb-1">
            You do not need to learn everything at once. Start with your profile and one template, and I will guide the rest from there.
          </p>
        </div>

        {/* Footer */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />
        <div className="flex items-center justify-end px-6 py-4 gap-3">
          <button
            onClick={handleDismiss}
            disabled={dismissing}
            className="px-4 py-2 rounded-lg text-sm text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors"
          >
            Don&apos;t show again
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg text-sm bg-white text-[#1a1a1a] hover:bg-[rgba(255,255,255,0.9)] transition-colors font-medium"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Upgrade Modal (shown when free users hit daily limit) ────────────────────

function UpgradeModal({ open, onClose }: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const sections = [
    {
      icon: MessageCircle,
      title: "Unlimited conversations",
      subtitle: "No daily message cap",
      description: "Chat as much as you need, whenever you need. No more waiting for tomorrow.",
      bullets: [
        "No 5-message daily limit",
        "Continue conversations without interruption",
        "Work at your pace, not ours",
      ],
    },
    {
      icon: Zap,
      title: "Specialized skills run autonomously",
      subtitle: "Research, outreach, content — executed in parallel",
      description: "I activate sub-agents that work independently on complex tasks:",
      bullets: [
        "Competitive analysis, company deep dives, market research",
        "Cold email sequences, LinkedIn posts, content creation",
        "Lead scoring, prospecting, and CRM updates",
        "Multiple skills running at the same time",
      ],
    },
    {
      icon: Brain,
      title: "I remember and learn",
      subtitle: "Full memory across every session",
      description: "I build context about your business over time. Every conversation makes the next one better.",
      bullets: [
        "Persistent memory across all sessions",
        "Your company profile shapes every output",
        "Results improve as I learn your preferences",
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="px-6 pt-6 pb-5">
          <h2 className="text-2xl font-semibold text-white mb-3">
            You&apos;ve used your 5 free messages today
          </h2>
          <p className="text-sm text-[rgba(255,255,255,0.7)] leading-relaxed">
            Upgrade to Max to keep chatting now. On Max, I don&apos;t just answer questions — I run specialized skills in parallel, save leads to your CRM, send emails, and build visual reports. All autonomously.
          </p>
        </div>

        {/* Divider */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />

        {/* Scrollable sections */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {sections.map((section, idx) => {
            const Icon = section.icon;
            return (
              <div
                key={idx}
                className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 hover:border-[rgba(255,255,255,0.15)] transition-colors"
              >
                {/* Section header */}
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-lg bg-[rgba(255,255,255,0.06)] flex items-center justify-center">
                    <Icon className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{section.title}</h3>
                    <p className="text-xs text-[rgba(255,255,255,0.6)]">{section.subtitle}</p>
                  </div>
                </div>

                {/* Description */}
                <p className="text-sm text-[rgba(255,255,255,0.7)] mb-3">{section.description}</p>

                {/* Bullets */}
                <div className="space-y-2">
                  {section.bullets.map((bullet, i) => (
                    <div key={i} className="flex items-start gap-2.5">
                      <div className="w-1 h-1 rounded-full bg-[rgba(255,255,255,0.5)] mt-1.5 flex-shrink-0" />
                      <span className="text-sm text-white">{bullet}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="border-t border-[rgba(255,255,255,0.08)]" />
        <div className="flex items-center justify-end px-6 py-4 gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors"
          >
            Maybe later
          </button>
          <button
            onClick={() => {
              onClose();
              window.dispatchEvent(new CustomEvent("ultron:open-settings-tab"));
            }}
            className="px-5 py-2 rounded-lg text-sm bg-white text-[#1a1a1a] hover:bg-[rgba(255,255,255,0.9)] transition-colors font-medium"
          >
            Upgrade to Max
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Agent definitions for "/" slash commands ─────────────────────────────────
const AGENTS: {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
  examples: string[];
  sequences?: { id: string; label: string; description: string; prompt: string }[];
}[] = [
  { id: "cortex", label: "Cortex", description: "Research & intelligence", icon: Brain, color: "#A78BFA", examples: ["Research my competitors", "Analyze market trends", "Deep dive into industry"],
    sequences: [
      { id: "competitor_analysis", label: "Competitor Deep Dive", description: "Full competitive analysis with positioning, pricing, and weaknesses", prompt: "/cortex Run a deep competitive analysis on " },
      { id: "market_research", label: "Market Intelligence Report", description: "Analyze market trends, opportunities, and threats in your space", prompt: "/cortex Research the market landscape and emerging trends for " },
      { id: "company_research", label: "Company Research & Intel", description: "Research a company's tech stack, funding, team, and pain points", prompt: "/cortex Deep research on this company before outreach: " },
      { id: "icp_analysis", label: "ICP & Buyer Persona Analysis", description: "Analyze your ideal customer profile and buying patterns", prompt: "/cortex Analyze and refine my ideal customer profile based on " },
    ],
  },
  {
    id: "specter",
    label: "Specter",
    description: "Outreach & lead generation",
    icon: Crosshair,
    color: "#60A5FA",
    examples: ["Find 10 SaaS leads in Austin", "Build a prospect list", "Enrich my contacts"],
    sequences: [
      { id: "cold_outreach", label: "Cold Outreach Campaign", description: "Research prospects and craft personalized cold email sequence", prompt: "/specter Research the prospect and craft a personalized cold outreach sequence for " },
      { id: "lead_research", label: "Lead Research & Enrichment", description: "Find and enrich decision-makers at target companies", prompt: "/specter Find and enrich decision-makers at " },
      { id: "list_building", label: "Build Prospect List", description: "Build a qualified lead list matching your ICP", prompt: "/specter Build a qualified prospect list of companies matching my ICP in " },
    ],
  },
  {
    id: "striker",
    label: "Striker",
    description: "Sales & closing",
    icon: Swords,
    color: "#F59E0B",
    examples: ["Prepare for a sales call", "Build a post-call deliverable", "Follow up after demo"],
    sequences: [
      { id: "pre_call", label: "Pre-Call Blueprint", description: "Generate lead magnet + sales blueprint for an upcoming call", prompt: "/striker Prepare a full pre-call package (lead magnet + sales blueprint) for my call with " },
      { id: "post_call", label: "Post-Call Deliverable", description: "Build the \"we already started\" package after a call", prompt: "/striker Build a post-call deliverable package for my call with " },
      { id: "follow_up", label: "Follow-Up Sequence", description: "Re-engage after a demo or discovery call", prompt: "/striker Draft a follow-up email sequence after my call with " },
      { id: "deal_review", label: "Deal Review & Pipeline", description: "Review deal health and pipeline progress", prompt: "/striker Review my pipeline and flag deals that need attention" },
    ],
  },
  { id: "pulse", label: "Pulse", description: "Content & social media", icon: Activity, color: "#34D399", examples: ["Write a LinkedIn post", "Plan a content calendar", "Draft a newsletter"],
    sequences: [
      { id: "linkedin_post", label: "LinkedIn Post", description: "Write a scroll-stopping LinkedIn post on a topic", prompt: "/pulse Write a LinkedIn post about " },
      { id: "content_calendar", label: "Content Calendar", description: "Plan a week or month of content across channels", prompt: "/pulse Create a content calendar for " },
      { id: "newsletter", label: "Newsletter Draft", description: "Draft an engaging newsletter for your audience", prompt: "/pulse Draft a newsletter about " },
      { id: "social_campaign", label: "Social Media Campaign", description: "Plan a multi-platform social campaign", prompt: "/pulse Plan a social media campaign for " },
    ],
  },
  { id: "sentinel", label: "Sentinel", description: "Infrastructure & monitoring", icon: Shield, color: "#F87171", examples: ["Audit my website", "Check SSL certificates", "Monitor uptime"],
    sequences: [
      { id: "site_audit", label: "Website Audit", description: "Run a full audit on performance, SEO, and security", prompt: "/sentinel Run a full website audit on " },
      { id: "infra_check", label: "Infrastructure Health Check", description: "Check DNS, SSL, uptime, and server configuration", prompt: "/sentinel Run an infrastructure health check for " },
      { id: "security_scan", label: "Security Assessment", description: "Identify vulnerabilities and security gaps", prompt: "/sentinel Run a security assessment on " },
      { id: "monitoring_setup", label: "Monitoring Setup", description: "Design a monitoring and alerting strategy", prompt: "/sentinel Design a monitoring setup for " },
    ],
  },
];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const DEFAULT_STATUS = "Thinking...";

const STREAMING_MESSAGES = [
  "Ultron is thinking...",
  "Processing your request...",
  "Analyzing context...",
  "Identifying the right agents...",
  "Dispatching team...",
  "Agents are on it...",
  "Running parallel execution...",
  "Connecting the dots...",
  "Pulling some strings...",
  "Assembling your answer...",
  "Almost ready...",
];

// ── Category pills for empty state (Claude-style) ────────────────────────────
const CATEGORY_PILLS: { icon: React.ComponentType<{ className?: string }>; label: string; prompt: string; suggestions: { label: string; prompt: string }[] }[] = [
  { icon: Search, label: "Research", prompt: "Research ", suggestions: [
    { label: "Research competitors in my industry", prompt: "Research my top competitors. Identify their positioning, pricing models, key differentiators, recent funding, and any weaknesses I can exploit. Present findings in a comparison table." },
    { label: "Find market trends for my niche", prompt: "Analyze current market trends in my industry. Include emerging technologies, shifting buyer behaviors, regulatory changes, and growth opportunities I should capitalize on. Back it up with data." },
    { label: "Analyze a company before outreach", prompt: "I want to research a specific company before reaching out. Help me find their tech stack, recent news, hiring patterns, leadership changes, and potential pain points so I can personalize my approach." },
    { label: "Research buying signals for my ICP", prompt: "Identify the top buying signals that indicate my ideal customer is ready to purchase. Include digital signals (job postings, tech adoption, funding rounds) and behavioral signals (content engagement, event attendance)." },
    { label: "Find industry reports and data", prompt: "Find the most relevant and recent industry reports, market research, and data sources for my niche. Summarize key takeaways and link to sources I can reference in my content and sales conversations." },
  ]},
  { icon: Crosshair, label: "Prospect", prompt: "Find leads ", suggestions: [
    { label: "Find decision-makers at target companies", prompt: "Help me identify the right decision-makers and stakeholders at my target companies. I need names, titles, LinkedIn profiles, and the best channels to reach them based on my ICP." },
    { label: "Build a lead list for my ICP", prompt: "Build a qualified lead list of 20 companies that match my ideal customer profile. For each, include company name, industry, size, key contact, and why they're a good fit." },
    { label: "Identify high-intent prospects", prompt: "Analyze signals to find prospects that are most likely to buy right now. Look for companies showing intent through hiring, tech changes, funding events, or content engagement patterns." },
    { label: "Find companies hiring for roles I sell to", prompt: "Find companies actively hiring for roles related to my product or service. These hiring signals indicate budget allocation and pain points I can address. List companies with job posting details." },
    { label: "Score and prioritize my existing leads", prompt: "Help me score and prioritize my current leads based on fit, intent, and engagement. Create a tiered ranking system so I know exactly who to focus on first and why." },
  ]},
  { icon: Mail, label: "Outreach", prompt: "Draft an outreach sequence ", suggestions: [
    { label: "Write a cold email sequence", prompt: "Write a 3-step cold email sequence for my ICP. Each email should be under 120 words, personalized, and focused on a specific pain point. Include subject lines with high open-rate potential." },
    { label: "Create a LinkedIn connection message", prompt: "Draft 3 LinkedIn connection request messages and follow-up sequences. Keep them conversational, non-salesy, and focused on starting a genuine dialogue. Include variations for different buyer personas." },
    { label: "Draft a follow-up after no response", prompt: "Write 3 creative follow-up emails for prospects who haven't responded. Each should take a different angle — add value, create urgency, or try a pattern interrupt. Keep them short and human." },
    { label: "Write a re-engagement email for cold leads", prompt: "Create a re-engagement email sequence for leads that went cold. Use a mix of value-add content, new developments, and soft CTAs to restart the conversation without being pushy." },
    { label: "Create a multi-channel outreach cadence", prompt: "Design a 2-week multi-channel outreach cadence combining email, LinkedIn, and phone. Map out the exact sequence, timing, and messaging for each touchpoint with my ICP in mind." },
  ]},
  { icon: Activity, label: "Content", prompt: "Write a LinkedIn post ", suggestions: [
    { label: "Write a thought leadership post", prompt: "Write a LinkedIn post that positions me as a thought leader in my space. Pick a contrarian take or insight from my industry and craft it into an engaging, scroll-stopping post with a strong hook." },
    { label: "Create a content calendar for this month", prompt: "Build a 4-week content calendar for my brand. Include post topics, formats (carousel, text, video), target audience for each, and key CTAs. Align everything with my business goals and ICP." },
    { label: "Draft a case study from a recent win", prompt: "Help me write a compelling case study. Structure it as: challenge the client faced, solution we provided, specific results with numbers, and a quotable takeaway. Make it concise enough for LinkedIn and detailed enough for the website." },
    { label: "Write an engaging newsletter intro", prompt: "Draft 3 newsletter intro variations for my next send. Each should hook the reader in the first line, preview the value inside, and feel personal — not corporate. Match my brand voice." },
    { label: "Create a carousel post outline", prompt: "Outline a 10-slide LinkedIn carousel on a topic relevant to my ICP. Include the hook slide, key points per slide, and a strong CTA on the final slide. Make it educational and shareable." },
  ]},
  { icon: Target, label: "Strategize", prompt: "Help me build a strategy ", suggestions: [
    { label: "Build a go-to-market strategy", prompt: "Help me build a comprehensive go-to-market strategy. Cover target market definition, positioning, channel strategy, pricing approach, launch timeline, and key metrics to track. Be specific to my business context." },
    { label: "Create a quarterly sales plan", prompt: "Create a detailed 90-day sales plan with weekly milestones. Include pipeline targets, outreach volume, conversion benchmarks, and specific actions I need to take each week to hit my revenue goal." },
    { label: "Design my ideal customer profile", prompt: "Help me define and refine my ideal customer profile from scratch. Walk me through firmographics, demographics, psychographics, buying triggers, objections, and the channels where they spend time." },
    { label: "Plan a product launch campaign", prompt: "Design a product launch campaign plan covering pre-launch buzz, launch day execution, and post-launch follow-up. Include email sequences, social content, partner activations, and PR angles." },
    { label: "Develop a competitive positioning strategy", prompt: "Help me craft a competitive positioning strategy. Analyze where I sit vs. competitors, identify my unique wedge, and create messaging frameworks that highlight my advantages for each buyer persona." },
  ]},
];

// ── Markdown renderer for assistant messages ────────────────────────────────


// ── Agent execution plan (minimal, Claude Code style) ────────────────────────

const AGENT_NAMES = ["Cortex", "Specter", "Striker", "Pulse", "Sentinel"];

function isExecutionPlan(content: string): boolean {
  const agentCount = AGENT_NAMES.filter((name) => content.includes(name)).length;
  // Either 2+ agents mentioned (elaborated plans) OR 1 agent + upgrade CTA (truncated plans)
  if (agentCount >= 2) return true;
  if (agentCount >= 1 && content.includes("Upgrade to Max")) return true;
  return false;
}

interface AgentStep {
  agent: string;
  summary: string;
  detail: string;
}

function parseAgentSteps(content: string): { intro: string; steps: AgentStep[]; expectedOutput: string } {
  const lines = content.split("\n");
  const steps: AgentStep[] = [];
  let intro = "";
  let expectedOutput = "";
  let phase: "intro" | "steps" | "output" | "done" = "intro";

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const agentMatch = AGENT_NAMES.find((name) =>
      trimmed.startsWith(name + " ") || trimmed.startsWith("**" + name + "**")
    );

    if (agentMatch) {
      phase = "steps";
      const raw = trimmed
        .replace(new RegExp(`^\\*\\*${agentMatch}\\*\\*\\s*`), "")
        .replace(new RegExp(`^${agentMatch}\\s*`), "")
        .replace(/^would\s+/i, "");
      // First sentence fragment = summary, rest = detail
      const firstDot = raw.indexOf(". ");
      const summary = firstDot > 0 ? raw.slice(0, firstDot + 1) : raw;
      const detail = firstDot > 0 ? raw.slice(firstDot + 2) : "";
      steps.push({ agent: agentMatch, summary, detail });
      continue;
    }

    if (trimmed.toLowerCase().startsWith("expected output")) {
      phase = "output";
      expectedOutput = trimmed.replace(/^[Ee]xpected output:?\s*/, "");
      continue;
    }

    if (trimmed.includes("Upgrade to Max")) {
      phase = "done";
      continue;
    }

    if (phase === "intro") {
      intro += (intro ? " " : "") + trimmed;
    } else if (phase === "steps" && steps.length > 0) {
      steps[steps.length - 1].detail += (steps[steps.length - 1].detail ? " " : "") + trimmed;
    } else if (phase === "output") {
      expectedOutput += " " + trimmed;
    }
  }

  return { intro, steps, expectedOutput };
}

/** Structured plan view — used for both compact (level 1) and detailed (level 2) */
function ExecutionPlanSteps({
  content,
  isStreaming,
  showElaborate,
  onElaborate,
  userPlan,
  onApprove,
}: {
  content: string;
  isStreaming?: boolean;
  showElaborate: boolean;
  onElaborate?: () => void;
  userPlan?: "free" | "max";
  onApprove?: () => void;
}) {
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set());
  const { intro, steps, expectedOutput } = parseAgentSteps(content);

  function toggleStep(idx: number) {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  // Strip "Upgrade to Max..." line from content before rendering as markdown fallback
  const contentWithoutCTA = content.replace(/^.*Upgrade to Max.*$/gm, "").trim();

  return (
    <div className="text-sm leading-relaxed">
      {steps.length > 0 ? (
        <>
          {/* Intro text */}
          {intro && (
            <p className="text-[rgba(255,255,255,0.7)] mb-3">{intro}</p>
          )}

          {/* Agent steps — minimal collapsible lines */}
          <div className="space-y-0.5 mb-3">
            {steps.map((step, idx) => {
              const isExpanded = expandedSteps.has(idx);
              return (
                <div key={idx}>
                  <button
                    onClick={() => toggleStep(idx)}
                    className="flex items-start gap-2 w-full text-left py-1 group"
                  >
                    <ChevronRight
                      className={cn(
                        "w-3 h-3 text-[rgba(255,255,255,0.2)] mt-0.5 flex-shrink-0 transition-transform duration-150",
                        isExpanded && "rotate-90"
                      )}
                    />
                    <span className="text-xs text-[rgba(255,255,255,0.45)] group-hover:text-[rgba(255,255,255,0.65)] transition-colors">
                      <span className="text-[rgba(255,255,255,0.55)]">{step.agent}</span>
                      {" — "}
                      {step.summary}
                    </span>
                  </button>
                  {isExpanded && step.detail && (
                    <div className="pl-5 pb-1">
                      <p className="text-[11px] text-[rgba(255,255,255,0.3)] leading-relaxed">{step.detail}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Expected output */}
          {expectedOutput && (
            <p className="text-[11px] text-[rgba(255,255,255,0.3)] mb-3">{expectedOutput}</p>
          )}
        </>
      ) : (
        /* Fallback: parser couldn't extract steps (elaborate response with headings/bullets).
           Render as markdown but still show action links below. */
        <div className="text-[rgba(255,255,255,0.9)] mb-3">
          <MarkdownContent content={contentWithoutCTA} />
        </div>
      )}

      {/* Streaming cursor */}
      {isStreaming && (
        <span className="inline-flex items-center gap-2 mb-3">
          <span className="text-xs animate-pulse text-[#DA4E24]">Processing...</span>
        </span>
      )}

      {/* Action links — only show when not streaming */}
      {!isStreaming && (
        <>
          <div className="flex items-center gap-4 mb-2">
            {userPlan === "max" && onApprove ? (
              <button
                onClick={onApprove}
                className="text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors inline-flex items-center gap-1 font-medium"
              >
                Approve & Run <ArrowRight className="w-3 h-3" />
              </button>
            ) : (
              <button
                onClick={() => window.dispatchEvent(new CustomEvent("ultron:open-settings-tab"))}
                className="text-xs text-white hover:text-[rgba(255,255,255,0.7)] transition-colors inline-flex items-center gap-1 font-medium"
              >
                Upgrade to Max <ArrowRight className="w-3 h-3" />
              </button>
            )}
            {showElaborate && onElaborate && (
              <button
                onClick={onElaborate}
                className="text-xs text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.6)] transition-colors inline-flex items-center gap-1"
              >
                Show me more detail <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <p className="text-[11px] text-[rgba(255,255,255,0.2)]">
            Or keep chatting — ask me anything about your strategy
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Wrapper for execution plan messages.
 * - planLevel tracks how many plan renders have happened in the conversation.
 * - Level 1 (first plan): shows "Show me more detail" + "Upgrade to Max"
 * - Level 2+ (elaborated plan): only shows "Upgrade to Max" + keep chatting
 *
 * NOTE: auto-trigger via isExecutionPlan() was removed — this component is
 * dormant. Kept for possible re-wiring via an explicit marker (e.g. Sonnet
 * writes <!--plan-->) rather than the old name-count heuristic that spilled
 * onto any message mentioning 2+ agent names.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function ExecutionPlanMessage({
  content,
  isStreaming,
  planLevel,
  onElaborate,
  userPlan,
  onApprove,
}: {
  content: string;
  isStreaming?: boolean;
  planLevel: number;
  onElaborate: () => void;
  userPlan?: "free" | "max";
  onApprove?: () => void;
}) {
  // Level 1 = first plan, show elaborate button. Level 2+ = no elaborate button.
  const showElaborate = planLevel <= 1;

  return (
    <ExecutionPlanSteps
      content={content}
      isStreaming={isStreaming}
      showElaborate={showElaborate}
      onElaborate={onElaborate}
      userPlan={userPlan}
      onApprove={onApprove}
    />
  );
}

// ── Canvas-aware assistant message renderer ─────────────────────────────────

interface CanvasBlockData {
  type: string;
  title?: string;
  data: Record<string, unknown>;
}


interface ParseResult {
  text: string;
  blocks: CanvasBlockData[];
  streamingRawJson: string | null;
}

// ── Quick Reply Chips ──────────────────────────────────────────
// Ultron can include quick replies in messages using:
//   <!--quick-replies:["Option A","Option B","Option C"]-->
//   <!--multi-select:["Option A","Option B","Option C"]-->
// Multiple chip sets can appear in one message (for batched questions).

interface QuickReplyData {
  options: string[];
  multi: boolean;
}

function parseQuickReplies(content: string): { text: string; quickReplies: QuickReplyData[] } {
  const replies: QuickReplyData[] = [];
  let text = content;

  // Match all single-select quick replies
  const singleRegex = /<!--quick-replies:([\s\S]*?)-->/g;
  let match;
  while ((match = singleRegex.exec(content)) !== null) {
    try {
      const options = JSON.parse(match[1]);
      if (Array.isArray(options) && options.length > 0) {
        replies.push({ options, multi: false });
      }
    } catch { /* invalid JSON */ }
    text = text.replace(match[0], "");
  }

  // Match all multi-select quick replies
  const multiRegex = /<!--multi-select:([\s\S]*?)-->/g;
  while ((match = multiRegex.exec(content)) !== null) {
    try {
      const options = JSON.parse(match[1]);
      if (Array.isArray(options) && options.length > 0) {
        replies.push({ options, multi: true });
      }
    } catch { /* invalid JSON */ }
    text = text.replace(match[0], "");
  }

  return { text: text.trim(), quickReplies: replies };
}

// Authoritative list of canvas types Ultron emits. Kept in sync with
// src/lib/canvas-schemas.ts. Only JSON whose root `type` matches one of these
// is treated as canvas payload; prevents arbitrary JSON (subagent outputs,
// code examples, etc.) from locking the UI into "Building Canvas..." forever.
const KNOWN_CANVAS_TYPES = new Set([
  "comparison_table", "kanban", "score_card", "content_calendar",
  "sequence", "email_sequence", "pricing_cards", "chart", "timeline",
  "funnel", "matrix", "checklist", "decision_tree", "swot_grid",
  "radar_chart", "carousel", "metrics_dashboard", "text_cards",
  "data_table", "structured_doc", "positioning_map", "infographic",
  "roi_calculator", "lead_magnet", "sales_blueprint", "post_call_blueprint",
]);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function parseCanvasFromContent(content: string): ParseResult {
  const blocks: CanvasBlockData[] = [];
  let textContent = content;
  let streamingRawJson: string | null = null;

  // Try: content has a complete code fence with JSON canvas
  const fenceRegex = /```json\s*\n?([\s\S]*?)```/g;
  let match;
  while ((match = fenceRegex.exec(content)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item.type && item.data && KNOWN_CANVAS_TYPES.has(item.type)) blocks.push(item);
        }
      } else if (parsed.type && parsed.data && KNOWN_CANVAS_TYPES.has(parsed.type)) {
        blocks.push(parsed);
      }
    } catch { /* not valid JSON, skip */ }
  }

  // If we found complete canvas blocks, strip the code fences from displayed text
  if (blocks.length > 0) {
    textContent = content.replace(/```json\s*\n?[\s\S]*?```/g, "").trim();
  }

  // Check for incomplete/streaming code fence (no closing ```).
  // STRICT: only trigger on JSON whose FIRST field is a real canvas `type`.
  // The old loose check (any "type":) used to fire on subagent JSON outputs
  // that happened to contain a "type" field somewhere, getting stuck on
  // "Building Canvas…" forever.
  if (blocks.length === 0) {
    const incompleteMatch = content.match(/```json\s*\n?([\s\S]*)$/);
    if (incompleteMatch) {
      const partial = incompleteMatch[1];
      const rootTypeMatch = partial.match(/^\s*\{\s*"type"\s*:\s*"([^"]+)"/);
      if (rootTypeMatch && KNOWN_CANVAS_TYPES.has(rootTypeMatch[1])) {
        streamingRawJson = partial;
        textContent = content.slice(0, incompleteMatch.index).trim();
      }
    }
  }

  // Try: entire content is JSON
  if (blocks.length === 0 && !streamingRawJson) {
    try {
      const parsed = JSON.parse(content.trim());
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item.type && item.data && KNOWN_CANVAS_TYPES.has(item.type)) blocks.push(item);
        }
      } else if (parsed.type && parsed.data && KNOWN_CANVAS_TYPES.has(parsed.type)) {
        blocks.push(parsed);
      }
      if (blocks.length > 0) textContent = "";
    } catch { /* not JSON */ }
  }

  return { text: textContent, blocks, streamingRawJson };
}

// ── Main component ──────────────────────────────────────────────────────────

export default function ChatInterface({
  conversationId,
  department,
  onConversationCreated,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onAgentDispatched,
  onEmptyStateChange,
}: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lowBalance, setLowBalance] = useState(false);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const [userPlan, setUserPlan] = useState<"free" | "max">("free");
  const [dailyLimitReached, setDailyLimitReached] = useState(false);
  const [creditsExhausted, setCreditsExhausted] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  // Track the ID of the currently-streaming assistant message
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  // UI-only selectors (not wired to backend)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [selectedModels, setSelectedModels] = useState<Set<string>>(new Set(["sonnet4"]));
  const [modelOpen, setModelOpen] = useState(false);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [selectedIntegrations, setSelectedIntegrations] = useState<Set<string>>(new Set());
  /** Set of provider IDs that the user has connected (from integrations table) */
  const [connectedIntegrations, setConnectedIntegrations] = useState<Set<string>>(() => {
    // Pre-populate from localStorage so GitHub shows immediately on page load
    if (typeof window === "undefined") return new Set<string>();
    try {
      const stored = localStorage.getItem("ultron:connected-integrations");
      return stored ? new Set<string>(JSON.parse(stored)) : new Set<string>();
    } catch { return new Set<string>(); }
  });
  /** GitHub repos for the connected account */
  const [githubRepos, setGithubRepos] = useState<Array<{ full_name: string; default_branch: string; private: boolean }>>([]);
  const [selectedRepo, setSelectedRepo] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try { return localStorage.getItem("ultron:selected-repo") || null; } catch { return null; }
  });
  const [selectedBranch, setSelectedBranch] = useState<string | null>(null);
  const [branchPickerRepo, setBranchPickerRepo] = useState<string | null>(null);
  const [repoBranches, setRepoBranches] = useState<string[]>([]);
  const [branchSearch, setBranchSearch] = useState("");
  const [repoPickerOpen, setRepoPickerOpen] = useState(false);
  const [repoSearch, setRepoSearch] = useState("");
  const [createPrOpen, setCreatePrOpen] = useState(false);
  // Persist selected repo across sessions
  useEffect(() => {
    try {
      if (selectedRepo) localStorage.setItem("ultron:selected-repo", selectedRepo);
      else localStorage.removeItem("ultron:selected-repo");
    } catch { /* ignore */ }
  }, [selectedRepo]);

  // Persist connected integrations so GitHub shows immediately on next load
  useEffect(() => {
    try {
      const toStore = Array.from(connectedIntegrations).filter(id => id !== "none");
      localStorage.setItem("ultron:connected-integrations", JSON.stringify(toStore));
    } catch { /* ignore */ }
  }, [connectedIntegrations]);
  /** Active branch created by sandbox for current task — persisted to localStorage */
  const [activeBranch, setActiveBranch] = useState<{ branch: string; baseBranch: string; repo: string } | null>(() => {
    if (typeof window === "undefined") return null;
    try { const s = localStorage.getItem("ultron:active-branch"); return s ? JSON.parse(s) : null; } catch { return null; }
  });
  const [diffStats, setDiffStats] = useState<{ added: number; removed: number } | null>(() => {
    if (typeof window === "undefined") return null;
    try { const s = localStorage.getItem("ultron:diff-stats"); return s ? JSON.parse(s) : null; } catch { return null; }
  });
  useEffect(() => {
    try {
      if (activeBranch) localStorage.setItem("ultron:active-branch", JSON.stringify(activeBranch));
      else localStorage.removeItem("ultron:active-branch");
    } catch { /* ignore */ }
  }, [activeBranch]);
  useEffect(() => {
    try {
      if (diffStats) localStorage.setItem("ultron:diff-stats", JSON.stringify(diffStats));
      else localStorage.removeItem("ultron:diff-stats");
    } catch { /* ignore */ }
  }, [diffStats]);
  /** Preview URL for Builder View iframe — state kept for potential future use */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [sandboxPreviewUrl, setSandboxPreviewUrl] = useState<string | null>(null);
  /** API key connect modal */
  const [connectModal, setConnectModal] = useState<{ provider: string; label: string } | null>(null);
  const [connectApiKey, setConnectApiKey] = useState("");
  const [connectLoading, setConnectLoading] = useState(false);
  const [connectError, setConnectError] = useState("");
  /** Tracks which OAuth provider is currently initiating connection.
   *  Set IMMEDIATELY on click → button shows a spinner and ignores repeat clicks
   *  while the server round-trip to Composio is in flight. Cleared on error;
   *  on success, window.location.href navigates away so no cleanup needed. */
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null);
  /** Tool context menu (right-click on connected tool) */
  const [toolContextMenu, setToolContextMenu] = useState<string | null>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [activePill, setActivePill] = useState<string | null>(null);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [showAssessment, setShowAssessment] = useState(false);
  const [usedChipMsgIds, setUsedChipMsgIds] = useState<Set<string>>(new Set());
  const [multiSelections, setMultiSelections] = useState<Set<string>>(new Set());
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [styleSubOpen, setStyleSubOpen] = useState(false);
  const [selectedCanvas, setSelectedCanvas] = useState<string | null>(null);
  const [selectedTemplateName, setSelectedTemplateName] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [selectedTemplateData, setSelectedTemplateData] = useState<Record<string, any> | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<Template["category"]>("sales");
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [selectedStyle, setSelectedStyle] = useState("custom");
  // Template variable picker state
  const [pickerVars, setPickerVars] = useState<TemplateVariable[]>([]);
  const [pickerTemplate, setPickerTemplate] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [webSearchOn] = useState(true);
  // Memory & Leads attachment panels
  const [memoryPanelOpen, setMemoryPanelOpen] = useState(false);
  const [leadsPanelOpen, setLeadsPanelOpen] = useState(false);
  const [contentPanelOpen, setContentPanelOpen] = useState(false);
  const [selectedMemories, setSelectedMemories] = useState<MemoryItem[]>([]);
  const [selectedLeads, setSelectedLeads] = useState<Lead[]>([]);
  const [selectedContentPosts, setSelectedContentPosts] = useState<Array<{ id: string; plain_text: string; status: string; platforms: string[]; scheduled_at: string | null }>>([]);
  const [attachedFiles, setAttachedFiles] = useState<Array<{
    id: string;
    name: string;
    type: string;
    mediaType: string;
    data?: string;
    textContent?: string;
    size: number;
    preview?: string;
    // Brain ingestion state (set when saveToBrain === true)
    brainFileId?: string | null;
    brainStatus?: "idle" | "saving" | "saved" | "duplicate" | "skipped" | "error";
    brainError?: string;
  }>>([]);
  // Session-level toggle: save dropped files to Brain. Default true.
  // Not persisted — resets every page load so "just for this message" is easy.
  const [saveToBrain, setSaveToBrain] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [memoryItems, setMemoryItems] = useState<MemoryItem[]>([]);
  const [leadsItems, setLeadsItems] = useState<Lead[]>([]);
  const [memorySearch, setMemorySearch] = useState("");
  const [leadsSearch, setLeadsSearch] = useState("");
  const [contentSearch, setContentSearch] = useState("");
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentItems, setContentItems] = useState<Array<{ id: string; plain_text: string; status: string; platforms: string[]; scheduled_at: string | null; tags: string[]; created_at: string }>>([]);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [thinkingIndex, setThinkingIndex] = useState(0);
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  // Pinned messages (saved to memory)
  const [pinnedMessageIds, setPinnedMessageIds] = useState<Set<string>>(new Set());
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [pinningId, setPinningId] = useState<string | null>(null);

  // Deals attachment panel (removed — now in sidebar Deals tab)
  // Profile modal & context bar
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileContextExpanded, setProfileContextExpanded] = useState(false);
  const [profileData, setProfileData] = useState<Profile | null>(null);
  // Onboarding wizard state
  const [onboardingWizardOpen, setOnboardingWizardOpen] = useState(false);
  // Chat tool events (for sidebar activity panel)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [chatToolEvents, setChatToolEvents] = useState<ToolEvent[]>([]);
  // Slash command state
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashFilter, setSlashFilter] = useState("");
  const [slashSelectedIdx, setSlashSelectedIdx] = useState(0);
  const [slashSubMenu, setSlashSubMenu] = useState<string | null>(null);
  // Session header state
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [sessionTitle, setSessionTitle] = useState<string | null>(null);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [editingSessionTitle, setEditingSessionTitle] = useState(false);
  const [editSessionValue, setEditSessionValue] = useState("");
  // Sessions modal state
  const [sessionsModalOpen, setSessionsModalOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [sessionsList, setSessionsList] = useState<{id: string; title: string | null; updated_at: string}[]>([]);
  // Session tabs state — max 4 open tabs
  const [openTabs, setOpenTabs] = useState<{id: string; title: string | null}[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  // Legacy ref — kept for handleSubmit reset; now aliased to scrollLockedRef below
  const abortControllerRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const canvasBtnRef = useRef<HTMLDivElement>(null);
  const assessmentRef = useRef<HTMLDivElement>(null);
  const memoryPanelRef = useRef<HTMLDivElement>(null);
  const leadsPanelRef = useRef<HTMLDivElement>(null);
  const contentPanelRef = useRef<HTMLDivElement>(null);
  const sessionMenuRef = useRef<HTMLDivElement>(null);
  const sessionsModalRef = useRef<HTMLDivElement>(null);
  const copilotRef = useRef<HTMLDivElement>(null);
  const copilotQuickRef = useRef(false);
  const sessionsButtonRef = useRef<HTMLDivElement>(null);
  const pendingToolEventsRef = useRef<ToolEvent[]>([]);
  // Track conversation ID across concurrent messages — the prop updates async,
  // but we need the ID immediately when a new conversation is created mid-stream.
  const effectiveConversationIdRef = useRef<string | null>(conversationId);
  // Skip DB message reload when we just created this conversation ourselves
  const skipNextLoadRef = useRef(false);

  // Initialize template registry once on mount
  useEffect(() => { initializeTemplateRegistry(); }, []);

  // Re-fetch connected integrations (e.g. after user disconnects on integrations page)
  const refreshIntegrations = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch("/api/integrations/list", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      const connected = new Set<string>();
      // Always-available integrations (no auth needed)
      for (const integ of INTEGRATIONS) {
        if (integ.authType === "none") connected.add(integ.id);
      }
      // User-connected integrations from DB
      for (const integ of json.integrations || []) {
        if (integ.status === "active") connected.add(integ.provider);
      }
      setConnectedIntegrations(connected);
      // Auto-select all connected integrations (no-auth + active OAuth/API key)
      setSelectedIntegrations(prev => {
        const next = new Set(prev);
        connected.forEach(id => next.add(id));
        return next;
      });
    } catch { /* silent */ }
  }, []);

  // Fetch connected integrations on mount and re-fetch when window regains focus.
  // Also listen for auth state changes so integrations load even if getSession()
  // returns null on the first tick (race between React mount and cookie restore).
  useEffect(() => {
    refreshIntegrations();
    window.addEventListener("focus", refreshIntegrations);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        refreshIntegrations();
      }
    });
    return () => {
      window.removeEventListener("focus", refreshIntegrations);
      subscription.unsubscribe();
    };
  }, [refreshIntegrations]);

  // Fetch GitHub repos when GitHub is connected
  useEffect(() => {
    if (!connectedIntegrations.has("github")) { setGithubRepos([]); return; }
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch("/api/integrations/github/repos", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) return;
        const json = await res.json();
        setGithubRepos(json.repos || []);
      } catch { /* silent */ }
    })();
  }, [connectedIntegrations]);

  // Listen for sessions data
  useEffect(() => {
    function onChatSessions(e: Event) {
      const { conversations } = (e as CustomEvent).detail;
      setSessionsList(conversations || []);
    }
    window.addEventListener("ultron:chat-sessions", onChatSessions);
    return () => window.removeEventListener("ultron:chat-sessions", onChatSessions);
  }, []);

  // Supabase Realtime — notify when a fundraising job completes or fails
  useEffect(() => {
    const handleJobUpdate = (payload: { new: Record<string, unknown> }) => {
      const job = payload.new;
      const sources = Array.isArray(job.sources) ? job.sources : [];
      const isEmailJob = sources.includes('email') && sources.length === 1;

      let summary: string;
      if (job.status === 'failed') {
        if (job.error === 'li_at_expired') {
          summary = [
            `🔑 **LinkedIn session expired**`,
            `Your \`li_at\` cookie has expired. To refresh it:`,
            `1. Go to **linkedin.com** and make sure you're logged in\n2. Open DevTools (F12) → Application → Cookies → **www.linkedin.com**\n3. Copy the **\`li_at\`** value\n4. Tell me: **"save my LinkedIn cookie: [paste value here]"**`,
          ].join('\n\n');
        } else {
          summary = isEmailJob
            ? `❌ **Email enrichment failed**\n\n${String(job.error ?? 'Unknown error')}`
            : `❌ **Fundraising pipeline failed**\n\n${String(job.error ?? 'Unknown error')}`;
        }
      } else {
        summary = isEmailJob
          ? [
              `✅ **Email enrichment complete!**`,
              `Emails found: **${job.leads_enrolled ?? 0}** out of **${job.leads_pulled ?? 0}** leads processed.`,
              `Updated leads are now in your CRM with email addresses and verification status.`,
            ].join('\n\n')
          : [
              `✅ **Fundraising pipeline complete!**`,
              `Leads pulled: **${job.leads_pulled ?? 0}** · Scored: **${job.leads_scored ?? 0}** · Enrolled: **${job.leads_enrolled ?? 0}**`,
              `The leads are now in your CRM. You can review them in the Leads panel or ask me to filter by tier.`,
            ].join('\n\n');
      }

      const convId = effectiveConversationIdRef.current;
      const msg: ChatMessage = {
        id: `fundraising-done-${String(job.id ?? Date.now())}`,
        role: 'assistant',
        content: summary,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, msg]);
      if (convId) {
        supabase.from('messages').insert({
          conversation_id: convId,
          role: 'assistant',
          content: summary,
        }).then(() => {/* fire-and-forget */});
      }
    };

    const channel = supabase
      .channel('fundraising-jobs-notify')
      .on(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        'postgres_changes' as any,
        { event: 'UPDATE', schema: 'public', table: 'fundraising_jobs', filter: 'status=eq.completed' },
        handleJobUpdate,
      )
      .on(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        'postgres_changes' as any,
        { event: 'UPDATE', schema: 'public', table: 'fundraising_jobs', filter: 'status=eq.failed' },
        handleJobUpdate,
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // scrollLockedRef = true means "user has scrolled up, do NOT auto-scroll"
  // It gets set when the user scrolls up during streaming, and only clears when:
  //  - user manually scrolls back near the bottom, OR
  //  - user sends a new message
  const scrollLockedRef = useRef(false);
  const isAutoScrollingRef = useRef(false);

  const scrollToBottom = useCallback((force?: boolean) => {
    if (!force && scrollLockedRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    isAutoScrollingRef.current = true;
    el.scrollTop = el.scrollHeight;
    // Use two rAFs to ensure the scroll event has fully processed
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { isAutoScrollingRef.current = false; });
    });
  }, []);

  // Auto-scroll when messages change (only if not locked)
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // NOTE: We intentionally do NOT reset scrollLockedRef when streaming ends.
  // The lock is only cleared when:
  //  1) The user scrolls back near the bottom (handled in the scroll listener below)
  //  2) The user sends a new message (handled in sendMessage)
  // This prevents the chat from jumping to the bottom after streaming finishes
  // when the user had deliberately scrolled up to read earlier content.

  // Detect user scrolling up — lock auto-scroll; unlock when near bottom
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    let lastScrollTop = el.scrollTop;
    const onScroll = () => {
      // Ignore scroll events caused by our programmatic scrollToBottom
      if (isAutoScrollingRef.current) {
        lastScrollTop = el.scrollTop;
        return;
      }
      const scrollingUp = el.scrollTop < lastScrollTop;
      lastScrollTop = el.scrollTop;
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

      if (scrollingUp && distFromBottom > 100) {
        // User is scrolling up — lock
        scrollLockedRef.current = true;
      } else if (distFromBottom < 30) {
        // User scrolled back to bottom — unlock
        scrollLockedRef.current = false;
      }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Prevent browser from freezing the SSE connection when tab is hidden.
  // We use a Web Lock to signal the browser that we have important work running.
  // This prevents Chrome from freezing the page in the background.
  useEffect(() => {
    if (!streaming) return;
    // navigator.locks is available in all modern browsers
    if (!navigator.locks) return;
    const ac = new AbortController();
    // Acquiring a lock tells the browser "don't freeze this tab"
    navigator.locks.request(
      `ultron-streaming-${Date.now()}`,
      { signal: ac.signal },
      () => new Promise<void>((resolve) => {
        // Hold the lock until streaming ends (cleanup runs)
        ac.signal.addEventListener("abort", () => resolve());
      })
    ).catch(() => { /* lock request aborted — expected on cleanup */ });
    return () => ac.abort();
  }, [streaming]);

  // Listen for banner "Complete your profile" click
  useEffect(() => {
    const handler = () => setProfileModalOpen(true);
    window.addEventListener("open-profile-modal", handler);
    return () => window.removeEventListener("open-profile-modal", handler);
  }, []);

  // Load profile on mount
  useEffect(() => {
    async function loadProfile() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch("/api/profile", { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (res.ok) { const { profile } = await res.json(); setProfileData(profile); }
    }
    loadProfile();
  }, []);

  useEffect(() => {
    // Keep ref in sync with prop
    effectiveConversationIdRef.current = conversationId;
  }, [conversationId]);

  useEffect(() => {
    // Clear deliverables and tool events when conversation changes
    window.dispatchEvent(new CustomEvent("ultron:clear-deliverables"));
    setChatToolEvents([]);

    if (!conversationId) {
      setMessages([]);
      setSessionTitle(null);
      return;
    }

    // If we just created this conversation ourselves, the messages are already
    // in local state — skip the DB reload to avoid wiping optimistic messages.
    if (skipNextLoadRef.current) {
      skipNextLoadRef.current = false;
      // Still sync tabs and title
      supabase.from("conversations").select("title").eq("id", conversationId).single().then(({ data }) => {
        if (data) setSessionTitle(data.title);
        setOpenTabs(prev => {
          const title = data?.title || null;
          if (prev.find(t => t.id === conversationId)) {
            return prev.map(t => t.id === conversationId ? { ...t, title } : t);
          }
          const tempIdx = prev.findIndex(t => t.id.startsWith("new-"));
          if (tempIdx >= 0) {
            const updated = [...prev];
            updated[tempIdx] = { id: conversationId!, title };
            return updated;
          }
          const next = [...prev, { id: conversationId!, title }];
          return next.slice(-4);
        });
        setActiveTabId(conversationId);
      });
      return;
    }

    // Switching to a different conversation — abort stream and load from DB
    abortControllerRef.current?.abort();

    // Fetch conversation title
    supabase.from("conversations").select("title").eq("id", conversationId).single().then(({ data }) => {
      if (data) setSessionTitle(data.title);
      // Sync tab: replace temp placeholder or add new tab (max 4)
      setOpenTabs(prev => {
        const title = data?.title || null;
        // If this conversation is already in tabs, just update title
        if (prev.find(t => t.id === conversationId)) {
          return prev.map(t => t.id === conversationId ? { ...t, title } : t);
        }
        // Replace a temp "new-*" tab if one exists (from + button)
        const tempIdx = prev.findIndex(t => t.id.startsWith("new-"));
        if (tempIdx >= 0) {
          const updated = [...prev];
          updated[tempIdx] = { id: conversationId!, title };
          return updated;
        }
        // Otherwise append (max 4)
        const next = [...prev, { id: conversationId!, title }];
        return next.slice(-4);
      });
      setActiveTabId(conversationId);
    });

    async function loadMessages() {
      setLoading(true);
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (data) {
        // Restore tool events \u2014 prefer Supabase tool_events column, fallback to localStorage
        let localToolData: Record<string, ToolEvent[]> = {};
        try {
          const stored = localStorage.getItem(`ultron:tool-events:${conversationId}`);
          if (stored) localToolData = JSON.parse(stored);
        } catch { /* ignore */ }

        const messagesWithTools = data.map(m => {
          // Prefer DB-stored tool_events, fall back to localStorage
          const dbTools = (m as Record<string, unknown>).tool_events as ToolEvent[] | null;
          const localTools = localToolData[m.id];
          const toolActivity = dbTools || localTools || undefined;
          return { ...m, toolActivity };
        });

        setMessages(messagesWithTools);
      }
      setLoading(false);
    }

    loadMessages();
  }, [conversationId]);

  // Listen for recommended-action clicks from canvas InsightsSection
  useEffect(() => {
    function onRecommendationClick(e: Event) {
      const rec = (e as CustomEvent).detail as string;
      if (rec && !streaming) {
        sendMessage(rec);
      }
    }
    window.addEventListener("ultron:recommendation-click", onRecommendationClick);
    return () => window.removeEventListener("ultron:recommendation-click", onRecommendationClick);
  }, [streaming]);

  // Inject text into chat input (from SequencePreviewPanel footer buttons)
  useEffect(() => {
    function onInjectToChat(e: Event) {
      const { text } = (e as CustomEvent).detail as { text: string };
      if (text) {
        setInput(text);
        setTimeout(() => textareaRef.current?.focus(), 50);
      }
    }
    window.addEventListener("ultron:inject-to-chat", onInjectToChat);
    return () => window.removeEventListener("ultron:inject-to-chat", onInjectToChat);
  }, []);

  // Handle sequence builder card submission
  useEffect(() => {
    function onSequenceBuilderSubmit(e: Event) {
      if (streaming) return;
      const d = (e as CustomEvent).detail as {
        sender: string;
        sender_id?: string;
        sender_ids?: string[];
        sender_emails?: string[];
        goal: string;
        steps: number;
        timeline: string;
        tone: string;
        messageSource: string;
        customMessage: string;
      };
      const goalLabel: Record<string, string> = {
        cold_outreach: "cold outreach", follow_up: "follow-up",
        nurture: "nurture", re_engage: "re-engagement",
      };
      const timelineLabel: Record<string, string> = {
        "1_week": "1 week", "2_weeks": "2 weeks", "1_month": "1 month",
      };
      let msg = `Create a ${d.steps}-step ${goalLabel[d.goal] || d.goal} email sequence. `
        + `Sender: ${d.sender}. Timeline: ${timelineLabel[d.timeline] || d.timeline}. Tone: ${d.tone}.`;
      if (d.sender_id) {
        msg += ` When calling crm_email_sequences action="create", pass sender_id="${d.sender_id}"`;
        if (d.sender_ids && d.sender_ids.length > 0) {
          const idsList = d.sender_ids.map((id) => `"${id}"`).join(", ");
          const emailsDesc = (d.sender_emails || []).join(", ");
          msg += ` and sender_ids=[${idsList}] (inbox rotation across: ${emailsDesc})`;
        }
        msg += `.`;
      }
      if (d.messageSource === "custom" && d.customMessage) {
        msg += ` Use this as the outreach message template:\n\n${d.customMessage}`;
      } else {
        msg += ` Generate the email content for each step.`;
      }
      sendMessage(msg);
    }
    window.addEventListener("ultron:sequence-builder-submit", onSequenceBuilderSubmit);
    return () => window.removeEventListener("ultron:sequence-builder-submit", onSequenceBuilderSubmit);
  }, [streaming]);

  // Check credit balance on mount and after messages
  const refreshCreditBalance = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    try {
      const res = await fetch("/api/credits/balance", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setCreditBalance(data.balance);
        setLowBalance(data.balance > 0 && data.balance < 1);
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    refreshCreditBalance();
    // Also refresh when tab regains focus (e.g. after adding credits in Supabase/Settings)
    const onFocus = () => refreshCreditBalance();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshCreditBalance]);

  // Set creditsExhausted when Max user has 0 balance
  useEffect(() => {
    if (userPlan !== "free" && creditBalance !== null && creditBalance <= 0) {
      setCreditsExhausted(true);
    } else {
      setCreditsExhausted(false);
    }
  }, [userPlan, creditBalance]);

  // Fetch user plan on mount to drive plan-conditional UI
  useEffect(() => {
    async function fetchProfile() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", session.user.id)
        .single();
      if (profile?.plan === "max") setUserPlan("max");
    }
    fetchProfile();
  }, []);

  // Rotate thinking messages while streaming
  useEffect(() => {
    if (!streaming) { setThinkingIndex(0); return; }
    const interval = setInterval(() => {
      setThinkingIndex((prev) => prev + 1);
    }, 3000);
    return () => clearInterval(interval);
  }, [streaming]);

  // Close dropdowns on outside click
  useEffect(() => {
    if (!modelOpen && !integrationsOpen && !plusMenuOpen && !canvasOpen && !memoryPanelOpen && !leadsPanelOpen && !contentPanelOpen && !sessionMenuOpen && !sessionsModalOpen && !showAssessment) return;
    const handleClick = (e: MouseEvent) => {
      if (modelOpen && !modelRef.current?.contains(e.target as Node)) setModelOpen(false);
      if (integrationsOpen && !plusMenuRef.current?.contains(e.target as Node)) setIntegrationsOpen(false);
      if (plusMenuOpen && !plusMenuRef.current?.contains(e.target as Node)) { setPlusMenuOpen(false); setStyleSubOpen(false); setIntegrationsOpen(false); }
      if (canvasOpen && !canvasRef.current?.contains(e.target as Node) && !canvasBtnRef.current?.contains(e.target as Node)) setCanvasOpen(false);
      if (memoryPanelOpen && !memoryPanelRef.current?.contains(e.target as Node)) setMemoryPanelOpen(false);
      if (leadsPanelOpen && !leadsPanelRef.current?.contains(e.target as Node)) setLeadsPanelOpen(false);
      if (contentPanelOpen && !contentPanelRef.current?.contains(e.target as Node)) setContentPanelOpen(false);
      if (sessionMenuOpen && !sessionMenuRef.current?.contains(e.target as Node)) setSessionMenuOpen(false);
      if (sessionsModalOpen && !sessionsModalRef.current?.contains(e.target as Node) && !sessionsButtonRef.current?.contains(e.target as Node)) setSessionsModalOpen(false);
      if (showAssessment && !assessmentRef.current?.contains(e.target as Node)) setShowAssessment(false);
      if (copilotOpen && !copilotRef.current?.contains(e.target as Node)) setCopilotOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [modelOpen, integrationsOpen, plusMenuOpen, canvasOpen, memoryPanelOpen, leadsPanelOpen, contentPanelOpen, sessionMenuOpen, sessionsModalOpen, showAssessment, copilotOpen]);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const toggleModel = useCallback((id: string) => {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        // Don't allow deselecting the last model
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const toggleIntegration = useCallback((id: string) => {
    const integ = INTEGRATIONS.find(i => i.id === id);
    if (!integ) return;

    // If not connected and requires auth, open connect flow
    if (!connectedIntegrations.has(id) && integ.authType !== "none") {
      if (integ.authType === "api_key") {
        setConnectModal({ provider: id, label: integ.label });
        setConnectApiKey("");
        setConnectError("");
      } else if (integ.authType === "oauth") {
        // Composio-backed OAuth providers — verified apps, no audit on our side.
        const COMPOSIO_OAUTH = new Set([
          "gmail", "google_calendar", "reddit",
          "outlook", "google_drive", "google_sheets", "google_docs",
          "google_analytics", "google_meet", "zoom", "microsoft_teams",
          "notion",
        ]);
        if (COMPOSIO_OAUTH.has(id)) {
          // Ignore repeat clicks while a connection request is in flight for
          // any provider — prevents double-triggered connected_account records.
          if (connectingProvider) return;
          setConnectingProvider(id);
          (async () => {
            try {
              const { data: { session } } = await supabase.auth.getSession();
              if (!session?.access_token) { setConnectingProvider(null); return; }
              const returnTo = encodeURIComponent(window.location.pathname);
              const res = await fetch(
                `/api/integrations/composio/connect?provider=${id}&returnTo=${returnTo}`,
                { headers: { Authorization: `Bearer ${session.access_token}` } }
              );
              const data = await res.json().catch(() => ({}));
              if (data.url) {
                // Navigating away — no cleanup needed, state dies with the page.
                window.location.href = data.url;
              } else {
                setConnectingProvider(null);
              }
            } catch {
              setConnectingProvider(null);
            }
          })();
          return;
        }
        // Open OAuth popup for other providers
        (async () => {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session?.access_token) return;
          const oauthUrl = `/api/integrations/oauth?provider=${id}&token=${session.access_token}`;
          const popup = window.open(oauthUrl, `ultron-oauth-${id}`, "width=600,height=700,popup=yes");
          // Listen for success message from popup
          const handler = (e: MessageEvent) => {
            try {
              const msg = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
              if (msg.type === "ultron:oauth-success" && msg.provider === id) {
                setConnectedIntegrations(prev => { const n = new Set(prev); n.add(id); return n; });
                setSelectedIntegrations(prev => { const n = new Set(prev); n.add(id); return n; });
                popup?.close();
              }
            } catch { /* ignore */ }
          };
          window.addEventListener("message", handler);
          // Clean up listener after 5 minutes
          setTimeout(() => window.removeEventListener("message", handler), 300000);
        })();
      }
      return;
    }

    setSelectedIntegrations((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [connectedIntegrations, connectingProvider]);

  // Handle API key connect submission
  const handleConnectIntegration = useCallback(async () => {
    if (!connectModal || !connectApiKey.trim()) return;
    setConnectLoading(true);
    setConnectError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { setConnectError("Not authenticated"); return; }
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` };

      // Validate key first
      const valRes = await fetch("/api/integrations/validate", {
        method: "POST", headers,
        body: JSON.stringify({ provider: connectModal.provider, api_key: connectApiKey.trim() }),
      });
      if (!valRes.ok) {
        const err = await valRes.json().catch(() => ({ error: "Validation failed" }));
        setConnectError(err.error || "Invalid API key");
        return;
      }

      // Save key
      const saveRes = await fetch("/api/integrations/save", {
        method: "POST", headers,
        body: JSON.stringify({ provider: connectModal.provider, api_key: connectApiKey.trim() }),
      });
      if (!saveRes.ok) {
        const err = await saveRes.json().catch(() => ({ error: "Failed to save" }));
        setConnectError(err.error || "Failed to save integration");
        return;
      }

      // Mark as connected and auto-select
      setConnectedIntegrations(prev => { const n = new Set(prev); n.add(connectModal.provider); return n; });
      setSelectedIntegrations(prev => { const n = new Set(prev); n.add(connectModal.provider); return n; });
      setConnectModal(null);
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "Connection failed");
    } finally {
      setConnectLoading(false);
    }
  }, [connectModal, connectApiKey, supabase]);

  // Disconnect an integration
  const handleDisconnectIntegration = useCallback(async (provider: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` };

      // Google services use a dedicated disconnect endpoint
      if (provider === "gmail" || provider === "google_calendar") {
        await fetch("/api/google/disconnect", {
          method: "POST",
          headers,
          body: JSON.stringify({ service: provider }),
        });
      } else {
        await fetch("/api/integrations/save", {
          method: "DELETE",
          headers,
          body: JSON.stringify({ provider }),
        });
      }
      setConnectedIntegrations(prev => { const n = new Set(prev); n.delete(provider); return n; });
      setSelectedIntegrations(prev => { const n = new Set(prev); n.delete(provider); return n; });
    } catch { /* silent */ }
  }, []);

  // Fetch recent memories when panel opens
  const fetchMemories = useCallback(async () => {
    setMemoryLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch("/api/memory/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ action: "recent", days: 30, limit: 50 }),
      });
      if (res.ok) {
        const data = await res.json();
        setMemoryItems(data.memories || []);
      }
    } catch { /* ignore */ }
    setMemoryLoading(false);
  }, []);

  // Fetch leads when panel opens
  const fetchLeads = useCallback(async () => {
    setLeadsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch("/api/mc/leads", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setLeadsItems(data.leads || []);
      }
    } catch { /* ignore */ }
    setLeadsLoading(false);
  }, []);

  // Fetch content posts
  const fetchContent = useCallback(async () => {
    setContentLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        const res = await fetch("/api/content/posts", { headers: { Authorization: `Bearer ${session.access_token}` } });
        if (res.ok) {
          const { posts } = await res.json();
          if (posts?.length) {
            setContentItems(posts.map((p: Record<string, unknown>) => ({
              id: p.id as string,
              plain_text: (p.plain_text as string) || "",
              status: (p.status as string) || "draft",
              platforms: (p.platforms as string[]) || [],
              scheduled_at: (p.scheduled_at as string | null) || null,
              tags: (p.tags as string[]) || [],
              created_at: (p.created_at as string) || "",
            })));
          }
        }
      }
    } catch { /* ignore */ }
    setContentLoading(false);
  }, []);

  // Open memory panel
  const openMemoryPanel = useCallback(() => {
    setPlusMenuOpen(false);
    setLeadsPanelOpen(false);
    setContentPanelOpen(false);
    setMemoryPanelOpen(true);
    if (memoryItems.length === 0) fetchMemories();
  }, [memoryItems.length, fetchMemories]);

  // Open leads panel
  const openLeadsPanel = useCallback(() => {
    setPlusMenuOpen(false);
    setMemoryPanelOpen(false);
    setContentPanelOpen(false);
    setLeadsPanelOpen(true);
    if (leadsItems.length === 0) fetchLeads();
  }, [leadsItems.length, fetchLeads]);

  // Open content panel
  const openContentPanel = useCallback(() => {
    setPlusMenuOpen(false);
    setMemoryPanelOpen(false);
    setLeadsPanelOpen(false);
    setContentPanelOpen(true);
    if (contentItems.length === 0) fetchContent();
  }, [contentItems.length, fetchContent]);

  const toggleMemory = useCallback((mem: MemoryItem) => {
    setSelectedMemories(prev =>
      prev.some(m => m.id === mem.id) ? prev.filter(m => m.id !== mem.id) : [...prev, mem]
    );
  }, []);

  const toggleLead = useCallback((lead: Lead) => {
    setSelectedLeads(prev =>
      prev.some(l => l.id === lead.id) ? prev.filter(l => l.id !== lead.id) : [...prev, lead]
    );
  }, []);

  const toggleContentPost = useCallback((post: { id: string; plain_text: string; status: string; platforms: string[]; scheduled_at: string | null }) => {
    setSelectedContentPosts(prev =>
      prev.some(p => p.id === post.id) ? prev.filter(p => p.id !== post.id) : [...prev, post]
    );
  }, []);

  function autoResizeTextarea() {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = Math.min(textarea.scrollHeight, 160) + "px";
    }
  }

  async function handlePinMessage(msgId: string, content: string) {
    if (pinnedMessageIds.has(msgId) || pinningId) return;
    setPinningId(msgId);
    try {
      const res = await fetch("/api/memory/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          agent: "ULTRON",
          text: content.slice(0, 2000),
          tags: ["pinned", "chat-snapshot"],
          metadata: {
            messageId: msgId,
            conversationId: effectiveConversationIdRef.current,
            pinnedAt: new Date().toISOString(),
          },
        }),
      });
      if (res.ok) {
        setPinnedMessageIds(prev => new Set(prev).add(msgId));
        // Notify Activity sidebar about new pinned memory
        const { memory } = await res.json();
        window.dispatchEvent(new CustomEvent("ultron:memory-pinned", { detail: memory }));
      }
    } catch { /* ignore pin failures silently */ }
    setPinningId(null);
  }

  async function handleFileUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append("file", file);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = {};
        if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

        // Fire /api/upload (inline-context) and /api/brain/files (persistent ingestion)
        // in parallel. /api/upload is needed synchronously (Anthropic needs the
        // bytes for this turn); /api/brain/files can complete in the background.
        const isImage = file.type.startsWith("image/");
        const shouldIngest = saveToBrain && !isImage;

        const uploadPromise = fetch("/api/upload", { method: "POST", headers, body: formData });
        const brainPromise = shouldIngest
          ? (async () => {
              const fd = new FormData();
              fd.append("file", file);
              const r = await fetch("/api/brain/files", { method: "POST", headers, body: fd });
              if (!r.ok) {
                const err = await r.json().catch(() => ({ error: "Brain ingestion failed" }));
                throw new Error(err.error || "Brain ingestion failed");
              }
              return r.json() as Promise<{
                id: string;
                status: string;
                duplicate?: boolean;
                errorMessage?: string | null;
              }>;
            })().catch((err) => ({ _error: err instanceof Error ? err.message : String(err) }))
          : Promise.resolve(null);

        const uploadRes = await uploadPromise;
        if (!uploadRes.ok) {
          const err = await uploadRes.json().catch(() => ({ error: "Upload failed" }));
          console.error("[FileUpload]", err.error);
          continue;
        }
        const uploaded = await uploadRes.json();
        if (uploaded.type === "image" && uploaded.data) {
          uploaded.preview = `data:${uploaded.mediaType};base64,${uploaded.data}`;
        }

        const initial = {
          ...uploaded,
          brainStatus: (shouldIngest ? "saving" : "skipped") as
            | "idle" | "saving" | "saved" | "duplicate" | "skipped" | "error",
          brainFileId: null as string | null,
        };
        setAttachedFiles((prev) => [...prev, initial]);

        // Update brain state when the parallel call settles.
        brainPromise.then((result) => {
          if (!result) return;
          setAttachedFiles((prev) =>
            prev.map((f) => {
              if (f.id !== uploaded.id) return f;
              if ("_error" in result && result._error) {
                return { ...f, brainStatus: "error", brainError: result._error };
              }
              const r = result as {
                id: string;
                status: string;
                duplicate?: boolean;
                errorMessage?: string | null;
              };
              const brainStatus: "saved" | "duplicate" | "error" =
                r.status === "error"
                  ? "error"
                  : r.duplicate
                    ? "duplicate"
                    : "saved";
              return {
                ...f,
                brainFileId: r.id,
                brainStatus,
                brainError: r.errorMessage || undefined,
              };
            })
          );
        });
      } catch (err) {
        console.error("[FileUpload] Error:", err);
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() && attachedFiles.length === 0 && selectedMemories.length === 0) return;
    if (chatDisabled) return;
    // If streaming, abort current stream and send the new message
    if (streaming) {
      abortControllerRef.current?.abort();
      // Wait a tick for the abort to settle before sending
      await new Promise(r => setTimeout(r, 50));
    }

    // Reset scroll lock so user sees the new response
    scrollLockedRef.current = false;

    const userMessage = input.trim() || (attachedFiles.length > 0 ? `[Attached ${attachedFiles.length} file(s)]` : "");
    const currentTemplateData = selectedTemplateData;
    const currentFiles = [...attachedFiles];
    const currentMemories = [...selectedMemories];
    const currentLeads = [...selectedLeads];
    const currentContentPosts = [...selectedContentPosts];
    setInput("");
    setSelectedCanvas(null);
    setSelectedTemplateData(null);
    setPickerVars([]);
    setPickerTemplate(null);
    setSelectedMemories([]);
    setSelectedLeads([]);
    setSelectedContentPosts([]);
    setAttachedFiles([]);
    setMemoryPanelOpen(false);
    setLeadsPanelOpen(false);
    setContentPanelOpen(false);
    setSlashOpen(false);
    setSlashFilter("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: userMessage,
      created_at: new Date().toISOString(),
      attachedFiles: currentFiles.length > 0 ? currentFiles.map(f => ({ name: f.name, type: f.type, preview: f.preview })) : undefined,
      attachedMemories: currentMemories.length > 0 ? currentMemories.map(m => ({ id: m.id, text: m.text })) : undefined,
    };
    setMessages((prev) => [...prev, userMsg]);

    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, assistantMsg]);
    setStreaming(true);
    setStreamingMsgId(assistantMsg.id);

    let newConversationId: string | null = null;
    try {
      abortControllerRef.current = new AbortController();

      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      // Use v2 API route (direct Anthropic, no dispatcher)
      // Use the ref so we pick up the conversation ID even if created mid-stream
      const activeConvId = effectiveConversationIdRef.current;
      const isCopilotQuick = copilotQuickRef.current;
      copilotQuickRef.current = false;
      const response = await fetch("/api/chat/v2", {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: userMessage,
          department,
          conversationId: activeConvId,
          canvasType: selectedCanvas,
          templateData: currentTemplateData || undefined,
          attachedMemories: currentMemories.length > 0 ? currentMemories.map(m => ({ id: m.id, text: m.text, agent: m.agent, tags: m.tags })) : undefined,
          attachedLeads: currentLeads.length > 0 ? currentLeads.map(l => ({ id: l.id, name: l.name, company: l.company, title: l.title, email: l.email, score: l.score, status: l.status })) : undefined,
          attachedContent: currentContentPosts.length > 0 ? currentContentPosts : undefined,
          attachedFiles: currentFiles.length > 0 ? currentFiles : undefined,
          brainFileIds: currentFiles
            .map((f) => f.brainFileId)
            .filter((v): v is string => typeof v === "string" && v.length > 0),
          enabledIntegrations: selectedIntegrations.size > 0 ? Array.from(selectedIntegrations) : undefined,
          copilotQuick: isCopilotQuick || undefined,
          githubRepo: selectedRepo || undefined,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        let errorMsg = "Failed to send message";
        try {
          const errorData = JSON.parse(errorText);
          errorMsg = errorData.error || errorMsg;
        } catch {
          errorMsg = errorText || errorMsg;
        }
        // Handle credit errors as system messages
        if (response.status === 402) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id
                ? { ...m, content: "", status: undefined }
                : m
            ).filter((m) => m.id !== assistantMsg.id)
          );
          const creditMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: `__CREDIT_ERROR__${errorMsg}`,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, creditMsg]);
          setStreaming(false);
      setStreamStatus(null);
          setStreamingMsgId(null);
          return;
        }
        // Handle daily limit for free users — show popup overlay, disable chat
        if (response.status === 429) {
          setMessages((prev) => prev.filter((m) => m.id !== assistantMsg.id));
          // Also remove the user message we just added (it was rejected)
          setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
          setDailyLimitReached(true);
          setShowUpgradeModal(true);
          setStreaming(false);
      setStreamStatus(null);
          setStreamingMsgId(null);
          return;
        }
        throw new Error(errorMsg);
      }

      // Capture new conversation ID but DON'T notify parent yet —
      // changing conversationId mid-stream triggers useEffect that wipes messages.
      // However, store it in the ref immediately so concurrent messages use it.
      newConversationId = response.headers.get("X-Conversation-Id");
      if (newConversationId) {
        effectiveConversationIdRef.current = newConversationId;
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      // Stream progressively — parse text, status, and tool events
      const pendingToolEvents: ToolEvent[] = [];
      pendingToolEventsRef.current = pendingToolEvents;

      if (reader) {
        let sseBuffer = ""; // Buffer incomplete lines across chunks
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split("\n");
          sseBuffer = lines.pop() || ""; // Keep the last (potentially incomplete) line in buffer
          // Process all lines from this chunk, then batch into ONE setMessages call
          let needsUpdate = false;
          let latestStatus: string | undefined;
          let statusCleared = false;
          const newToolEventsForSidebar: ToolEvent[] = [];

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const data = line.slice(6);
            if (data === "[DONE]") continue;
            try {
              const parsed = JSON.parse(data);

              // Status updates
              if (parsed.status) {
                latestStatus = parsed.status;
                needsUpdate = true;
              }

              // Text content
              if (parsed.text) {
                fullContent += parsed.text;
                statusCleared = true;
                needsUpdate = true;
              }

              // Tool events (from v2 API)
              if (parsed.tool) {
                if (parsed.phase === "update") {
                  const existing = pendingToolEvents.find(e => e.id === parsed.id && e.phase === "start");
                  if (existing) {
                    existing.input = parsed.input || existing.input;
                  }
                } else {
                  const toolEvent: ToolEvent = {
                    id: parsed.id || `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    name: parsed.tool,
                    input: parsed.input,
                    phase: parsed.phase || "start",
                    result: parsed.result,
                    timestamp: Date.now(),
                  };
                  pendingToolEvents.push(toolEvent);
                  newToolEventsForSidebar.push(toolEvent);
                }
                needsUpdate = true;
              }

              // Builder canvas content (sent as direct JSON fields, no base64)
              if (parsed.builder_code !== undefined) {
                window.dispatchEvent(new CustomEvent("ultron:builder-content", {
                  detail: { title: parsed.builder_title || "Builder", code: parsed.builder_code },
                }));
              }

              // Git branch created by sandbox
              if (parsed.git_branch) {
                setActiveBranch(parsed.git_branch);
                setDiffStats(null);
              }

              // Git diff stats after sandbox completes
              if (parsed.git_diff) {
                setDiffStats(parsed.git_diff);
              }

              // Builder View preview URL
              if (parsed.preview_url) {
                setSandboxPreviewUrl(parsed.preview_url);
                window.dispatchEvent(new CustomEvent("ultron:sandbox-preview", { detail: { url: parsed.preview_url } }));
              }

              // Errors
              if (parsed.error) {
                fullContent += "\n\nError: " + parsed.error;
                statusCleared = true;
                needsUpdate = true;
              }
            } catch { /* skip unparseable line */ }
          }

          // Single batched state update for all events in this chunk
          if (needsUpdate) {
            if (statusCleared) setStreamStatus(null);
            else if (latestStatus) setStreamStatus(latestStatus);

            // Only create a new tool snapshot when tools actually changed
            const toolsChanged = newToolEventsForSidebar.length > 0 ||
              lines.some(l => l.startsWith("data: ") && l.includes('"tool"') && l.includes('"update"'));
            const toolSnapshot = toolsChanged ? [...pendingToolEvents] : null;

            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantMsg.id) return m;
                const updates: Partial<ChatMessage> = {};
                if (toolSnapshot) updates.toolActivity = toolSnapshot;
                if (fullContent !== m.content) updates.content = fullContent;
                if (statusCleared) { updates.status = undefined; }
                else if (latestStatus) { updates.status = latestStatus; }
                // Only create new object if something actually changed
                if (Object.keys(updates).length === 0) return m;
                return { ...m, ...updates };
              })
            );

            // Push new tool events to sidebar (batched)
            if (newToolEventsForSidebar.length > 0) {
              setChatToolEvents(prev => [...prev, ...newToolEventsForSidebar]);
              for (const te of newToolEventsForSidebar) {
                window.dispatchEvent(new CustomEvent("ultron:chat-tool-event", { detail: te }));
              }
            }
          }
        }

      }
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        const errorMessage = err instanceof Error ? err.message : "Failed to get response";
        setMessages((prev) =>
          prev.map((m) => m.id === assistantMsg.id ? { ...m, content: `Error: ${errorMessage}` } : m)
        );
      }
    } finally {
      setStreaming(false);
      setStreamStatus(null);
      setStreamingMsgId(null);
      abortControllerRef.current = null;
      // Refresh credit balance after each message
      refreshCreditBalance();
      // Persist tool events to Supabase + localStorage fallback
      const cid = newConversationId || conversationId;
      if (cid && pendingToolEventsRef.current.length > 0) {
        const toolEventsData = pendingToolEventsRef.current;
        // Save to Supabase: find the latest assistant message and attach tool events
        (async () => {
          try {
            const { data: latestMsg } = await supabase
              .from("messages")
              .select("id")
              .eq("conversation_id", cid)
              .eq("role", "assistant")
              .order("created_at", { ascending: false })
              .limit(1)
              .single();
            if (latestMsg) {
              await supabase
                .from("messages")
                .update({ tool_events: toolEventsData })
                .eq("id", latestMsg.id);
            }
          } catch { /* ignore \u2014 will fall back to localStorage */ }
        })();
        // localStorage fallback
        try {
          const existing = JSON.parse(localStorage.getItem(`ultron:tool-events:${cid}`) || '{}');
          existing[assistantMsg.id] = toolEventsData;
          localStorage.setItem(`ultron:tool-events:${cid}`, JSON.stringify(existing));
        } catch { /* ignore */ }
      }
      pendingToolEventsRef.current = [];
      // Notify parent AFTER stream is done so useEffect doesn't wipe messages mid-stream
      if (newConversationId && !conversationId && onConversationCreated) {
        // Skip DB reload — our local messages are the source of truth
        skipNextLoadRef.current = true;
        onConversationCreated(newConversationId);
        // Auto-generate a smart tab title in the background
        (async () => {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;
            const res = await fetch("/api/chat/title", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                conversationId: newConversationId,
                userMessage: userMsg.content,
                assistantMessage: (messages.find(m => m.id === assistantMsg.id)?.content || "").slice(0, 300),
              }),
            });
            if (res.ok) {
              const { title } = await res.json();
              if (title) {
                setSessionTitle(title);
                setOpenTabs(prev => prev.map(t => t.id === newConversationId ? { ...t, title } : t));
                // Notify sidebar to refresh
                window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "rename", id: newConversationId, title } }));
              }
            }
          } catch { /* ignore title generation failure */ }
        })();
      }
    }
  }

  function handleStop() {
    abortControllerRef.current?.abort();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    // Slash command navigation
    if (slashOpen) {
      // Sub-menu navigation (Striker/Specter sequences)
      if (slashSubMenu) {
        const agent = AGENTS.find(a => a.id === slashSubMenu);
        const seqs = agent?.sequences || [];
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSlashSelectedIdx(prev => Math.min(prev + 1, seqs.length - 1));
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setSlashSelectedIdx(prev => Math.max(prev - 1, 0));
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          if (seqs[slashSelectedIdx]) {
            selectSlashSequence(seqs[slashSelectedIdx].prompt);
          }
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          setSlashSubMenu(null);
          setSlashSelectedIdx(0);
          return;
        }
        return;
      }

      const filtered = AGENTS.filter(a =>
        !slashFilter || a.label.toLowerCase().includes(slashFilter.toLowerCase()) || a.description.toLowerCase().includes(slashFilter.toLowerCase())
      );
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSlashSelectedIdx(prev => Math.min(prev + 1, filtered.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSlashSelectedIdx(prev => Math.max(prev - 1, 0));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (filtered[slashSelectedIdx]) {
          selectSlashAgent(filtered[slashSelectedIdx]);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSlashOpen(false);
        setSlashFilter("");
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  function selectSlashAgent(agent: typeof AGENTS[number]) {
    // If agent has sequences, show sub-menu instead of closing
    if (agent.sequences && agent.sequences.length > 0) {
      setSlashSubMenu(agent.id);
      setSlashSelectedIdx(0);
      return;
    }
    setSlashOpen(false);
    setSlashSubMenu(null);
    setSlashFilter("");
    setSlashSelectedIdx(0);
    setInput(`/${agent.id} `);
    setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function selectSlashSequence(prompt: string) {
    setSlashOpen(false);
    setSlashSubMenu(null);
    setSlashFilter("");
    setSlashSelectedIdx(0);
    setInput(prompt);
    setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function sendMessage(text: string) {
    setInput(text);
    setTimeout(() => {
      const form = document.querySelector("form");
      if (form) form.requestSubmit();
    }, 0);
  }

  // Count how many execution plan messages exist so far to determine plan level.
  // Dormant — see the note above ExecutionPlanMessage.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function getPlanLevel(msgId: string): number {
    let count = 0;
    for (const m of messages) {
      if (m.role === "assistant" && m.content && isExecutionPlan(m.content)) {
        count++;
      }
      if (m.id === msgId) break;
    }
    return count;
  }

  const isEmpty = messages.length === 0 && !loading;
  const chatDisabled = dailyLimitReached || creditsExhausted;

  // Notify parent about empty state changes (for sidebar visibility)
  useEffect(() => {
    onEmptyStateChange?.(isEmpty);
  }, [isEmpty, onEmptyStateChange]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Get first name from profile
  const firstName = profileData?.full_name?.split(" ")[0] || profileData?.business_name?.split(" ")[0] || "";

  return (
    <div className="flex flex-col h-full bg-[#1a1a1a]">
      {/* Top bar with session tabs */}
      <div className="flex items-center gap-1 px-4 py-2.5 bg-[#1a1a1a] flex-shrink-0">
        <div className="flex items-center gap-2 mr-1">
          <Image src="/logo.png" alt="Ultron" width={18} height={18} className="flex-shrink-0" />
        </div>
        <div className="w-px h-4 bg-[rgba(255,255,255,0.08)] mr-1" />

        {/* Session tabs */}
        <div className="flex items-center gap-0.5 flex-1 min-w-0">
          {openTabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const isWorking = streaming && tab.id === conversationId;
            return (
              <div key={tab.id} className="relative" ref={isActive ? sessionMenuRef : undefined}>
                <button
                  type="button"
                  onClick={() => {
                    if (!isActive) {
                      setActiveTabId(tab.id);
                      window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "select", id: tab.id } }));
                    }
                  }}
                  className={cn(
                    "group flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all duration-200 max-w-[180px] relative",
                    isActive
                      ? "bg-[rgba(255,255,255,0.08)] text-white"
                      : "text-[rgba(255,255,255,0.45)] hover:text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.03)]"
                  )}
                >
                  {/* Spinning indicator when Ultron is working */}
                  {isWorking && (
                    <span className="w-3 h-3 flex-shrink-0">
                      <span className="block w-3 h-3 border-[1.5px] border-[#DA4E24] border-t-transparent rounded-full animate-spin" />
                    </span>
                  )}
                  {editingSessionTitle && isActive ? (
                    <input
                      autoFocus
                      value={editSessionValue}
                      onChange={(e) => setEditSessionValue(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && editSessionValue.trim() && conversationId) {
                          window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "rename", id: conversationId, title: editSessionValue.trim() } }));
                          setSessionTitle(editSessionValue.trim());
                          setOpenTabs(prev => prev.map(t => t.id === conversationId ? { ...t, title: editSessionValue.trim() } : t));
                          setEditingSessionTitle(false);
                        }
                        if (e.key === "Escape") setEditingSessionTitle(false);
                      }}
                      onBlur={() => {
                        if (editSessionValue.trim() && conversationId) {
                          window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "rename", id: conversationId, title: editSessionValue.trim() } }));
                          setSessionTitle(editSessionValue.trim());
                          setOpenTabs(prev => prev.map(t => t.id === conversationId ? { ...t, title: editSessionValue.trim() } : t));
                        }
                        setEditingSessionTitle(false);
                      }}
                      className="bg-transparent border-none outline-none text-xs text-white w-full max-w-[120px]"
                    />
                  ) : (
                    <span className="truncate">{tab.title || "New session"}</span>
                  )}
                  {/* Down arrow on active tab */}
                  {isActive && !editingSessionTitle && (
                    <ChevronDown
                      onClick={(e) => { e.stopPropagation(); setSessionMenuOpen(!sessionMenuOpen); }}
                      className={cn(
                        "w-3 h-3 flex-shrink-0 text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-all duration-200 cursor-pointer",
                        sessionMenuOpen && "rotate-180"
                      )}
                    />
                  )}
                  {/* Active tab bottom indicator */}
                  {isActive && (
                    <span className="absolute bottom-0 left-2 right-2 h-[1.5px] bg-[#DA4E24] rounded-full" />
                  )}
                </button>

                {/* Tab context menu — dropdown for active tab */}
                {isActive && sessionMenuOpen && (
                  <div className="absolute top-full left-0 mt-1.5 w-44 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden animate-tab-menu-in">
                    <button
                      type="button"
                      onClick={() => { setSessionMenuOpen(false); setEditingSessionTitle(true); setEditSessionValue(tab.title || "New session"); }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[rgba(255,255,255,0.5)] hover:bg-[rgba(255,255,255,0.06)] hover:text-white transition-colors text-left"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] flex-shrink-0" />
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSessionMenuOpen(false);
                        // Remove from tabs, switch to adjacent tab
                        setOpenTabs(prev => {
                          const idx = prev.findIndex(t => t.id === tab.id);
                          const next = prev.filter(t => t.id !== tab.id);
                          if (next.length > 0) {
                            const switchTo = next[Math.min(idx, next.length - 1)];
                            setActiveTabId(switchTo.id);
                            window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "select", id: switchTo.id } }));
                          }
                          return next;
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[rgba(255,255,255,0.5)] hover:bg-[rgba(255,255,255,0.06)] hover:text-white transition-colors text-left border-t border-[rgba(255,255,255,0.04)]"
                    >
                      <X className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] flex-shrink-0" />
                      Remove from tab
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSessionMenuOpen(false);
                        // Remove from tabs then delete
                        setOpenTabs(prev => {
                          const idx = prev.findIndex(t => t.id === tab.id);
                          const next = prev.filter(t => t.id !== tab.id);
                          if (next.length > 0) {
                            const switchTo = next[Math.min(idx, next.length - 1)];
                            setActiveTabId(switchTo.id);
                            window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "select", id: switchTo.id } }));
                          }
                          return next;
                        });
                        if (tab.id) window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "delete", id: tab.id } }));
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-red-400 hover:bg-[rgba(255,59,48,0.08)] hover:text-red-300 transition-colors text-left border-t border-[rgba(255,255,255,0.04)]"
                    >
                      <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* + button to add new tab */}
          {openTabs.length < 4 && (
            <button
              type="button"
              onClick={() => {
                // Immediately add a placeholder "New session" tab and switch to it
                const tempId = `new-${Date.now()}`;
                setOpenTabs(prev => [...prev, { id: tempId, title: null }]);
                setActiveTabId(tempId);
                // Fire sidebar action — when the real conversation ID comes back,
                // the useEffect will replace the temp tab
                window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "new" } }));
              }}
              className="flex items-center justify-center w-7 h-7 rounded-lg text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.04)] transition-all duration-200"
              title="New session"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages or Empty State */}
      <div ref={scrollContainerRef} className={cn("flex-1 min-h-0 overflow-y-auto px-6", isEmpty ? "flex flex-col justify-end" : "py-8")}>
        {isEmpty ? (
          <div className="max-w-3xl mx-auto w-full pb-4">
            {/* Spinning Ultron logo */}
            <div className="flex justify-center mb-8">
              <Image
                src="/logo.png"
                alt="Ultron"
                width={80}
                height={80}
                className="animate-logo-spin rounded-2xl"
              />
            </div>

            <h1 className="text-3xl font-heading font-semibold text-white tracking-tight mb-4 text-center">
              {firstName ? `${firstName}, what are you working on?` : "What are you working on?"}
            </h1>

            {/* Pills row */}
            <div className="flex items-center justify-center gap-2 mb-3">
              {CATEGORY_PILLS.map(pill => {
                const Icon = pill.icon;
                const isActive = activePill === pill.label;
                return (
                  <button
                    key={pill.label}
                    onClick={() => setActivePill(isActive ? null : pill.label)}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all text-xs",
                      isActive
                        ? "border-[rgba(255,255,255,0.25)] text-white bg-[rgba(255,255,255,0.08)]"
                        : "border-[rgba(255,255,255,0.12)] text-[rgba(255,255,255,0.6)] hover:text-white hover:border-[rgba(255,255,255,0.2)] hover:bg-[rgba(255,255,255,0.04)]"
                    )}
                  >
                    <Icon className="w-3 h-3" />
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Suggestion dropdown — appears when a pill is active */}
            {activePill && (() => {
              const pill = CATEGORY_PILLS.find(p => p.label === activePill);
              if (!pill) return null;
              const Icon = pill.icon;
              return (
                <div className="mb-3 border border-[rgba(255,255,255,0.08)] rounded-xl bg-[rgba(255,255,255,0.02)] overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2 text-[rgba(255,255,255,0.4)]">
                      <Icon className="w-3.5 h-3.5" />
                      <span className="text-xs font-medium">{pill.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePill(null)}
                      className="text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="border-t border-[rgba(255,255,255,0.06)]">
                    {pill.suggestions.map((suggestion, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setInput(suggestion.prompt);
                          setActivePill(null);
                          setTimeout(() => {
                            textareaRef.current?.focus();
                            autoResizeTextarea();
                          }, 0);
                        }}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-left text-sm text-[rgba(255,255,255,0.6)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors group"
                      >
                        <span>{suggestion.label}</span>
                        <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[rgba(255,255,255,0.3)]" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Onboarding wizard trigger — only show if not dismissed */}
            {!profileData?.onboarding_wizard_dismissed && (
              <div className="mt-4">
                <button
                  onClick={() => setOnboardingWizardOpen(true)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.04)] transition-colors group w-full"
                >
                  <span className="text-xs text-[rgba(255,255,255,0.55)] group-hover:text-[rgba(255,255,255,0.8)] transition-colors">
                    Here are the fastest ways to get value from Ultron
                  </span>
                  <div className="flex-1" />
                  <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.4)] group-hover:text-[rgba(255,255,255,0.7)] transition-colors" />
                </button>
              </div>
            )}
          </div>
        ) : (
        <>
        {/* Chat collapse/expand toggle */}
        <div className="max-w-3xl mx-auto mb-3">
          <button
            onClick={() => setChatCollapsed(!chatCollapsed)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.04)] transition-colors group w-full"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
            <span className="text-xs text-[rgba(255,255,255,0.35)] group-hover:text-[rgba(255,255,255,0.6)] transition-colors">
              {chatCollapsed ? `Show conversation (${messages.length} messages)` : "Hide conversation"}
            </span>
            <div className="flex-1" />
            {chatCollapsed ? (
              <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.25)] group-hover:text-[rgba(255,255,255,0.5)] transition-colors" />
            ) : (
              <ChevronUp className="w-3 h-3 text-[rgba(255,255,255,0.25)] group-hover:text-[rgba(255,255,255,0.5)] transition-colors" />
            )}
          </button>
        </div>
        {!chatCollapsed && (
        <div className="max-w-3xl mx-auto space-y-5">
          {messages.map((msg) => {
            const isCreditError = msg.content.startsWith("__CREDIT_ERROR__");
            const creditErrorText = isCreditError ? msg.content.replace("__CREDIT_ERROR__", "") : "";
            const isDailyLimit = msg.content.startsWith("__DAILY_LIMIT__");
            const dailyLimitText = isDailyLimit ? msg.content.replace("__DAILY_LIMIT__", "") : "";

            if (isCreditError) {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-[#EF4444] max-w-[90%]">
                    <AlertCircle className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-white">{creditErrorText}</p>
                      <button
                        onClick={() => window.dispatchEvent(new CustomEvent("ultron:open-settings-tab"))}
                        className="text-sm text-white/80 hover:text-white transition-colors mt-1 inline-block font-medium underline"
                      >
                        Add Credits
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            if (isDailyLimit) {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="px-4 py-2 rounded-lg bg-[rgba(255,255,255,0.06)]">
                    <span className="text-xs text-[rgba(255,255,255,0.7)]">
                      {dailyLimitText}{" · "}
                      <button
                        onClick={() => window.dispatchEvent(new CustomEvent("ultron:open-settings-tab"))}
                        className="text-white hover:underline transition-colors font-medium"
                      >
                        Upgrade to Max
                      </button>
                    </span>
                  </div>
                </div>
              );
            }

            const isMsgStreaming = msg.id === streamingMsgId;

            return (
              <div
                key={msg.id}
                data-message-id={msg.id}
                className={cn("flex gap-3 transition-all duration-500", msg.role === "user" ? "justify-end" : "justify-start")}
              >
                {/* Message content */}
                <div className={cn(
                  msg.role === "user"
                    ? "message-bubble max-w-[85%]"
                    : "w-full pl-1 group/msg"
                )}>
                  {msg.content ? (
                    msg.role === "assistant" ? (
                      <>
                        {/* ExecutionPlanMessage auto-trigger removed — it was
                            legacy v1 spillover that hijacked any response
                            mentioning 2+ agent names into a plan layout with
                            Approve&Run/Upgrade buttons. The intended UX is
                            quick-reply pills via <!--quick-replies:[...]-->.
                            The component + isExecutionPlan helper remain
                            dormant in case we ever want to re-wire it via
                            an explicit marker. */}
                        <ClaudeCodeMessage
                          content={msg.content.replace(/<!--(?:quick-replies|multi-select):[\s\S]*?-->/g, "").trim()}
                          toolActivity={msg.toolActivity || []}
                          isStreaming={isMsgStreaming}
                          messageId={msg.id}
                          createdAt={msg.created_at}
                        />
                        {/* Quick Reply Chips — L-tree style, compact */}
                        {(() => {
                          const isLastAssistant = msg.id === [...messages].reverse().find(m => m.role === "assistant")?.id;
                          if (!isLastAssistant || isMsgStreaming || usedChipMsgIds.has(msg.id)) return null;
                          const { quickReplies } = parseQuickReplies(msg.content);
                          if (quickReplies.length === 0) return null;

                          return (
                            <div className="mt-2 pl-[22px] ml-[7px] space-y-1.5">
                              {quickReplies.map((qr, qrIdx) => (
                                <div key={qrIdx} className="flex flex-wrap items-center gap-1.5">
                                  {qr.options.map((opt) => {
                                    const isSelected = qr.multi && multiSelections.has(opt);
                                    return (
                                      <button
                                        key={opt}
                                        onClick={() => {
                                          if (qr.multi) {
                                            setMultiSelections(prev => {
                                              const next = new Set(prev);
                                              if (next.has(opt)) next.delete(opt); else next.add(opt);
                                              return next;
                                            });
                                          } else {
                                            setUsedChipMsgIds(prev => new Set(prev).add(msg.id));
                                            sendMessage(opt);
                                          }
                                        }}
                                        className={cn(
                                          "inline-flex items-center gap-1 text-[12px] leading-[22px] px-2 py-0.5 rounded transition-all",
                                          isSelected
                                            ? "bg-white text-[#0A0A0A]"
                                            : "bg-white/[0.06] text-white/70 hover:bg-white/[0.12] hover:text-white"
                                        )}
                                      >
                                        {isSelected && <Check className="w-2.5 h-2.5" />}
                                        {opt}
                                      </button>
                                    );
                                  })}
                                  {qr.multi && multiSelections.size > 0 && (
                                    <button
                                      onClick={() => {
                                        const selected = Array.from(multiSelections).join(", ");
                                        setUsedChipMsgIds(prev => new Set(prev).add(msg.id));
                                        setMultiSelections(new Set());
                                        sendMessage(selected);
                                      }}
                                      className="inline-flex items-center text-[12px] leading-[22px] px-2 py-0.5 rounded bg-white/[0.06] text-white/50 hover:bg-white/[0.12] hover:text-white transition-all"
                                    >
                                      <ArrowRight className="w-2.5 h-2.5 mr-1" />
                                      Confirm
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                        {/* Message actions — visible on hover */}
                        {!isMsgStreaming && msg.content.length > 20 && (
                          <div className="flex items-center gap-1 mt-1 opacity-0 group-hover/msg:opacity-100 transition-opacity">
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(msg.content.replace(/<!--(?:quick-replies|multi-select):[\s\S]*?-->/g, "").trim());
                                setCopiedMsgId(msg.id);
                                setTimeout(() => setCopiedMsgId(null), 1500);
                              }}
                              className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.05)] transition-all"
                              title="Copy message"
                            >
                              {copiedMsgId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copiedMsgId === msg.id ? "Copied" : "Copy"}
                            </button>
                            {!/__(?:SEQUENCE_BUILDER|POST_WIZARD|DECK_CAROUSEL|DOC_DOWNLOAD)__/.test(msg.content) && (
                              <button
                                onClick={() => handlePinMessage(msg.id, msg.content)}
                                disabled={pinnedMessageIds.has(msg.id) || pinningId === msg.id}
                                className={cn(
                                  "flex items-center gap-1 px-2 py-1 rounded-md text-[10px] transition-all",
                                  pinnedMessageIds.has(msg.id)
                                    ? "text-[#DA4E24] bg-[rgba(218,78,36,0.1)]"
                                    : "text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.05)]"
                                )}
                                title={pinnedMessageIds.has(msg.id) ? "Saved to memory" : "Save to memory"}
                              >
                                <Bookmark className={cn("w-3 h-3", pinnedMessageIds.has(msg.id) && "fill-current")} />
                                {pinningId === msg.id ? "Saving..." : pinnedMessageIds.has(msg.id) ? "Saved" : "Save to memory"}
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-sm whitespace-pre-wrap break-words leading-relaxed text-white">
                        {msg.attachedFiles && msg.attachedFiles.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-2">
                            {msg.attachedFiles.map((f, i) => (
                              f.preview ? (
                                <img key={i} src={f.preview} alt={f.name} className="w-16 h-16 rounded-lg object-cover border border-[rgba(255,255,255,0.1)]" />
                              ) : (
                                <span key={i} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] text-[10px] text-[rgba(255,255,255,0.6)]">
                                  <FileText className="w-3 h-3" />{f.name}
                                </span>
                              )
                            ))}
                          </div>
                        )}
                        {msg.attachedMemories && msg.attachedMemories.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {msg.attachedMemories.map((m) => (
                              <span key={m.id} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[rgba(139,92,246,0.1)] border border-[rgba(139,92,246,0.2)] text-[10px] text-[#A78BFA] font-medium">
                                <Brain className="w-3 h-3" />
                                <span className="max-w-[200px] truncate">{m.text}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {msg.content}
                      </div>
                    )
                  ) : null}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
        )}
        </>
        )}
      </div>


      {/* Sticky streaming status — above input bar */}
      {streaming && (
        <div className="px-6">
          <div className="max-w-3xl mx-auto pl-1">
            <span className="text-sm font-medium text-[#DA4E24] animate-pulse">
              {streamStatus || STREAMING_MESSAGES[thinkingIndex % STREAMING_MESSAGES.length]}
            </span>
          </div>
        </div>
      )}

      {/* Input bar */}
      <div className="px-6 pb-3 pt-2 flex-shrink-0">
        <div className="max-w-3xl mx-auto">
          {/* Low balance warning banner */}
          {lowBalance && !dailyLimitReached && (
            <div className="mb-2 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EF4444]">
              <AlertCircle className="w-3.5 h-3.5 text-white flex-shrink-0" />
              <span className="text-xs font-medium text-white">
                Credits running low.{" "}
                <button onClick={() => window.dispatchEvent(new CustomEvent("ultron:open-settings-tab"))} className="text-white underline hover:text-white/80">
                  Add more
                </button>
              </span>
            </div>
          )}

          {/* Daily limit — clean single-line banner */}
          {dailyLimitReached && (
            <div className="mb-2 flex items-center justify-between px-4 py-2 rounded-xl bg-[rgba(255,255,255,0.04)]">
              <span className="text-xs text-[rgba(255,255,255,0.5)]">
                Daily limit reached{" · "}
                <button onClick={() => window.dispatchEvent(new CustomEvent("ultron:open-settings-tab"))} className="text-[rgba(255,255,255,0.7)] hover:text-white underline transition-colors">
                  Upgrade to Max
                </button>
              </span>
              <button
                onClick={() => setDailyLimitReached(false)}
                className="text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.5)] transition-colors ml-3"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Credits exhausted — clean single-line banner for Max users */}
          {creditsExhausted && !dailyLimitReached && (
            <div className="mb-2 flex items-center justify-between px-4 py-2 rounded-xl bg-[rgba(255,255,255,0.04)]">
              <span className="text-xs text-[rgba(255,255,255,0.5)]">
                Out of credits{" · "}
                <button onClick={() => window.dispatchEvent(new CustomEvent("ultron:open-settings-tab"))} className="text-[rgba(255,255,255,0.7)] hover:text-white underline transition-colors">
                  Buy more
                </button>
              </span>
              <button
                onClick={() => setCreditsExhausted(false)}
                className="text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.5)] transition-colors ml-3"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Unified chatbox — single rounded box */}
          <div className={cn(
            "border rounded-2xl transition-colors relative",
            (dailyLimitReached || creditsExhausted)
              ? "border-[rgba(255,255,255,0.06)]"
              : "border-[rgba(255,255,255,0.12)]"
          )}>
            {/* Collapsible Configurations */}
            <button
              type="button"
              onClick={() => setProfileContextExpanded(!profileContextExpanded)}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-[rgba(255,255,255,0.02)] transition-colors group rounded-t-2xl"
            >
              <ChevronDown className={cn(
                "w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] transition-transform flex-shrink-0",
                !profileContextExpanded && "-rotate-90"
              )} />
              <span className="text-sm text-[rgba(255,255,255,0.7)] group-hover:text-white transition-colors font-medium">
                Configurations
              </span>
              <div className="flex-1" />
              {profileContextExpanded && (
                <span
                  onClick={(e) => { e.stopPropagation(); setProfileModalOpen(true); setProfileContextExpanded(false); }}
                  className="text-sm text-[#DA4E24] hover:text-[#E8622C] transition-colors cursor-pointer font-medium"
                >
                  Edit Profile
                </span>
              )}
            </button>

            {/* Expanded configuration details */}
            {profileContextExpanded && (
              <div className="px-5 pb-4 pt-1">
                <div className="grid grid-cols-2 gap-x-8 gap-y-3">
                  {/* ICP */}
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <UserCheck className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                      <span className="text-sm text-white font-medium">{ICPS.find(p => p.id === profileData?.icp_template)?.label || "Not set"}</span>
                    </div>
                    <span className="text-xs text-[rgba(255,255,255,0.5)] pl-[22px]">{ICPS.find(p => p.id === profileData?.icp_template)?.buyers || "Select your ICP"}</span>
                  </div>
                  {/* Tone */}
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <Megaphone className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                      <span className="text-sm text-white font-medium">{TONES.find(p => p.id === profileData?.voice_tone)?.label || "Not set"}</span>
                    </div>
                    <span className="text-xs text-[rgba(255,255,255,0.5)] pl-[22px]">{TONES.find(p => p.id === profileData?.voice_tone)?.sub || "Select your tone"}</span>
                  </div>
                  {/* Industry */}
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <Briefcase className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                      <span className="text-sm text-white font-medium">{INDUSTRIES.find(p => p.id === profileData?.industry)?.label || "Not set"}</span>
                    </div>
                    <span className="text-xs text-[rgba(255,255,255,0.5)] pl-[22px]">{INDUSTRIES.find(p => p.id === profileData?.industry)?.sub || "Select your industry"}</span>
                  </div>
                  {/* Strategy */}
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <Target className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                      <span className="text-sm text-white font-medium">{STRATEGIES.find(p => p.id === profileData?.strategy)?.label || "Not set"}</span>
                    </div>
                    <span className="text-xs text-[rgba(255,255,255,0.5)] pl-[22px]">{STRATEGIES.find(p => p.id === profileData?.strategy)?.sub || "Select your strategy"}</span>
                  </div>
                </div>
                {/* Sales Copilot + Publishing channels row */}
                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[rgba(255,255,255,0.06)] flex-wrap">
                  <button
                    type="button"
                    onClick={() => { setCopilotOpen(!copilotOpen); setCanvasOpen(false); setSessionsModalOpen(false); }}
                    className="flex items-center gap-2 transition-colors"
                  >
                    <Target className={cn("w-3.5 h-3.5", copilotOpen ? "text-[#DA4E24]" : "text-[rgba(255,255,255,0.4)]")} />
                    <span className={cn("text-sm font-medium", copilotOpen ? "text-white" : "text-[rgba(255,255,255,0.5)]")}>Sales Copilot</span>
                    <div className={cn(
                      "w-7 h-4 rounded-full relative transition-colors",
                      copilotOpen ? "bg-[#DA4E24]" : "bg-[rgba(255,255,255,0.15)]"
                    )}>
                      <div className={cn(
                        "absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all",
                        copilotOpen ? "left-[14px]" : "left-0.5"
                      )} />
                    </div>
                  </button>
                  <div className="w-px h-4 bg-[rgba(255,255,255,0.08)] mx-1" />
                  {/* GitHub repo picker trigger */}
                  {connectedIntegrations.has("github") ? (
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      {/* When active branch exists: show ONLY branch info (like Claude Code web) */}
                      {activeBranch ? (
                        <>
                          <GitBranch className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] shrink-0" />
                          <span className="text-sm font-medium text-[rgba(255,255,255,0.5)]">{activeBranch.baseBranch}</span>
                          <span className="text-sm text-[rgba(255,255,255,0.3)]">←</span>
                          <span className="text-sm font-medium text-white">{activeBranch.branch}</span>
                          {diffStats && (
                            <button
                              type="button"
                              onClick={() => window.open(`https://github.com/${activeBranch.repo}/compare/${activeBranch.baseBranch}...${activeBranch.branch}`, "_blank")}
                              className="flex items-center gap-1 px-2 py-0.5 rounded-md text-sm font-medium bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.18)] transition-colors"
                              title="View diff on GitHub"
                            >
                              <span className="text-green-400">+{diffStats.added}</span>
                              <span className="text-[rgba(255,255,255,0.2)] mx-0.5"> </span>
                              <span className="text-red-400">-{diffStats.removed}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => { setActiveBranch(null); setDiffStats(null); }}
                            className="text-[rgba(255,255,255,0.2)] hover:text-white transition-colors text-base leading-none"
                          >
                            &times;
                          </button>
                        </>
                      ) : (
                        /* No active branch: show repo picker */
                        <>
                          <button
                            type="button"
                            onClick={() => { setRepoPickerOpen(p => !p); setRepoSearch(""); setCreatePrOpen(false); setBranchPickerRepo(null); }}
                            className={cn(
                              "flex items-center gap-1.5 text-sm font-medium transition-colors",
                              repoPickerOpen ? "text-white" : selectedRepo ? "text-white" : "text-[rgba(255,255,255,0.5)] hover:text-white"
                            )}
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                            {selectedRepo
                              ? <span>{selectedRepo.split("/")[1]}{selectedBranch && selectedBranch !== githubRepos.find(r => r.full_name === selectedRepo)?.default_branch ? <span className="text-[rgba(255,255,255,0.45)] font-normal"> :{selectedBranch}</span> : null}</span>
                              : <span className="font-normal">{githubRepos.length === 0 ? "Loading repos..." : "Select repo"}</span>
                            }
                          </button>
                          {selectedRepo && (
                            <button
                              type="button"
                              onClick={() => { setSelectedRepo(null); setSelectedBranch(null); setActiveBranch(null); setDiffStats(null); }}
                              className="text-[rgba(255,255,255,0.25)] hover:text-white transition-colors text-base leading-none"
                            >
                              &times;
                            </button>
                          )}
                        </>
                      )}

                      <div className="flex-1" />

                      {/* Create PR — always right-aligned when repo is selected */}
                      {selectedRepo && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => { setCreatePrOpen(p => !p); setRepoPickerOpen(false); }}
                            className="flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-md bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.7)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-colors"
                          >
                            Create PR
                            <ChevronDown className={cn("w-3 h-3 transition-transform", createPrOpen && "rotate-180")} />
                          </button>
                          {createPrOpen && (
                            <div className="absolute bottom-full right-0 mb-1 w-52 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden py-1">
                              {["Create PR", "Create draft PR", "Manually create PR"].map(label => (
                                <button
                                  key={label}
                                  type="button"
                                  onClick={() => setCreatePrOpen(false)}
                                  className="w-full text-left px-4 py-2.5 text-sm text-[rgba(255,255,255,0.8)] hover:bg-[rgba(255,255,255,0.06)] hover:text-white transition-colors"
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        const { data: { session } } = await supabase.auth.getSession();
                        if (!session?.access_token) return;
                        const oauthUrl = `/api/integrations/oauth?provider=github&token=${session.access_token}`;
                        const popup = window.open(oauthUrl, "ultron-oauth-github", "width=600,height=700,popup=yes");
                        const handler = (e: MessageEvent) => {
                          try {
                            const msg = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
                            if (msg.type === "ultron:oauth-success" && msg.provider === "github") {
                              setConnectedIntegrations(prev => { const n = new Set(prev); n.add("github"); return n; });
                              popup?.close();
                              window.removeEventListener("message", handler);
                            }
                          } catch { /* ignore */ }
                        };
                        window.addEventListener("message", handler);
                        setTimeout(() => window.removeEventListener("message", handler), 300000);
                      }}
                      className="flex items-center gap-1.5 text-sm text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Connect GitHub
                    </button>
                  )}
                </div>
              </div>
            )}
            <form onSubmit={handleSubmit}>

              {/* Template variable picker */}
              {pickerVars.length > 0 && pickerTemplate && (
                <TemplatePicker
                  variables={pickerVars}
                  onSubmit={(values) => {
                    const finalPrompt = substituteVariables(pickerTemplate, values);
                    setPickerVars([]);
                    setPickerTemplate(null);
                    sendMessage(finalPrompt);
                  }}
                  onCancel={() => {
                    setPickerVars([]);
                    setPickerTemplate(null);
                    setSelectedCanvas(null);
                  }}
                />
              )}

              {/* GitHub repo picker panel */}
              {repoPickerOpen && githubRepos.length > 0 && (
                <div className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden">

                  {/* Header — changes between repo search and branch filter */}
                  <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.08)] flex items-center gap-3">
                    {branchPickerRepo ? (
                      <>
                        <button type="button" onClick={() => setBranchPickerRepo(null)} className="text-[rgba(255,255,255,0.4)] hover:text-white transition-colors text-sm shrink-0">← back</button>
                        <span className="text-sm text-[rgba(255,255,255,0.5)] flex-1">Branches for <span className="text-white font-medium">{branchPickerRepo.split("/")[1]}</span></span>
                        <input autoFocus type="text" placeholder="Filter..." value={branchSearch} onChange={e => setBranchSearch(e.target.value)}
                          className="bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded px-2 py-1 text-sm text-white placeholder-[rgba(255,255,255,0.25)] outline-none w-28" />
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 flex-1 bg-[rgba(255,255,255,0.04)] rounded-lg px-3 py-1.5">
                          <Search className="w-3.5 h-3.5 text-[rgba(255,255,255,0.25)] shrink-0" />
                          <input autoFocus type="text" placeholder="Search repositories..." value={repoSearch} onChange={e => setRepoSearch(e.target.value)}
                            className="bg-transparent text-sm text-white placeholder-[rgba(255,255,255,0.3)] outline-none flex-1 min-w-0" />
                        </div>
                        <button type="button" onClick={() => { setRepoPickerOpen(false); setBranchPickerRepo(null); }} className="text-[rgba(255,255,255,0.25)] hover:text-white transition-colors text-lg leading-none">&times;</button>
                      </>
                    )}
                  </div>

                  {/* Body — repos OR branches, never both */}
                  {branchPickerRepo ? (
                    <div className="max-h-64 overflow-y-auto">
                      {repoBranches.filter(b => b.toLowerCase().includes(branchSearch.toLowerCase())).map(b => (
                        <button key={b} type="button"
                          onClick={() => { setSelectedRepo(branchPickerRepo); setSelectedBranch(b); setBranchPickerRepo(null); setRepoPickerOpen(false); }}
                          className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[rgba(255,255,255,0.04)] transition-colors"
                        >
                          <GitBranch className="w-4 h-4 text-[rgba(255,255,255,0.35)] shrink-0" />
                          <span className="text-sm text-white">{b}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto">
                      {githubRepos.filter(r => r.full_name.toLowerCase().includes(repoSearch.toLowerCase())).map((r, i) => (
                        <button key={r.full_name} type="button"
                          onClick={async () => {
                            setBranchPickerRepo(r.full_name);
                            setRepoBranches([r.default_branch]);
                            setBranchSearch("");
                            try {
                              const { data: { session } } = await supabase.auth.getSession();
                              if (session?.access_token) {
                                const res = await fetch(`/api/integrations/github/branches?repo=${encodeURIComponent(r.full_name)}`, { headers: { Authorization: `Bearer ${session.access_token}` } });
                                if (res.ok) { const json = await res.json(); setRepoBranches(json.branches || [r.default_branch]); }
                              }
                            } catch { /* keep default */ }
                          }}
                          className={cn("w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors", selectedRepo === r.full_name ? "bg-[rgba(218,78,36,0.08)]" : i === 0 ? "bg-[rgba(255,255,255,0.06)]" : "hover:bg-[rgba(255,255,255,0.03)]")}
                        >
                          <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border", selectedRepo === r.full_name ? "bg-[rgba(218,78,36,0.15)] border-[rgba(218,78,36,0.3)]" : "bg-[rgba(255,255,255,0.06)] border-[rgba(255,255,255,0.1)]")}>
                            <GitBranch className={cn("w-4 h-4", selectedRepo === r.full_name ? "text-[#DA4E24]" : "text-[rgba(255,255,255,0.7)]")} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-white">{r.full_name.split("/")[1]}</span>
                              {r.private && <span className="text-[10px] text-[rgba(255,255,255,0.3)] border border-[rgba(255,255,255,0.12)] rounded-md px-1.5 py-0.5">Private</span>}
                            </div>
                            <span className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5 block">{r.full_name.split("/")[0]} · {r.default_branch}</span>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-[rgba(255,255,255,0.2)] flex-shrink-0" />
                        </button>
                      ))}
                      {githubRepos.filter(r => r.full_name.toLowerCase().includes(repoSearch.toLowerCase())).length === 0 && (
                        <div className="text-center py-8 text-sm text-[rgba(255,255,255,0.3)]">No repositories found</div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Textarea */}
              <div
                className={cn("px-4 pt-2 pb-2", (dailyLimitReached || creditsExhausted) && "opacity-50")}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); handleFileUpload(e.dataTransfer.files); }}
              >
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInput(val);
                    autoResizeTextarea();
                    // Detect "/" at start of input for slash commands
                    if (val === "/") {
                      setSlashOpen(true);
                      setSlashFilter("");
                      setSlashSelectedIdx(0);
                      setProfileContextExpanded(false);
                    } else if (val.startsWith("/") && !val.includes(" ")) {
                      setSlashOpen(true);
                      setSlashFilter(val.slice(1));
                      setSlashSelectedIdx(0);
                      setProfileContextExpanded(false);
                    } else if (slashOpen && !val.startsWith("/")) {
                      setSlashOpen(false);
                      setSlashFilter("");
                      setSlashSubMenu(null);
                    }
                  }}
                  onKeyDown={handleKeyDown}
                  onPaste={(e) => {
                    const items = e.clipboardData?.items;
                    if (!items) return;
                    const files: File[] = [];
                    for (const item of Array.from(items)) {
                      if (item.kind === "file") {
                        const file = item.getAsFile();
                        if (file) files.push(file);
                      }
                    }
                    if (files.length > 0) {
                      e.preventDefault();
                      const dt = new DataTransfer();
                      files.forEach(f => dt.items.add(f));
                      handleFileUpload(dt.files);
                    }
                  }}
                  placeholder={dailyLimitReached ? "Daily limit reached — upgrade to continue" : creditsExhausted ? "Out of credits — buy more in Settings" : "Message Ultron or type / to assign agents"}
                  rows={1}
                  className="w-full bg-transparent text-white placeholder-[rgba(255,255,255,0.45)] resize-none text-sm outline-none min-h-[32px] max-h-[160px] leading-relaxed"
                  disabled={chatDisabled}
                />
              </div>

              {/* Attachment chips (Files + Memory + Leads + Content) */}
              {(attachedFiles.length > 0 || selectedMemories.length > 0 || selectedLeads.length > 0 || selectedContentPosts.length > 0) && (
                <div className="flex flex-wrap gap-1.5 px-4 pb-2">
                  {attachedFiles.map(file => {
                    const brainLabel =
                      file.brainStatus === "saving" ? "Saving to Brain…" :
                      file.brainStatus === "saved" ? "✓ Added to Brain" :
                      file.brainStatus === "duplicate" ? "✓ Already in Brain" :
                      file.brainStatus === "error" ? "! Brain save failed" :
                      file.brainStatus === "skipped" ? "Not saved to Brain" :
                      null;
                    const brainTitle = file.brainError || brainLabel || "";
                    return (
                      <span
                        key={file.id}
                        title={brainTitle}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[rgba(218,78,36,0.1)] border border-[rgba(218,78,36,0.2)] text-[10px] text-[#DA4E24] font-medium"
                      >
                        {file.preview ? (
                          <img src={file.preview} alt="" className="w-4 h-4 rounded object-cover" />
                        ) : (
                          <FileText className="w-2.5 h-2.5" />
                        )}
                        <span className="max-w-[120px] truncate">{file.name}</span>
                        {brainLabel && (
                          <span
                            className={cn(
                              "ml-0.5 text-[9px] font-normal opacity-80",
                              file.brainStatus === "error" && "text-red-400",
                              file.brainStatus === "saving" && "text-[#A78BFA]"
                            )}
                          >
                            {brainLabel}
                          </span>
                        )}
                        <button type="button" onClick={() => setAttachedFiles(prev => prev.filter(f => f.id !== file.id))} className="ml-0.5 hover:text-white transition-colors">
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    );
                  })}
                  {selectedMemories.map(mem => (
                    <span key={mem.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[rgba(139,92,246,0.1)] border border-[rgba(139,92,246,0.2)] text-[10px] text-[#A78BFA] font-medium">
                      <Brain className="w-2.5 h-2.5" />
                      <span className="max-w-[120px] truncate">{mem.text}</span>
                      <button type="button" onClick={() => toggleMemory(mem)} className="ml-0.5 hover:text-white transition-colors">
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                  {selectedLeads.map(lead => (
                    <span key={lead.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[rgba(59,130,246,0.1)] border border-[rgba(59,130,246,0.2)] text-[10px] text-[#60A5FA] font-medium">
                      <Users className="w-2.5 h-2.5" />
                      <span className="max-w-[120px] truncate">{lead.name || lead.company || lead.email || "Lead"}</span>
                      <button type="button" onClick={() => toggleLead(lead)} className="ml-0.5 hover:text-white transition-colors">
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                  {selectedContentPosts.map(post => (
                    <span key={post.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[rgba(218,78,36,0.1)] border border-[rgba(218,78,36,0.2)] text-[10px] text-[#DA4E24] font-medium">
                      <Newspaper className="w-2.5 h-2.5" />
                      <span className="max-w-[120px] truncate">{post.plain_text?.slice(0, 30) || "Post"}</span>
                      <button type="button" onClick={() => toggleContentPost(post)} className="ml-0.5 hover:text-white transition-colors">
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Slash command agent selector */}
              {slashOpen && (() => {
                // Sub-menu mode — show sequences for the selected agent
                if (slashSubMenu) {
                  const agent = AGENTS.find(a => a.id === slashSubMenu);
                  if (!agent?.sequences) return null;
                  const AgentIcon = agent.icon;
                  return (
                    <div className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden">
                      <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.08)] flex items-center gap-2.5">
                        <div className="w-6 h-6 rounded-lg bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                          <AgentIcon className="w-3 h-3 text-[rgba(255,255,255,0.7)]" />
                        </div>
                        <span className="text-sm font-semibold text-white">{agent.label}</span>
                        <span className="text-xs text-[rgba(255,255,255,0.3)]">— {agent.description}</span>
                      </div>
                      {agent.sequences.map((seq, i) => (
                        <button
                          key={seq.id}
                          type="button"
                          onClick={() => selectSlashSequence(seq.prompt)}
                          className={cn(
                            "w-full flex items-start gap-3 px-4 py-3 text-left transition-colors",
                            i === slashSelectedIdx ? "bg-[rgba(255,255,255,0.06)]" : "hover:bg-[rgba(255,255,255,0.03)]",
                          )}
                          onMouseEnter={() => setSlashSelectedIdx(i)}
                        >
                          <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.2)] mt-0.5 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <span className="text-sm font-medium text-white block">{seq.label}</span>
                            <span className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5 block">{seq.description}</span>
                          </div>
                          {i === slashSelectedIdx && (
                            <span className="text-[10px] text-[rgba(255,255,255,0.3)] border border-[rgba(255,255,255,0.12)] rounded-md px-2 py-0.5 flex-shrink-0 font-medium mt-0.5">Enter</span>
                          )}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => { setSlashSubMenu(null); setSlashSelectedIdx(0); }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-left border-t border-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.03)] transition-colors"
                      >
                        <ArrowLeft className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
                        <span className="text-xs text-[rgba(255,255,255,0.35)]">Back to agents</span>
                      </button>
                    </div>
                  );
                }

                // Main agent list
                const filtered = AGENTS.filter(a => !slashFilter || a.label.toLowerCase().includes(slashFilter.toLowerCase()) || a.description.toLowerCase().includes(slashFilter.toLowerCase()) || a.id.includes(slashFilter.toLowerCase()));
                return (
                <div className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.08)]">
                    <span className="text-sm font-semibold text-white">Assign to Agent</span>
                  </div>
                  {filtered.map((agent, i) => {
                      const Icon = agent.icon;
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          onClick={() => selectSlashAgent(agent)}
                          className={cn(
                            "w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors",
                            i === slashSelectedIdx ? "bg-[rgba(255,255,255,0.06)]" : "hover:bg-[rgba(255,255,255,0.03)]",
                          )}
                          onMouseEnter={() => setSlashSelectedIdx(i)}
                        >
                          <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                            <Icon className="w-4 h-4 text-[rgba(255,255,255,0.7)]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-white">{agent.label}</span>
                              <span className="text-xs text-[rgba(255,255,255,0.3)] font-mono">/{agent.id}</span>
                            </div>
                            <span className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5 block">{agent.description}</span>
                          </div>
                          {agent.sequences && (
                            <ChevronRight className="w-3.5 h-3.5 text-[rgba(255,255,255,0.2)] flex-shrink-0" />
                          )}
                          {!agent.sequences && i === slashSelectedIdx && (
                            <span className="text-[10px] text-[rgba(255,255,255,0.3)] border border-[rgba(255,255,255,0.12)] rounded-md px-2 py-0.5 flex-shrink-0 font-medium">Enter</span>
                          )}
                        </button>
                      );
                    })}
                  {filtered.length === 0 && (
                    <div className="text-center py-8 text-sm text-[rgba(255,255,255,0.3)]">No matching agent</div>
                  )}
                </div>
                );
              })()}

              {/* Templates two-panel modal */}
              {canvasOpen && (() => {
                const categoryTemplates = getTemplatesByCategory(selectedCategoryId);
                return (
                <div ref={canvasRef} className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden">
                  {/* Header */}
                  <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.08)]">
                    <span className="text-sm font-semibold text-white">Templates</span>
                  </div>
                  {/* Two-panel layout */}
                  <div className="flex" style={{ minHeight: "320px" }}>
                    {/* Left panel — categories */}
                    <div className="flex flex-col" style={{ width: "210px" }}>
                      {TEMPLATE_CATEGORIES.map((cat) => {
                        const CatIcon = cat.icon;
                        const isActive = selectedCategoryId === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setSelectedCategoryId(cat.id)}
                            className={cn(
                              "w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors",
                              isActive ? "bg-[rgba(255,255,255,0.06)]" : "hover:bg-[rgba(255,255,255,0.03)]",
                            )}
                          >
                            <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                              <CatIcon className="w-4 h-4 text-[rgba(255,255,255,0.7)]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-sm font-medium text-white block">{cat.label}</span>
                              <span className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5 block">{cat.description}</span>
                            </div>
                            {isActive && (
                              <ChevronRight className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] flex-shrink-0" />
                            )}
                          </button>
                        );
                      })}
                      {/* Assessment button — below categories */}
                      <div className="mt-auto border-t border-[rgba(255,255,255,0.08)]">
                        <button
                          type="button"
                          onClick={() => {
                            setCanvasOpen(false);
                            setShowAssessment(true);
                          }}
                          className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[rgba(255,255,255,0.03)]"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                            <Zap className="w-4 h-4 text-[rgba(255,255,255,0.7)]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <span className="text-sm font-medium text-white block">Assessment</span>
                            <span className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5 block">Find your growth stage</span>
                          </div>
                        </button>
                      </div>
                    </div>
                    {/* Vertical divider */}
                    <div className="w-px bg-[rgba(255,255,255,0.08)]" />
                    {/* Right panel — templates for selected category */}
                    <div className="flex-1 overflow-y-auto" style={{ maxHeight: "380px" }}>
                      {categoryTemplates.map((tmpl, i) => {
                        const TmplIcon = TEMPLATE_ICON_MAP[tmpl.icon] || FileText;
                        return (
                          <button
                            key={tmpl.id}
                            type="button"
                            onClick={() => {
                              setSelectedCanvas(tmpl.canvasType);
                              setSelectedTemplateName(tmpl.name);
                              setCanvasOpen(false);
                              // Build a rich prompt with defaultData context
                              // Store template defaultData separately — sent to API, not embedded in message
                              setSelectedTemplateData(tmpl.defaultData || null);
                              if (tmpl.variables && tmpl.variables.length > 0) {
                                const varPlaceholders = tmpl.variables.map(v => `[${v.key}]`).join(", ");
                                const fullPrompt = `Create a ${tmpl.name} for ${varPlaceholders}. ${tmpl.description}`;
                                const pickerVariables: TemplateVariable[] = tmpl.variables.map(v => ({
                                  key: v.key,
                                  label: v.label,
                                  type: v.type as TemplateVariable["type"],
                                  options: v.options,
                                  placeholder: v.default ? `e.g. ${v.default}` : `Enter ${v.label.toLowerCase()}...`,
                                }));
                                setPickerTemplate(fullPrompt);
                                setPickerVars(pickerVariables);
                                setInput("");
                              } else {
                                const prompt = `Create a ${tmpl.name}. ${tmpl.description}`;
                                if (!input.trim()) {
                                  setInput(prompt);
                                  setTimeout(() => textareaRef.current?.focus(), 0);
                                }
                                setPickerTemplate(null);
                                setPickerVars([]);
                              }
                            }}
                            className={cn(
                              "w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[rgba(255,255,255,0.03)]",
                              i < categoryTemplates.length - 1 && "border-b border-[rgba(255,255,255,0.04)]",
                            )}
                          >
                            <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                              <TmplIcon className="w-4 h-4 text-[rgba(255,255,255,0.7)]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-sm font-medium text-white block">{tmpl.name}</span>
                              <span className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5 block truncate">{tmpl.description}</span>
                            </div>
                          </button>
                        );
                      })}
                      {categoryTemplates.length === 0 && (
                        <div className="text-center py-8 text-sm text-[rgba(255,255,255,0.3)]">No templates yet</div>
                      )}
                    </div>
                  </div>
                </div>
                );
              })()}

              {/* Growth Assessment — inline panel above chat input */}
              {showAssessment && (
                <div ref={assessmentRef} className="absolute bottom-full left-0 right-0 mb-2 mx-4 z-50">
                  <GrowthAssessment
                    onClose={() => setShowAssessment(false)}
                    onComplete={(results) => {
                      setShowAssessment(false);

                      // Build a structured message with the assessment results
                      const dimLabels: Record<string, string> = {
                        icp_positioning: "ICP & Positioning",
                        sales_pipeline: "Sales & Pipeline",
                        marketing_gtm: "Marketing & GTM",
                        content_distribution: "Content & Distribution",
                        revenue_economics: "Revenue & Economics",
                        fundraising: "Fundraising",
                        team_operations: "Team & Operations",
                        growth_scalability: "Growth & Scalability",
                      };

                      const scoreLines = Object.entries(results.dimensions)
                        .map(([id, score]) => `- ${dimLabels[id] || id}: ${score}/100`)
                        .join("\n");

                      const assessmentMessage = [
                        `I just completed my Growth Assessment. Overall score: ${results.overallScore}/100.`,
                        "",
                        "Scores by dimension:",
                        scoreLines,
                        "",
                        "Analyze these results. Generate a radar chart showing all 8 dimensions, then give me a prioritized action plan focusing on my weakest areas. Be specific — tell me exactly what to do first.",
                      ].join("\n");

                      // Auto-select radar_chart canvas type
                      setSelectedCanvas("radar_chart");
                      setSelectedTemplateName(null);

                      // Send as a user message
                      sendMessage(assessmentMessage);
                    }}
                  />
                </div>
              )}

              {/* Sessions modal */}
              {sessionsModalOpen && (
                <div ref={sessionsModalRef} className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.08)] flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">All Projects</span>
                    <button type="button" onClick={() => { setSessionsModalOpen(false); window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "new" } })); }} className="text-xs text-[#DA4E24] hover:text-[#E8622C] font-medium transition-colors">+ New</button>
                  </div>
                  <div className="max-h-[320px] overflow-y-auto">
                    {sessionsList.map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => {
                          setSessionsModalOpen(false);
                          window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "select", id: session.id, department: (session as {department?: string}).department } }));
                        }}
                        className={cn(
                          "w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[rgba(255,255,255,0.03)]",
                          conversationId === session.id && "bg-[rgba(255,255,255,0.06)]"
                        )}
                      >
                        <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                          <MessageSquare className="w-4 h-4 text-[rgba(255,255,255,0.7)]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-medium text-white block truncate">{session.title || "New session"}</span>
                          <span className="text-xs text-[rgba(255,255,255,0.35)] mt-0.5 block">{new Date(session.updated_at).toLocaleDateString()}</span>
                        </div>
                        {conversationId === session.id && (
                          <span className="text-[10px] text-[rgba(255,255,255,0.3)] border border-[rgba(255,255,255,0.12)] rounded-md px-2 py-0.5 flex-shrink-0 font-medium">Active</span>
                        )}
                      </button>
                    ))}
                    {sessionsList.length === 0 && (
                      <div className="text-center py-8 text-sm text-[rgba(255,255,255,0.3)]">No sessions yet</div>
                    )}
                  </div>
                </div>
              )}

              {/* Sales Copilot panel */}
              <SalesCopilot
                ref={copilotRef}
                isOpen={copilotOpen}
                prospectName={profileData?.business_name || "Prospect"}
                onSendToChat={(msg) => { setCopilotOpen(false); copilotQuickRef.current = true; sendMessage(msg); }}
                onClose={() => setCopilotOpen(false)}
              />

              {/* Memory attachment panel */}
              {memoryPanelOpen && (
                <div ref={memoryPanelRef} className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 max-h-[420px] flex flex-col overflow-hidden">
                  <div className="flex items-center px-4 py-3 border-b border-[rgba(255,255,255,0.08)]">
                    <span className="text-sm font-semibold text-white">Attach Memory</span>
                    <div className="flex-1" />
                    <button
                      onClick={() => {
                        setMemoryPanelOpen(false);
                        window.dispatchEvent(new CustomEvent("ultron:switch-brain-memories"));
                      }}
                      className="text-xs text-[#DA4E24] hover:text-[#E8633D] transition-colors font-medium"
                    >
                      Go to Memory
                    </button>
                  </div>
                  <div className="px-4 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
                    <input
                      type="text"
                      value={memorySearch}
                      onChange={(e) => setMemorySearch(e.target.value)}
                      placeholder="Search memories..."
                      className="w-full bg-transparent text-sm text-white placeholder-[rgba(255,255,255,0.25)] outline-none"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    {memoryLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="w-4 h-4 border-2 border-[#A78BFA] border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : memoryItems.length === 0 ? (
                      <div className="text-center py-8 text-sm text-[rgba(255,255,255,0.3)]">No memories yet</div>
                    ) : (
                      memoryItems
                        .filter(m => !memorySearch || m.text.toLowerCase().includes(memorySearch.toLowerCase()) || m.tags.some(t => t.toLowerCase().includes(memorySearch.toLowerCase())))
                        .map(mem => {
                          const isSelected = selectedMemories.some(m => m.id === mem.id);
                          return (
                            <button
                              key={mem.id}
                              type="button"
                              onClick={() => toggleMemory(mem)}
                              className={cn(
                                "w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors",
                                isSelected ? "bg-[rgba(255,255,255,0.06)]" : "hover:bg-[rgba(255,255,255,0.03)]",
                              )}
                            >
                              <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                                <Brain className={cn("w-4 h-4", isSelected ? "text-[#A78BFA]" : "text-[rgba(255,255,255,0.7)]")} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={cn("text-sm font-medium line-clamp-1", isSelected ? "text-[#A78BFA]" : "text-white")}>{cleanTextForPreview(mem.text).slice(0, 150)}</p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-xs text-[rgba(255,255,255,0.45)]">{mem.agent}</span>
                                  {mem.tags.slice(0, 2).map(tag => (
                                    <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.3)]">{tag}</span>
                                  ))}
                                </div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-[#A78BFA] flex-shrink-0" />}
                            </button>
                          );
                        })
                    )}
                  </div>
                </div>
              )}

              {/* Leads attachment panel */}
              {leadsPanelOpen && (
                <div ref={leadsPanelRef} className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 max-h-[420px] flex flex-col overflow-hidden">
                  <div className="flex items-center px-4 py-3 border-b border-[rgba(255,255,255,0.08)]">
                    <span className="text-sm font-semibold text-white">Attach Leads</span>
                  </div>
                  <div className="px-4 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
                    <input
                      type="text"
                      value={leadsSearch}
                      onChange={(e) => setLeadsSearch(e.target.value)}
                      placeholder="Search leads..."
                      className="w-full bg-transparent text-sm text-white placeholder-[rgba(255,255,255,0.25)] outline-none"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    {leadsLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="w-4 h-4 border-2 border-[#60A5FA] border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : leadsItems.length === 0 ? (
                      <div className="text-center py-8 text-sm text-[rgba(255,255,255,0.3)]">No leads yet</div>
                    ) : (
                      leadsItems
                        .filter(l => {
                          if (!leadsSearch) return true;
                          const q = leadsSearch.toLowerCase();
                          return (l.name?.toLowerCase().includes(q) || l.company?.toLowerCase().includes(q) || l.email?.toLowerCase().includes(q) || l.title?.toLowerCase().includes(q));
                        })
                        .map(lead => {
                          const isSelected = selectedLeads.some(l => l.id === lead.id);
                          return (
                            <button
                              key={lead.id}
                              type="button"
                              onClick={() => toggleLead(lead)}
                              className={cn(
                                "w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors",
                                isSelected ? "bg-[rgba(255,255,255,0.06)]" : "hover:bg-[rgba(255,255,255,0.03)]",
                              )}
                            >
                              <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                                <User className={cn("w-4 h-4", isSelected ? "text-[#60A5FA]" : "text-[rgba(255,255,255,0.7)]")} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className={cn("text-sm font-medium", isSelected ? "text-[#60A5FA]" : "text-white")}>{lead.name || "—"}</span>
                                  {lead.score > 0 && (
                                    <span className={cn("text-xs font-medium", lead.score >= 80 ? "text-emerald-400" : lead.score >= 50 ? "text-amber-400" : "text-[rgba(255,255,255,0.3)]")}>
                                      {lead.score}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  {lead.title && <span className="text-xs text-[rgba(255,255,255,0.45)] truncate">{lead.title}</span>}
                                  {lead.title && lead.company && <span className="text-xs text-[rgba(255,255,255,0.15)]">·</span>}
                                  {lead.company && <span className="text-xs text-[rgba(255,255,255,0.45)] truncate">{lead.company}</span>}
                                </div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-[#60A5FA] flex-shrink-0" />}
                            </button>
                          );
                        })
                    )}
                  </div>
                </div>
              )}

              {/* Content attachment panel */}
              {contentPanelOpen && (
                <div ref={contentPanelRef} className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 max-h-[420px] flex flex-col overflow-hidden">
                  <div className="flex items-center px-4 py-3 border-b border-[rgba(255,255,255,0.08)]">
                    <span className="text-sm font-semibold text-white">Attach Content</span>
                    <div className="flex-1" />
                  </div>
                  <div className="px-4 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
                    <input
                      type="text"
                      value={contentSearch}
                      onChange={(e) => setContentSearch(e.target.value)}
                      placeholder="Search posts..."
                      className="w-full bg-transparent text-sm text-white placeholder-[rgba(255,255,255,0.25)] outline-none"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    {contentLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="w-4 h-4 border-2 border-[#DA4E24] border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : contentItems.length === 0 ? (
                      <div className="text-center py-8 text-sm text-[rgba(255,255,255,0.3)]">No posts yet</div>
                    ) : (
                      contentItems
                        .filter(p => !contentSearch || p.plain_text.toLowerCase().includes(contentSearch.toLowerCase()) || p.tags.some(t => t.toLowerCase().includes(contentSearch.toLowerCase())))
                        .map(post => {
                          const isSelected = selectedContentPosts.some(p => p.id === post.id);
                          const statusColors: Record<string, string> = {
                            draft: "bg-white/10 text-[rgba(255,255,255,0.6)]",
                            scheduled: "bg-blue-500/15 text-blue-400",
                            published: "bg-emerald-500/15 text-emerald-400",
                            failed: "bg-red-500/15 text-red-400",
                          };
                          return (
                            <button
                              key={post.id}
                              type="button"
                              onClick={() => toggleContentPost(post)}
                              className={cn(
                                "w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors",
                                isSelected ? "bg-[rgba(218,78,36,0.06)]" : "hover:bg-[rgba(255,255,255,0.03)]",
                              )}
                            >
                              <div className="w-9 h-9 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center flex-shrink-0">
                                <Newspaper className={cn("w-4 h-4", isSelected ? "text-[#DA4E24]" : "text-[rgba(255,255,255,0.7)]")} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={cn("text-sm font-medium line-clamp-1", isSelected ? "text-[#DA4E24]" : "text-white")}>
                                  {post.plain_text?.slice(0, 80) || "Untitled post"}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-medium", statusColors[post.status] || statusColors.draft)}>
                                    {post.status}
                                  </span>
                                  {post.platforms.length > 0 && (
                                    <span className="text-xs text-[rgba(255,255,255,0.45)]">{post.platforms.join(", ")}</span>
                                  )}
                                  {post.scheduled_at && (
                                    <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                                      {new Date(post.scheduled_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-[#DA4E24] flex-shrink-0" />}
                            </button>
                          );
                        })
                    )}
                  </div>
                </div>
              )}

              {/* Bottom row: + button + model selector + send button */}
              <div className="flex items-center justify-between px-4 pb-3 pt-1">
                {/* + button */}
                <div className="flex items-center gap-2">
                  {/* + button */}
                  <div className="relative" ref={plusMenuRef}>
                    <button
                      type="button"
                      onClick={() => { setPlusMenuOpen(!plusMenuOpen); setModelOpen(false); setIntegrationsOpen(false); setStyleSubOpen(false); }}
                      className={cn(
                        "w-7 h-7 rounded-full flex items-center justify-center transition-all flex-shrink-0",
                        plusMenuOpen
                          ? "bg-[rgba(255,255,255,0.15)] text-white border border-[rgba(255,255,255,0.3)]"
                          : "bg-transparent text-[rgba(255,255,255,0.55)] border border-[rgba(255,255,255,0.2)] hover:border-[rgba(255,255,255,0.4)] hover:text-white"
                      )}
                    >
                      <LayoutGrid className={cn("w-3.5 h-3.5 transition-transform duration-200", plusMenuOpen && "rotate-45")} />
                    </button>
                    {plusMenuOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-52 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50">
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,text/csv,text/markdown,application/json"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e.target.files)}
                        />

                        {/* 1. Tools / Integrations → submenu */}
                        <div
                          className="relative"
                          onMouseEnter={() => { setIntegrationsOpen(true); setStyleSubOpen(false); }}
                          onMouseLeave={() => setIntegrationsOpen(false)}
                        >
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setIntegrationsOpen(!integrationsOpen); setStyleSubOpen(false); }}
                            className={cn(
                              "w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-colors text-left rounded-t-xl border-b border-[rgba(255,255,255,0.04)]",
                              integrationsOpen ? "text-white bg-[rgba(255,255,255,0.04)]" : "text-[rgba(255,255,255,0.85)]"
                            )}
                          >
                            <Globe className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] flex-shrink-0" />
                            <span className="flex-1">
                              {selectedIntegrations.size > 0 ? `Tools (${selectedIntegrations.size})` : "Tools"}
                            </span>
                            <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
                          </button>
                          {integrationsOpen && (
                            <div
                              className="absolute left-full bottom-0 pl-1 z-[60]"
                              onMouseEnter={() => setIntegrationsOpen(true)}
                              onMouseLeave={() => { setIntegrationsOpen(false); setToolContextMenu(null); }}
                            >
                              <div className="w-56 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] max-h-[400px] overflow-y-auto">
                              {INTEGRATIONS.map((item, i) => {
                                const isConnected = connectedIntegrations.has(item.id);
                                const isSelected = selectedIntegrations.has(item.id);
                                const needsAuth = item.authType !== "none" && !isConnected;
                                const isConnecting = connectingProvider === item.id;

                                return (
                                <div key={item.id} className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    // For connected integrations that need auth, toggle the manage menu on left-click
                                    if (isConnected && item.authType !== "none") {
                                      setToolContextMenu(toolContextMenu === item.id ? null : item.id);
                                    } else {
                                      toggleIntegration(item.id);
                                    }
                                  }}
                                  className={cn(
                                    "w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs transition-colors hover:bg-[rgba(255,255,255,0.04)]",
                                    isSelected ? "text-white" : needsAuth ? "text-[rgba(255,255,255,0.5)]" : "text-[rgba(255,255,255,0.85)]",
                                    i === 0 && "rounded-t-xl",
                                    i === INTEGRATIONS.length - 1 && !toolContextMenu && "rounded-b-xl",
                                    i < INTEGRATIONS.length - 1 && "border-b border-[rgba(255,255,255,0.03)]"
                                  )}
                                >
                                  <Image src={item.logo} alt="" width={64} height={64} unoptimized className={cn("rounded-sm flex-shrink-0 w-5 h-5 object-contain", needsAuth && "opacity-50")} />
                                  <span className="flex-1 text-left">{item.label}</span>
                                  {/* Status indicator */}
                                  {needsAuth ? (
                                    <span className={cn(
                                      "text-[10px] font-medium px-1.5 py-0.5 rounded flex items-center gap-1",
                                      isConnecting
                                        ? "text-[#DA4E24] bg-[rgba(218,78,36,0.10)]"
                                        : "text-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.04)]"
                                    )}>
                                      {isConnecting && (
                                        <svg className="animate-spin w-2.5 h-2.5" viewBox="0 0 16 16" fill="none">
                                          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
                                          <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                                        </svg>
                                      )}
                                      {isConnecting ? "Connecting…" : (item.connectLabel || "Connect")}
                                    </span>
                                  ) : isConnected && item.authType !== "none" ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                      <ChevronDown className={cn("w-3 h-3 text-[rgba(255,255,255,0.3)] transition-transform", toolContextMenu === item.id && "rotate-180")} />
                                    </div>
                                  ) : (
                                    <span className={cn(
                                      "w-3.5 h-3.5 rounded flex-shrink-0 border flex items-center justify-center transition-colors",
                                      isSelected ? "bg-[rgba(255,255,255,0.4)] border-[rgba(255,255,255,0.4)]" : "border-[rgba(255,255,255,0.15)] bg-transparent"
                                    )}>
                                      {isSelected && (
                                        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                          <polyline points="20 6 9 17 4 12" />
                                        </svg>
                                      )}
                                    </span>
                                  )}
                                </button>
                                {/* Inline manage menu for connected integrations (left-click) */}
                                {toolContextMenu === item.id && isConnected && item.authType !== "none" && (
                                  <div className="flex border-t border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]">
                                    <button
                                      type="button"
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        setToolContextMenu(null);
                                        // Reconnect: re-trigger the connect flow
                                        setConnectedIntegrations(prev => { const n = new Set(prev); n.delete(item.id); return n; });
                                        setSelectedIntegrations(prev => { const n = new Set(prev); n.delete(item.id); return n; });
                                        setTimeout(() => toggleIntegration(item.id), 100);
                                      }}
                                      className="flex-1 px-3 py-2 text-[11px] text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.06)] flex items-center justify-center gap-1.5 transition-colors"
                                    >
                                      <Zap className="w-3 h-3" /> Reconnect
                                    </button>
                                    <div className="w-px bg-[rgba(255,255,255,0.06)]" />
                                    <button
                                      type="button"
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        setToolContextMenu(null);
                                        await handleDisconnectIntegration(item.id);
                                      }}
                                      className="flex-1 px-3 py-2 text-[11px] text-red-400/80 hover:bg-[rgba(255,255,255,0.06)] flex items-center justify-center gap-1.5 transition-colors"
                                    >
                                      <X className="w-3 h-3" /> Disconnect
                                    </button>
                                  </div>
                                )}
                                </div>
                                );
                              })}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* 2. Memory — opens attachment panel */}
                        <button type="button" onClick={openMemoryPanel} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-colors text-left border-b border-[rgba(255,255,255,0.04)]">
                          <Brain className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] flex-shrink-0" />
                          Memory
                          {selectedMemories.length > 0 && (
                            <span className="ml-auto text-[10px] text-white font-medium">{selectedMemories.length}</span>
                          )}
                        </button>

                        {/* 4. Customers — opens attachment panel */}
                        <button type="button" onClick={openLeadsPanel} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-colors text-left border-b border-[rgba(255,255,255,0.04)]">
                          <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] flex-shrink-0" />
                          Customers
                          {selectedLeads.length > 0 && (
                            <span className="ml-auto text-[10px] text-white font-medium">{selectedLeads.length}</span>
                          )}
                        </button>

                        {/* 6. Content — opens attachment panel */}
                        <button type="button" onClick={openContentPanel} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-colors text-left border-b border-[rgba(255,255,255,0.04)]">
                          <Newspaper className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] flex-shrink-0" />
                          Content
                          {selectedContentPosts.length > 0 && (
                            <span className="ml-auto text-[10px] text-white font-medium">{selectedContentPosts.length}</span>
                          )}
                        </button>

                        {/* 7. Add photos or files */}
                        <button type="button" onClick={() => { fileInputRef.current?.click(); setPlusMenuOpen(false); }} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-colors text-left border-b border-[rgba(255,255,255,0.04)]">
                          <Paperclip className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] flex-shrink-0" />
                          Add photos or files
                        </button>

                        {/* 8. Session toggle: save dropped files to Brain */}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setSaveToBrain((v) => !v); }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-colors text-left rounded-b-xl"
                          title="When on, documents you drop into chat are also saved to your Brain for future semantic search. Images are never saved."
                        >
                          <Brain className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] flex-shrink-0" />
                          <span className="flex-1">Save files to brain</span>
                          {saveToBrain && <Check className="w-3.5 h-3.5 text-white flex-shrink-0" />}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Canvas selector (next to +) */}
                  <div className="relative" ref={canvasBtnRef}>
                    <button
                      type="button"
                      onClick={() => { setCanvasOpen(!canvasOpen); setModelOpen(false); setPlusMenuOpen(false); setProfileContextExpanded(false); }}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors",
                        selectedCanvas
                          ? "border border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.06)]"
                          : "text-[rgba(255,255,255,0.7)] hover:text-white"
                      )}
                    >
                      <FolderOpen className={cn("w-3.5 h-3.5", selectedCanvas ? "text-white" : "text-current")} />
                      {selectedCanvas ? (
                        <>
                          <span className="text-xs font-medium text-white">
                            {selectedTemplateName || CANVAS_TYPES.find(c => c.id === selectedCanvas)?.label}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setSelectedCanvas(null); setSelectedTemplateName(null); }}
                            className="ml-0.5 text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-sm text-[rgba(255,255,255,0.7)] font-medium">Templates</span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Model selector + Send/Stop button */}
                <div className="flex items-center gap-2">
                  {/* All sessions button */}
                  <div className="relative" ref={sessionsButtonRef}>
                    <button
                      type="button"
                      onClick={() => { setSessionsModalOpen(!sessionsModalOpen); setCanvasOpen(false); setPlusMenuOpen(false); setProfileContextExpanded(false); }}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-[rgba(255,255,255,0.04)] transition-colors"
                    >
                      <span className="text-sm text-[rgba(255,255,255,0.7)] font-medium">All Projects</span>
                      <ChevronDown className={cn("w-3 h-3 text-[rgba(255,255,255,0.5)] transition-transform", sessionsModalOpen && "rotate-180")} />
                    </button>
                  </div>

                  {/* Send / Stop button */}
                  {streaming ? (
                    <button type="button" onClick={handleStop} className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.04)] transition-colors">
                      <StopCircle className="w-5 h-5 text-danger" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim() || chatDisabled}
                      className={cn(
                        "w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200",
                        input.trim() && !chatDisabled
                          ? "bg-[#DA4E24] hover:bg-[#E8622C]"
                          : "bg-[rgba(255,255,255,0.06)]"
                      )}
                    >
                      <ArrowUp className={cn(
                        "w-3.5 h-3.5 transition-colors",
                        input.trim() && !chatDisabled ? "text-white" : "text-[rgba(255,255,255,0.2)]"
                      )} />
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>

          {/* Profile summary bar — below chatbox */}
          <div className="flex items-center gap-2 px-3 py-2 mt-1">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="flex items-center gap-2 hover:opacity-80 transition-opacity group"
            >
              <span className="relative flex-shrink-0">
                <Cloud className="w-4 h-4 text-[rgba(255,255,255,0.7)] group-hover:text-white transition-colors" />
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-blue-500 border border-[#0A0A0A]" title="Connected" />
              </span>
              <span className="text-sm text-[rgba(255,255,255,0.7)] group-hover:text-white transition-colors font-medium">
                {profileData?.business_name || "Set up profile"}
              </span>
            </button>

            {/* + New Session */}
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action: "new" } }));
              }}
              className="flex items-center gap-2 ml-auto hover:opacity-80 transition-opacity group"
            >
              <Plus className="w-4 h-4 text-[rgba(255,255,255,0.7)] group-hover:text-white transition-colors" />
              <span className="text-sm text-[rgba(255,255,255,0.7)] group-hover:text-white transition-colors font-medium">
                New session
              </span>
            </button>
          </div>

        </div>
      </div>

      {/* Profile Settings Modal */}
      <ProfileSettingsModal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} profile={profileData} onSaved={setProfileData} />

      {/* Onboarding Wizard */}
      <OnboardingWizard
        open={onboardingWizardOpen}
        onClose={() => setOnboardingWizardOpen(false)}
        firstName={firstName}
        onOpenProfile={() => setProfileModalOpen(true)}
        onOpenTemplates={() => { setCanvasOpen(true); setModelOpen(false); setPlusMenuOpen(false); }}
        onOpenSlash={() => {
          setInput("/");
          setSlashOpen(true);
          setSlashFilter("");
          setSlashSelectedIdx(0);
          setTimeout(() => textareaRef.current?.focus(), 0);
        }}
      />

      {/* Upgrade Modal (daily limit) */}
      <UpgradeModal
        open={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
      />


      {/* API Key Connect Modal */}
      {connectModal && (() => {
        const integDef = INTEGRATIONS.find(i => i.id === connectModal.provider);
        const placeholder = integDef?.keyPlaceholder || "Enter API key...";
        const isStripe = connectModal.provider === "stripe";
        return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setConnectModal(null)}>
          <div className="w-[400px] bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-white text-sm font-semibold mb-1">Connect {connectModal.label}</h3>
            <p className="text-[rgba(255,255,255,0.4)] text-xs mb-4">
              {isStripe
                ? "Paste your Stripe secret key to sync revenue, subscriptions, and invoices."
                : `Paste your API key to enable ${connectModal.label} tools.`}
            </p>
            {isStripe && (
              <p className="text-[rgba(255,255,255,0.3)] text-[10px] mb-3 leading-relaxed">
                Find your key at Stripe Dashboard → Developers → API keys. Use a restricted key with read permissions for maximum security.
              </p>
            )}
            <input
              type="password"
              placeholder={placeholder}
              value={connectApiKey}
              onChange={e => setConnectApiKey(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleConnectIntegration()}
              autoFocus
              className="w-full bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.3)] mb-3 font-mono"
            />
            {connectError && <p className="text-red-400 text-xs mb-3">{connectError}</p>}
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setConnectModal(null)} className="px-3 py-1.5 text-xs text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">Cancel</button>
              <button
                type="button"
                onClick={handleConnectIntegration}
                disabled={connectLoading || !connectApiKey.trim()}
                className="px-4 py-1.5 text-xs bg-white text-black rounded-lg font-medium hover:bg-[rgba(255,255,255,0.9)] disabled:opacity-40 transition-colors"
              >
                {connectLoading ? "Validating..." : "Connect"}
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
