"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatRelativeTime } from "@/lib/utils";
import {
  Shield, Brain, Eye, Zap, Activity,
  Search, Mail, Globe, BarChart3, Save, HeartPulse,
  Monitor, BookOpen, ListChecks, CheckCircle2, AlertTriangle,
  Table2, Columns3, Gauge, CalendarDays, CreditCard, Clock,
  Triangle, Grid3X3, CheckSquare, GitBranch, Target, Radar,
  FileText, Download,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────

const AGENT_TABS = ["SENTINEL", "CORTEX", "SPECTER", "STRIKER", "PULSE"] as const;
type AgentTab = (typeof AGENT_TABS)[number];

const AGENT_META: Record<AgentTab, { color: string; icon: LucideIcon }> = {
  SENTINEL: { color: "rgba(255,255,255,0.6)", icon: Shield },
  CORTEX: { color: "rgba(255,255,255,0.6)", icon: Brain },
  SPECTER: { color: "rgba(255,255,255,0.6)", icon: Eye },
  STRIKER: { color: "rgba(255,255,255,0.6)", icon: Zap },
  PULSE: { color: "rgba(255,255,255,0.6)", icon: Activity },
};

// Canvas type → icon + label
const CANVAS_META: Record<string, { icon: LucideIcon; label: string }> = {
  comparison_table: { icon: Table2, label: "Comparison Table" },
  kanban: { icon: Columns3, label: "Kanban Board" },
  score_card: { icon: Gauge, label: "Score Card" },
  content_calendar: { icon: CalendarDays, label: "Content Calendar" },
  sequence: { icon: Mail, label: "Sequence Builder" },
  pricing_cards: { icon: CreditCard, label: "Pricing Cards" },
  chart: { icon: BarChart3, label: "Chart" },
  timeline: { icon: Clock, label: "Timeline" },
  funnel: { icon: Triangle, label: "Funnel Chart" },
  matrix: { icon: Grid3X3, label: "Matrix" },
  checklist: { icon: CheckSquare, label: "Checklist" },
  decision_tree: { icon: GitBranch, label: "Decision Tree" },
  swot_grid: { icon: Target, label: "SWOT Grid" },
  radar_chart: { icon: Radar, label: "Radar Chart" },
};

// ── Step icon mapping ──────────────────────────────────────────────────────
const ICON_RULES: { keywords: string[]; icon: LucideIcon }[] = [
  { keywords: ["search", "searched", "scanning"], icon: Search },
  { keywords: ["email", "retrieved emails", "triage inbox", "compose", "outreach", "send"], icon: Mail },
  { keywords: ["browser", "visiting", "browsing", "navigate"], icon: Globe },
  { keywords: ["analysis", "evaluating", "analyzed", "analyze", "insight", "filter"], icon: BarChart3 },
  { keywords: ["save_lead", "scored lead", "saved", "save_content", "enrich"], icon: Save },
  { keywords: ["heartbeat", "activated heartbeat"], icon: HeartPulse },
  { keywords: ["checked website uptime", "scanned website", "ssl certificate", "ssl_check", "health_check", "performance"], icon: Monitor },
  { keywords: ["research", "research completed", "competitor", "draft"], icon: BookOpen },
  { keywords: ["checked for tasks", "checked for assigned tasks", "task"], icon: ListChecks },
  { keywords: ["completed", "task complete", "complete"], icon: CheckCircle2 },
  { keywords: ["initiated", "system monitoring initiated", "start"], icon: AlertTriangle },
];

function getStepIcon(description: string): LucideIcon {
  const lower = description.toLowerCase();
  for (const rule of ICON_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) return rule.icon;
  }
  return Activity;
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Strip "[AgentName] " prefix and replace em dashes with colons */
function parseDescription(desc: string): string {
  return desc
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/\s*—\s*/g, ": ");
}

// ── Deliverable type (canvas artifacts from chat) ─────────────────────────

