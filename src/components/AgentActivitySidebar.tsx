"use client";

import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { supabase } from "@/lib/supabase";

const BuilderCanvas = lazy(() => import("@/components/BuilderCanvas"));
import { formatRelativeTime } from "@/lib/utils";
import {
  Shield, Brain, Eye, Zap, Activity, Bookmark, Trash2,
  Search, Mail, Globe, BarChart3, Save, HeartPulse,
  Monitor, BookOpen, ListChecks, CheckCircle2, AlertTriangle,
  Table2, Columns3, Gauge, CalendarDays, CreditCard, Clock,
  Triangle, Grid3X3, CheckSquare, GitBranch, Target, Radar,
  FileText, Download, ChevronRight, ChevronDown, Terminal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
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

/** Classify an activity description or tool name into an agent category — purely cosmetic */
function classifyAgent(text: string): AgentTab {
  const lower = text.toLowerCase();

  // Cortex — Research & Intelligence
  if (/research|analy[sz]|web_search|scrape|competitor|search_memor|intelligence|report|compare|benchmark|market/.test(lower)) return "CORTEX";

  // Specter — Outreach & Lead Gen
  if (/outreach|prospect|lead|find_leads|enrich|contact|linkedin.*connect|cold.*list|target.*list/.test(lower)) return "SPECTER";

  // Striker — Sales & Deals
  if (/sales|deal|pitch|follow.?up|cold.*email|sequence|proposal|negotiate|close|pipeline|crm/.test(lower)) return "STRIKER";

  // Pulse — Content & Social
  if (/content|linkedin.*post|post|newsletter|calendar|social|twitter|instagram|blog|article|write.*copy/.test(lower)) return "PULSE";

  // Sentinel — Infrastructure & Monitoring
  if (/audit|monitor|check|ssl|uptime|security|infrastructure|health|scan|deploy|website.*check/.test(lower)) return "SENTINEL";

  // Default to Cortex for unclassified
  return "CORTEX";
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
  type: string;
  title: string;
  subtitle?: string;
  timestamp: string;
  source: "canvas" | "agent";
  agentName?: string;
  data?: Record<string, unknown>;
}

// ── Chat tool activity (from v2 API) ────────────────────────────────────

export interface ChatToolEvent {
  id: string;
  name: string;
  input?: string;
  phase: "start" | "end";
  result?: string;
  timestamp: number;
}

interface ActivityEntry {
  id: string;
  description: string;
  created_at: string;
  agent_name?: string;
}

// ── Session grouping ─────────────────────────────────────────────────────

interface ActivitySession {
  id: string;
  summary: string;
  agent_name: string;
  entries: ActivityEntry[];
  started_at: string;
  ended_at: string;
  isComplete: boolean;
}

/** Group activities into sessions — entries within 5 min of each other */
function groupIntoSessions(entries: ActivityEntry[]): ActivitySession[] {
  if (entries.length === 0) return [];

  const SESSION_GAP_MS = 5 * 60 * 1000; // 5 minutes
  const sessions: ActivitySession[] = [];
  let current: ActivityEntry[] = [entries[0]];

  for (let i = 1; i < entries.length; i++) {
    const prevTime = new Date(entries[i - 1].created_at).getTime();
    const currTime = new Date(entries[i].created_at).getTime();

    if (Math.abs(prevTime - currTime) > SESSION_GAP_MS) {
      sessions.push(buildSession(current));
      current = [entries[i]];
    } else {
      current.push(entries[i]);
    }
  }
  if (current.length > 0) sessions.push(buildSession(current));
  return sessions;
}

function buildSession(entries: ActivityEntry[]): ActivitySession {
  // Find the "completed" or most meaningful entry for summary
  const completed = entries.find(e =>
    e.description.toLowerCase().includes("completed") ||
    e.description.toLowerCase().includes("complete")
  );
  const taskCheck = entries.find(e => e.description.toLowerCase().includes("task"));

  let summary: string;
  if (completed) {
    summary = completed.description;
  } else if (entries.length === 1) {
    summary = entries[0].description;
  } else if (taskCheck) {
    summary = `${entries.length} actions · ${taskCheck.description}`;
  } else {
    summary = `${entries.length} actions · ${entries[0].description}`;
  }

  const isComplete = entries.some(e =>
    e.description.toLowerCase().includes("completed") ||
    e.description.toLowerCase().includes("sleeping")
  );

  return {
    id: entries[0].id,
    summary,
    agent_name: entries[0].agent_name || "Agent",
    entries,
    started_at: entries[entries.length - 1].created_at, // oldest first
    ended_at: entries[0].created_at, // newest
    isComplete,
  };
}

// ── Session card component ──────────────────────────────────────────────

function SessionCard({ session }: { session: ActivitySession }) {
  const [expanded, setExpanded] = useState(false);
  const agentTab = classifyAgent(session.summary);
  const AgentIcon = AGENT_META[agentTab].icon;

  return (
    <div className="rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] overflow-hidden">
      {/* Collapsible header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-start gap-2.5 px-3 py-2.5 hover:bg-[rgba(255,255,255,0.03)] transition-colors text-left"
      >
        {expanded ? (
          <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.4)] mt-0.5 shrink-0" />
        ) : (
          <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.4)] mt-0.5 shrink-0" />
        )}
        <AgentIcon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)] mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-[12px] text-[rgba(255,255,255,0.8)] leading-relaxed line-clamp-2">
            {session.summary}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">
              {formatRelativeTime(session.ended_at)}
            </span>
            <span className="text-[10px] text-[rgba(255,255,255,0.25)]">·</span>
            <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
              {session.entries.length} {session.entries.length === 1 ? "step" : "steps"}
            </span>
            {session.isComplete && (
              <>
                <span className="text-[10px] text-[rgba(255,255,255,0.25)]">·</span>
                <span className="text-[10px] text-green-400/70">complete</span>
              </>
            )}
          </div>
        </div>
      </button>

      {/* Expanded: L-shaped tree of individual steps */}
      {expanded && (
        <div className="px-3 pb-3 pt-0">
          <div className="ml-[22px] space-y-[2px]">
            {session.entries.map((entry, i) => {
              const StepIcon = getStepIcon(entry.description);
              const isLast = i === session.entries.length - 1;
              return (
                <div key={entry.id} className="flex items-center gap-1.5 pl-3">
                  <span className="text-[rgba(255,255,255,0.2)] text-[13px] leading-[22px] select-none shrink-0">
                    {isLast ? "└" : "├"}
                  </span>
                  <StepIcon className="w-3 h-3 text-[rgba(255,255,255,0.25)] shrink-0" />
                  <span className="text-[12px] leading-[20px] text-[rgba(255,255,255,0.55)] truncate">
                    {entry.description}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Chat Tool Activity Section ──────────────────────────────────────────

function ChatToolActivity({ events }: { events: ChatToolEvent[] }) {
  const [expanded, setExpanded] = useState(true);

  if (events.length === 0) return null;

  // Group by tool name
  const toolCounts = new Map<string, number>();
  for (const e of events) {
    if (e.phase === "start") {
      toolCounts.set(e.name, (toolCounts.get(e.name) || 0) + 1);
    }
  }

  const activeTools = events.filter(e => e.phase === "start" && !events.some(
    end => end.phase === "end" && end.id === e.id
  ));

  const isRunning = activeTools.length > 0;

  return (
    <div className="mx-3 mb-3 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-[rgba(255,255,255,0.03)] transition-colors text-left"
      >
        {expanded ? (
          <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.4)] shrink-0" />
        ) : (
          <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.4)] shrink-0" />
        )}
        <Terminal className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)] shrink-0" />
        <span className="text-[12px] font-medium text-[rgba(255,255,255,0.8)]">
          Chat Activity
        </span>
        <div className="flex-1" />
        {isRunning && (
          <div className="w-3 h-3 rounded-full border-2 border-[rgba(255,255,255,0.15)] border-t-white animate-spin shrink-0" />
        )}
        <span className="text-[10px] text-[rgba(255,255,255,0.4)] tabular-nums">
          {toolCounts.size} {toolCounts.size === 1 ? "tool" : "tools"} · {events.filter(e => e.phase === "start").length} calls
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-0">
          <div className="ml-[22px] space-y-[2px]">
            {events.filter(e => e.phase === "start").map((event, i, arr) => {
              const endEvent = events.find(e => e.phase === "end" && e.id === event.id);
              const isLast = i === arr.length - 1;
              const isActive = !endEvent;
              const agentTab = classifyAgent(event.name + " " + (event.input || ""));
              const ToolAgentIcon = AGENT_META[agentTab].icon;

              return (
                <div key={event.id} className="flex items-start gap-1.5 pl-3">
                  <span className="text-[rgba(255,255,255,0.2)] text-[13px] leading-[20px] select-none shrink-0">
                    {isLast ? "└" : "├"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`font-mono text-[11px] ${isActive ? "text-[rgba(255,255,255,0.7)]" : "text-[rgba(255,255,255,0.45)]"}`}>
                        {event.name}
                      </span>
                      <ToolAgentIcon className="w-2.5 h-2.5 text-[rgba(255,255,255,0.25)] shrink-0 ml-0.5" />
                      {event.input && (
                        <span className="text-[10px] text-[rgba(255,255,255,0.3)] truncate max-w-[150px]">
                          · {event.input}
                        </span>
                      )}
                      {isActive && (
                        <div className="w-2 h-2 rounded-full border border-[rgba(255,255,255,0.2)] border-t-white/60 animate-spin shrink-0 ml-1" />
                      )}
                    </div>
                    {endEvent?.result && (
                      <p className="text-[10px] text-[rgba(255,255,255,0.3)] mt-0.5 truncate">
                        {endEvent.result}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface DispatchEvent {
  agent: AgentTab;
  time: number;
}

interface AgentActivitySidebarProps {
  dispatchedAgent?: DispatchEvent | null;
}

// ── Top-level panel tabs ──────────────────────────────────────────────────

type PanelTab = "activity" | "deliverables" | "builder";

interface BuilderContent {
  code: string;
  title: string;
}

export default function AgentActivitySidebar({ dispatchedAgent, onBuilderActiveChange }: AgentActivitySidebarProps & { onBuilderActiveChange?: (active: boolean) => void }) {
  const [panelTab, setPanelTab] = useState<PanelTab>("activity");
  const [builderContent, setBuilderContent] = useState<BuilderContent | null>(null);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [justDispatched, setJustDispatched] = useState(false);
  const dispatchTimeRef = useRef<number>(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Chat tool events (received via custom events from ChatInterface)
  const [chatToolEvents, setChatToolEvents] = useState<ChatToolEvent[]>([]);

  // Pinned memories (Key Takeaways)
  interface PinnedMemory {
    id: string;
    text: string;
    created_at: string;
    tags?: string[];
  }
  const [pinnedMemories, setPinnedMemories] = useState<PinnedMemory[]>([]);
  const [pinnedExpanded, setPinnedExpanded] = useState(true);

  // Listen for chat tool events
  useEffect(() => {
    function onToolEvent(e: Event) {
      const event = (e as CustomEvent).detail as ChatToolEvent;
      setChatToolEvents(prev => [...prev, event]);
    }
    function onClearTools() {
      setChatToolEvents([]);
    }
    window.addEventListener("ultron:chat-tool-event", onToolEvent);
    window.addEventListener("ultron:clear-deliverables", onClearTools); // piggyback on existing clear
    return () => {
      window.removeEventListener("ultron:chat-tool-event", onToolEvent);
      window.removeEventListener("ultron:clear-deliverables", onClearTools);
    };
  }, []);

  // Listen for pinned memories from ChatInterface
  useEffect(() => {
    function onMemoryPinned(e: Event) {
      const memory = (e as CustomEvent).detail as PinnedMemory;
      setPinnedMemories(prev => {
        if (prev.some(p => p.id === memory.id)) return prev;
        return [memory, ...prev];
      });
    }
    function onClearPinned() {
      setPinnedMemories([]);
    }
    window.addEventListener("ultron:memory-pinned", onMemoryPinned);
    window.addEventListener("ultron:clear-deliverables", onClearPinned);
    return () => {
      window.removeEventListener("ultron:memory-pinned", onMemoryPinned);
      window.removeEventListener("ultron:clear-deliverables", onClearPinned);
    };
  }, []);

  // Load pinned memories for current session on mount
  useEffect(() => {
    if (!userId) return;
    (async () => {
      try {
        const res = await fetch("/api/memory/browse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "recent", days: 30, limit: 50 }),
        });
        if (res.ok) {
          const { memories } = await res.json();
          const pinned = (memories || []).filter((m: PinnedMemory & { tags?: string[] }) =>
            m.tags?.includes("pinned")
          );
          setPinnedMemories(pinned);
        }
      } catch { /* ignore */ }
    })();
  }, [userId]);

  // Deliverables state
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);

  // Listen for deliverable events from ChatInterface
  useEffect(() => {
    function onDeliverable(e: Event) {
      const d = (e as CustomEvent).detail as Deliverable;
      setDeliverables(prev => {
        if (prev.some(p => p.id === d.id)) return prev;
        return [d, ...prev];
      });
    }
    function onClearDeliverables() {
      setDeliverables([]);
      // Also clear builder content and reset tab when conversation changes
      setBuilderContent(null);
      setPanelTab("activity");
    }
    window.addEventListener("ultron:deliverable", onDeliverable);
    window.addEventListener("ultron:clear-deliverables", onClearDeliverables);
    return () => {
      window.removeEventListener("ultron:deliverable", onDeliverable);
      window.removeEventListener("ultron:clear-deliverables", onClearDeliverables);
    };
  }, []);

  // Listen for builder content events from ChatInterface
  useEffect(() => {
    function onBuilderContent(e: Event) {
      const detail = (e as CustomEvent).detail as BuilderContent;
      setBuilderContent(detail);
      setPanelTab("builder");
    }
    // Auto-switch to builder tab when generate_deck tool starts
    function onToolEvent(e: Event) {
      const event = (e as CustomEvent).detail as ChatToolEvent;
      if (event.phase === "start" && event.name === "generate_deck") {
        // Pre-show a loading state in builder tab
        setBuilderContent(prev => prev || { code: "", title: "Generating..." });
        setPanelTab("builder");
      }
    }
    window.addEventListener("ultron:builder-content", onBuilderContent);
    window.addEventListener("ultron:chat-tool-event", onToolEvent);
    return () => {
      window.removeEventListener("ultron:builder-content", onBuilderContent);
      window.removeEventListener("ultron:chat-tool-event", onToolEvent);
    };
  }, []);

  // Notify parent when builder tab is active/inactive (for layout expansion)
  useEffect(() => {
    onBuilderActiveChange?.(panelTab === "builder");
  }, [panelTab, onBuilderActiveChange]);

  // Auto-switch to deliverables tab when first deliverable arrives (once only)
  const hasAutoSwitchedRef = useRef(false);
  useEffect(() => {
    if (deliverables.length === 1 && !hasAutoSwitchedRef.current) {
      hasAutoSwitchedRef.current = true;
      setPanelTab("deliverables");
    }
    if (deliverables.length === 0) {
      hasAutoSwitchedRef.current = false;
    }
  }, [deliverables.length]);

  // Auto-switch tab when an agent is dispatched
  useEffect(() => {
    if (!dispatchedAgent) return;
    setPanelTab("activity");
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

  // Fetch ALL activities for user (no agent filtering)
  useEffect(() => {
    if (!userId) return;

    async function fetchActivities() {
      const { data } = await supabase
        .from("activity_feed")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (data) {
        setActivities(
          data.map((d) => ({
            id: d.id,
            description: parseDescription(d.description),
            created_at: d.created_at,
            agent_name: classifyAgent(d.description || ""),
          }))
        );
      }
    }

    fetchActivities();

    // Realtime subscription — all activities, not filtered
    const channel = supabase
      .channel(`activity-all-${userId}`)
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
          const entry: ActivityEntry = {
            id: (payload.new as { id: string }).id,
            description: parseDescription(desc),
            created_at: (payload.new as { created_at: string }).created_at,
            agent_name: classifyAgent(desc),
          };
          setActivities((prev) => [entry, ...prev].slice(0, 100));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // Auto-scroll to top on new entries
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [activities.length]);

  // Group activities into sessions
  const sessions = groupIntoSessions(activities);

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
    <div className="w-full h-full border-l border-[rgba(255,255,255,0.06)] bg-[#1a1a1a] flex flex-col">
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
        {builderContent && (
          <button
            onClick={() => setPanelTab("builder")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-heading uppercase tracking-wider rounded-lg transition-all ${
              panelTab === "builder"
                ? "text-white bg-[rgba(255,255,255,0.08)]"
                : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]"
            }`}
          >
            {panelTab === "builder" && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#DA4E24] animate-pulse" />
            )}
            Builder
          </button>
        )}
        <div className="flex-1" />
      </div>

      {/* ─── ACTIVITY VIEW ─── */}
      {panelTab === "activity" && (
        <>
          {/* Live chat tool activity */}
          {chatToolEvents.length > 0 && (
            <ChatToolActivity events={chatToolEvents} />
          )}

          {/* Activity feed — unified, grouped into sessions */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto">
            <div className="p-3 space-y-2">
              {justDispatched && (
                <div className="flex items-center gap-3 py-2 px-2 rounded-lg">
                  <div className="w-4 h-4 rounded-full border-2 border-[rgba(255,255,255,0.15)] border-t-white animate-spin shrink-0" />
                  <span className="text-xs text-[rgba(255,255,255,0.5)] animate-pulse">
                    Agent starting...
                  </span>
                </div>
              )}

              {sessions.map((session) => (
                <SessionCard key={session.id} session={session} />
              ))}

              {/* ─── Key Takeaways (pinned memories) ─── */}
              {pinnedMemories.length > 0 && (
                <div className="mt-3 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]">
                  <button
                    onClick={() => setPinnedExpanded(!pinnedExpanded)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <Bookmark className="w-3.5 h-3.5 text-[#DA4E24]" />
                      <span className="text-[11px] font-heading text-[rgba(255,255,255,0.7)] uppercase tracking-wider">
                        Key Takeaways
                      </span>
                      <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">
                        {pinnedMemories.length}
                      </span>
                    </div>
                    {pinnedExpanded
                      ? <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
                      : <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
                    }
                  </button>
                  {pinnedExpanded && (
                    <div className="px-3 pb-2 space-y-1.5">
                      {pinnedMemories.map(mem => (
                        <div
                          key={mem.id}
                          className="group/pin flex items-start gap-2 px-2 py-1.5 rounded-md hover:bg-[rgba(255,255,255,0.03)] transition-colors"
                        >
                          <div className="w-1 h-1 rounded-full bg-[#DA4E24] mt-1.5 shrink-0" />
                          <p className="text-[11px] text-[rgba(255,255,255,0.6)] leading-relaxed flex-1 line-clamp-3">
                            {mem.text.slice(0, 200)}{mem.text.length > 200 ? "..." : ""}
                          </p>
                          <button
                            onClick={async () => {
                              try {
                                await fetch("/api/memory/browse", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "delete", id: mem.id }),
                                });
                                setPinnedMemories(prev => prev.filter(p => p.id !== mem.id));
                              } catch { /* ignore */ }
                            }}
                            className="opacity-0 group-hover/pin:opacity-100 p-0.5 text-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.5)] transition-all shrink-0"
                            title="Remove"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!justDispatched && sessions.length === 0 && pinnedMemories.length === 0 && (
                <div className="text-center py-12">
                  <Activity className="w-8 h-8 mx-auto mb-3 text-[rgba(255,255,255,0.15)]" />
                  <p className="text-[11px] text-[rgba(255,255,255,0.45)] font-heading">
                    No activity yet
                  </p>
                  <p className="text-[10px] text-[rgba(255,255,255,0.5)] mt-1">
                    Activity from your sessions will appear here
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ─── BUILDER VIEW ─── */}
      {panelTab === "builder" && builderContent && (
        builderContent.code ? (
          <Suspense fallback={<div className="flex-1 flex items-center justify-center"><div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.15)] border-t-white rounded-full animate-spin" /></div>}>
            <BuilderCanvas
              code={builderContent.code}
              title={builderContent.title}
              onClose={() => {
                setPanelTab("activity");
              }}
            />
          </Suspense>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <div className="w-6 h-6 border-2 border-[rgba(255,255,255,0.15)] border-t-[#DA4E24] rounded-full animate-spin" />
            <p className="text-xs text-[rgba(255,255,255,0.5)]">Building {builderContent.title}...</p>
          </div>
        )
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
                    <div className="w-10 h-10 rounded-lg bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] flex items-center justify-center flex-shrink-0 group-hover:border-[rgba(255,255,255,0.12)] transition-colors">
                      <Icon className="w-4 h-4 text-[rgba(255,255,255,0.4)] group-hover:text-[rgba(255,255,255,0.7)] transition-colors" />
                    </div>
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