export interface Deliverable {
  id: string;
  messageId: string;
  type: string;         // canvas type e.g. "comparison_table"
  title: string;
  subtitle?: string;    // data-driven description
  timestamp: string;
  source: "canvas" | "agent";
  agentName?: string;
  data?: Record<string, unknown>;  // raw canvas data for export
}

interface ActivityEntry {
  id: string;
  description: string;
  created_at: string;
  agent_name?: string;
}

interface DispatchEvent {
  agent: AgentTab;
  time: number;
}

interface AgentActivitySidebarProps {
  dispatchedAgent?: DispatchEvent | null;
}

// ── Top-level panel tabs ──────────────────────────────────────────────────

type PanelTab = "activity" | "deliverables";

export default function AgentActivitySidebar({ dispatchedAgent }: AgentActivitySidebarProps) {
  const [panelTab, setPanelTab] = useState<PanelTab>("activity");
  const [activeTab, setActiveTab] = useState<AgentTab>("SENTINEL");
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [justDispatched, setJustDispatched] = useState(false);
  const dispatchTimeRef = useRef<number>(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Deliverables state
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);

  // Listen for deliverable events from ChatInterface
  useEffect(() => {
    function onDeliverable(e: Event) {
      const d = (e as CustomEvent).detail as Deliverable;
      setDeliverables(prev => {
        // Deduplicate by id
        if (prev.some(p => p.id === d.id)) return prev;
        return [d, ...prev];
      });
    }
    function onClearDeliverables() {
      setDeliverables([]);
    }
    window.addEventListener("ultron:deliverable", onDeliverable);
    window.addEventListener("ultron:clear-deliverables", onClearDeliverables);
    return () => {
      window.removeEventListener("ultron:deliverable", onDeliverable);
      window.removeEventListener("ultron:clear-deliverables", onClearDeliverables);
    };
  }, []);

  // Auto-switch to deliverables tab when first deliverable arrives (once only)
  const hasAutoSwitchedRef = useRef(false);
  useEffect(() => {
    if (deliverables.length === 1 && !hasAutoSwitchedRef.current) {
      hasAutoSwitchedRef.current = true;
      setPanelTab("deliverables");
    }
    // Reset when deliverables are cleared
    if (deliverables.length === 0) {
      hasAutoSwitchedRef.current = false;
    }
  }, [deliverables.length]);

  // Auto-switch tab when an agent is dispatched (timestamp ensures re-fires)
  useEffect(() => {
    if (!dispatchedAgent) return;
    setPanelTab("activity");
    setActiveTab(dispatchedAgent.agent);
    setJustDispatched(true);
    dispatchTimeRef.current = dispatchedAgent.time;

    const timer = setTimeout(() => setJustDispatched(false), 60_000);
    return () => clearTimeout(timer);
  }, [dispatchedAgent]);

  // Clear justDispatched when a NEW activity arrives after dispatch time
  useEffect(() => {
    if (!justDispatched || activities.length === 0) return;
    const newest = activities[0];
    if (newest && new Date(newest.created_at).getTime() > dispatchTimeRef.current) {
      setJustDispatched(false);
    }
  }, [justDispatched, activities]);

  // Get user session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setUserId(session.user.id);
    });
  }, []);

  // Fetch all activities for user, filter client-side by active tab
  useEffect(() => {
    if (!userId) return;

    const agentName = activeTab.charAt(0) + activeTab.slice(1).toLowerCase();
    const agentLower = agentName.toLowerCase();

    function matchesAgent(desc: string): boolean {
      const d = desc.toLowerCase();
      return d.startsWith(`[${agentLower}]`) || d.startsWith(`${agentLower} `);
    }

    async function fetchActivities() {
      const { data } = await supabase
        .from("activity_feed")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200);

      if (data) {
        setActivities(
          data
            .filter((d) => matchesAgent(d.description || ""))
            .slice(0, 50)
            .map((d) => ({
              id: d.id,
              description: parseDescription(d.description),
              created_at: d.created_at,
              agent_name: agentName,
            }))
        );
      }
    }

    fetchActivities();

    // Realtime subscription
    const channel = supabase
      .channel(`activity-${activeTab}-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "activity_feed",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const desc = (payload.new as { description?: string }).description || "";
          if (matchesAgent(desc)) {
            const entry: ActivityEntry = {
              id: (payload.new as { id: string }).id,
              description: parseDescription(desc),
              created_at: (payload.new as { created_at: string }).created_at,
              agent_name: agentName,
            };
            setActivities((prev) => [entry, ...prev].slice(0, 50));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, activeTab]);

  // Auto-scroll to top on new entries
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [activities.length]);

  const meta = AGENT_META[activeTab];
  const AgentIcon = meta.icon;

  // Scroll-to-message handler
  const scrollToMessage = useCallback((messageId: string) => {
    const el = document.querySelector(`[data-message-id="${messageId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-1", "ring-[rgba(218,78,36,0.4)]", "rounded-xl");
      setTimeout(() => {
        el.classList.remove("ring-1", "ring-[rgba(218,78,36,0.4)]", "rounded-xl");
      }, 2000);
    }
  }, []);

  // Download all deliverables as JSON
  const downloadAll = useCallback(() => {
    const exportData = deliverables.map(d => ({
      title: d.title,
      type: d.type,
      subtitle: d.subtitle,
      timestamp: d.timestamp,
      source: d.source,
      data: d.data || null,
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ultron-deliverables-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [deliverables]);

  return (
    <div className="w-[350px] shrink-0 border-l border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] flex flex-col h-full">
      {/* ─── Top-level tab switcher: ACTIVITY | DELIVERABLES ─── */}
      <div className="px-4 py-2.5 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-0">
        <button
          onClick={() => setPanelTab("activity")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-heading uppercase tracking-wider rounded-lg transition-all ${
            panelTab === "activity"
              ? "text-white bg-[rgba(255,255,255,0.08)]"
              : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]"
          }`}
        >
          {panelTab === "activity" && (
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
          )}
          Activity
        </button>
        <button
          onClick={() => setPanelTab("deliverables")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-heading uppercase tracking-wider rounded-lg transition-all ${
            panelTab === "deliverables"
              ? "text-white bg-[rgba(255,255,255,0.08)]"
              : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]"
          }`}
        >
          Deliverables
          {deliverables.length > 0 && (
            <span className="text-[10px] font-medium text-[#DA4E24] tabular-nums">
              {deliverables.length}
            </span>
          )}
        </button>
        <div className="flex-1" />
        <Link
          href="/dashboard/mission-control/content"
          className="text-[10px] font-medium text-[rgba(255,255,255,0.4)] hover:text-white px-2 py-1 rounded-md hover:bg-[rgba(255,255,255,0.06)] transition-colors"
          title="View all outputs"
        >
          View all
        </Link>
      </div>

      {/* ─── ACTIVITY VIEW ─── */}
      {panelTab === "activity" && (
        <>
          {/* Agent Tabs */}
          <div className="flex border-b border-[rgba(255,255,255,0.06)] overflow-x-auto">
            {AGENT_TABS.map((tab) => {
              const tabMeta = AGENT_META[tab];
              const TabIcon = tabMeta.icon;
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 flex flex-col items-center gap-1 py-2.5 px-1 text-[9px] font-heading uppercase tracking-wider transition-all border-b-2 ${
                    isActive
                      ? "border-current"
                      : "border-transparent text-[rgba(255,255,255,0.5)] hover:text-[rgba(255,255,255,0.55)]"
                  }`}
                  style={isActive ? { color: tabMeta.color } : undefined}
                >
                  <TabIcon className="w-3.5 h-3.5" />
                  {tab}
                </button>
              );
            })}
          </div>

          {/* Active agent header */}
          <div className="px-4 py-2.5 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-2">
            <div
              className="w-6 h-6 rounded flex items-center justify-center"
              style={{ backgroundColor: `${meta.color}20` }}
            >
              <AgentIcon className="w-3.5 h-3.5" style={{ color: meta.color }} />
            </div>
            <span className="text-xs font-semibold text-white">
              {activeTab.charAt(0) + activeTab.slice(1).toLowerCase()}
            </span>
            <span className="text-[10px] text-[rgba(255,255,255,0.5)] ml-auto">
              {activities.length} events
            </span>
          </div>

          {/* Activity feed */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto">
            <div className="p-3 space-y-0.5">
              {justDispatched && (
                <div className="flex items-center gap-3 py-2 px-2 rounded-lg">
                  <div className="w-4 h-4 rounded-full border-2 border-[rgba(255,255,255,0.15)] border-t-white animate-spin shrink-0" />
                  <span className="text-xs text-[rgba(255,255,255,0.5)] animate-pulse">
                    Agent starting...
                  </span>
                </div>
              )}

              {activities.map((entry) => {
                const StepIcon = getStepIcon(entry.description);
                return (
                  <div
                    key={entry.id}
                    className="flex items-start gap-2.5 py-2 px-2 rounded-lg hover:bg-[rgba(255,255,255,0.02)] transition-colors"
                  >
                    <StepIcon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-[rgba(255,255,255,0.65)] leading-relaxed">
                        {entry.description}
                      </p>
                      <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">
                        {formatRelativeTime(entry.created_at)}
                      </span>
                    </div>
                  </div>
                );
              })}

              {!justDispatched && activities.length === 0 && (
                <div className="text-center py-12">
                  <AgentIcon className="w-8 h-8 mx-auto mb-3" style={{ color: `${meta.color}30` }} />
                  <p className="text-[11px] text-[rgba(255,255,255,0.45)] font-heading">
                    No activity from {activeTab.charAt(0) + activeTab.slice(1).toLowerCase()} yet
                  </p>
                  <p className="text-[10px] text-[rgba(255,255,255,0.5)] mt-1">
                    Waiting for events...
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ─── DELIVERABLES VIEW ─── */}
      {panelTab === "deliverables" && (
        <div className="flex-1 overflow-y-auto">
          {deliverables.length === 0 ? (
            <div className="text-center py-16 px-6">
              <FileText className="w-8 h-8 mx-auto mb-3 text-[rgba(255,255,255,0.15)]" />
              <p className="text-[11px] text-[rgba(255,255,255,0.45)] font-heading mb-1">
                No deliverables yet
              </p>
              <p className="text-[10px] text-[rgba(255,255,255,0.35)]">
                Tables, charts, and canvases generated in your conversation will appear here.
              </p>
            </div>
          ) : (
            <div className="p-3 space-y-1.5">
              {/* Download all */}
              {deliverables.length > 1 && (
                <div className="flex items-center justify-end px-1 pb-1">
                  <button
                    onClick={downloadAll}
                    className="flex items-center gap-1 text-[10px] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                  >
                    <Download className="w-3 h-3" />
                    Export all
                  </button>
                </div>
              )}

              {deliverables.map((d) => {
                const canvasMeta = CANVAS_META[d.type];
                const Icon = canvasMeta?.icon || FileText;
                const typeLabel = canvasMeta?.label || d.type;

                return (
                  <button
                    key={d.id}
                    onClick={() => scrollToMessage(d.messageId)}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-all text-left group"
                  >
                    {/* Icon thumbnail */}
                    <div className="w-10 h-10 rounded-lg bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] flex items-center justify-center flex-shrink-0 group-hover:border-[rgba(255,255,255,0.12)] transition-colors">
                      <Icon className="w-4 h-4 text-[rgba(255,255,255,0.4)] group-hover:text-[rgba(255,255,255,0.7)] transition-colors" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {d.title}
                      </p>
                      <p className="text-[10px] text-[rgba(255,255,255,0.4)] truncate mt-0.5">
                        {d.subtitle || typeLabel}
                      </p>
                      <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
                        {formatRelativeTime(d.timestamp)}
                      </span>
                    </div>

                    {/* Source badge */}
                    {d.source === "agent" && d.agentName && (
                      <span className="text-[9px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.35)] flex-shrink-0">
                        {d.agentName}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
