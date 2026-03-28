"use client";

import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { supabase } from "@/lib/supabase";

const BuilderCanvas = lazy(() => import("@/components/BuilderCanvas"));
const CanvasBlock = lazy(() => import("@/components/canvas/CanvasBlock"));
import MarkdownContent from "@/components/MarkdownContent";
import { formatRelativeTime, formatCurrency } from "@/lib/utils";
import { Deal } from "@/lib/supabase";
import {
  Shield, Brain, Eye, Zap, Activity, Bookmark, Trash2,
  Search, Mail, Globe, BarChart3, Save, HeartPulse,
  Monitor, BookOpen, ListChecks, CheckCircle2, AlertTriangle,
  Table2, Columns3, Gauge, CalendarDays, CreditCard, Clock,
  Triangle, Grid3X3, CheckSquare, GitBranch, Target, Radar,
  FileText, Download, ChevronRight, ChevronDown,
  Plus, Play, Pause, MoreHorizontal, Pencil, Maximize2, X,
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
  carousel: { icon: Monitor, label: "Carousel" },
  metrics_dashboard: { icon: BarChart3, label: "Metrics Dashboard" },
  text_cards: { icon: BookOpen, label: "Text Cards" },
  data_table: { icon: Table2, label: "Data Table" },
  structured_doc: { icon: FileText, label: "Document" },
  positioning_map: { icon: Target, label: "Positioning Map" },
  infographic: { icon: BarChart3, label: "Infographic" },
  roi_calculator: { icon: ListChecks, label: "ROI Calculator" },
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

interface DispatchEvent {
  agent: AgentTab;
  time: number;
}

interface AgentActivitySidebarProps {
  dispatchedAgent?: DispatchEvent | null;
}

// ── Top-level panel tabs ──────────────────────────────────────────────────

type PanelTab = "activity" | "canvas" | "builder" | "scheduled" | "deals";

type RevenueMetrics = {
  mrr: number;
  arr: number;
  totalCollected: number;
  outstanding: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
};

interface ScheduledTask {
  id: string;
  user_id: string;
  name: string;
  prompt: string;
  department: string;
  frequency: string;
  time: string;
  timezone: string;
  day_of_week: number | null;
  enabled: boolean;
  last_run_at: string | null;
  next_run_at: string | null;
  last_result: string | null;
  run_count: number;
  integrations: string[];
  created_at: string;
}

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

  // ── Canvas fullscreen state ──
  const [canvasFullscreen, setCanvasFullscreen] = useState(false);

  // ── Deals state ──
  const [deals, setDeals] = useState<Deal[]>([]);
  const [dealsRevenue, setDealsRevenue] = useState<RevenueMetrics | null>(null);
  const [expandedStages, setExpandedStages] = useState<Record<string, boolean>>({});

  const fetchDeals = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from("deals")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (data) setDeals(data);
  }, [userId]);

  const fetchDealsRevenue = useCallback(async () => {
    try {
      const res = await fetch("/api/stripe/deals");
      if (res.ok) {
        const data = await res.json();
        if (data.mrr !== undefined) setDealsRevenue(data);
      }
    } catch { /* Stripe not configured */ }
  }, []);

  useEffect(() => {
    if (panelTab === "deals") { fetchDeals(); fetchDealsRevenue(); }
  }, [panelTab, fetchDeals, fetchDealsRevenue]);

  // ── Scheduled tasks state ──
  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTask[]>([]);
  const [scheduledLoading, setScheduledLoading] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [editingTask, setEditingTask] = useState<ScheduledTask | null>(null);
  const [newTask, setNewTask] = useState({ name: "", prompt: "", department: "general", frequency: "daily", time: "09:00", timezone: "UTC", day_of_week: null as number | null });
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskMenuOpen, setTaskMenuOpen] = useState<string | null>(null);
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);

  const fetchScheduledTasks = useCallback(async () => {
    setScheduledLoading(true);
    try {
      const res = await fetch("/api/scheduled-tasks");
      if (res.ok) {
        const { tasks } = await res.json();
        setScheduledTasks(tasks || []);
      }
    } catch { /* ignore */ }
    setScheduledLoading(false);
  }, []);

  // Load tasks when switching to scheduled tab
  useEffect(() => {
    if (panelTab === "scheduled") fetchScheduledTasks();
  }, [panelTab, fetchScheduledTasks]);

  const handleCreateTask = useCallback(async () => {
    if (!newTask.name || !newTask.prompt) return;
    setTaskSaving(true);
    try {
      const res = await fetch("/api/scheduled-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newTask),
      });
      if (res.ok) {
        const { task } = await res.json();
        setScheduledTasks(prev => [task, ...prev]);
        setShowCreateTask(false);
        setNewTask({ name: "", prompt: "", department: "general", frequency: "daily", time: "09:00", timezone: "UTC", day_of_week: null });
      }
    } catch { /* ignore */ }
    setTaskSaving(false);
  }, [newTask]);

  const handleUpdateTask = useCallback(async (id: string, updates: Partial<ScheduledTask>) => {
    try {
      const res = await fetch("/api/scheduled-tasks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...updates }),
      });
      if (res.ok) {
        const { task } = await res.json();
        setScheduledTasks(prev => prev.map(t => t.id === id ? task : t));
      }
    } catch { /* ignore */ }
  }, []);

  const handleDeleteTask = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/scheduled-tasks?id=${id}`, { method: "DELETE" });
      if (res.ok) setScheduledTasks(prev => prev.filter(t => t.id !== id));
    } catch { /* ignore */ }
    setTaskMenuOpen(null);
  }, []);

  const handleRunNow = useCallback(async (id: string) => {
    setRunningTaskId(id);
    setTaskMenuOpen(null);
    try {
      await fetch("/api/scheduled-tasks/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: id }),
      });
      await fetchScheduledTasks();
    } catch { /* ignore */ }
    setRunningTaskId(null);
  }, [fetchScheduledTasks]);

  // (Chat tool events removed — no longer shown in Activity tab)

  // Pinned memories (Key Takeaways)
  interface PinnedMemory {
    id: string;
    text: string;
    created_at: string;
    tags?: string[];
  }
  const [pinnedMemories, setPinnedMemories] = useState<PinnedMemory[]>([]);
  const [pinnedExpanded, setPinnedExpanded] = useState(true);
  const [expandedMemoryId, setExpandedMemoryId] = useState<string | null>(null);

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
        setBuilderContent(prev => prev || { code: "", title: "Generating..." });
        setPanelTab("builder");
      }
    }
    // Switch to canvas tab when user clicks ref card in chat
    function onShowCanvas() {
      setPanelTab("canvas");
    }
    window.addEventListener("ultron:builder-content", onBuilderContent);
    window.addEventListener("ultron:chat-tool-event", onToolEvent);
    window.addEventListener("ultron:show-canvas-tab", onShowCanvas);
    return () => {
      window.removeEventListener("ultron:builder-content", onBuilderContent);
      window.removeEventListener("ultron:chat-tool-event", onToolEvent);
      window.removeEventListener("ultron:show-canvas-tab", onShowCanvas);
    };
  }, []);

  // Notify parent when canvas or builder tab is active (for layout expansion)
  useEffect(() => {
    onBuilderActiveChange?.(panelTab === "canvas" || panelTab === "builder");
  }, [panelTab, onBuilderActiveChange]);

  // Auto-switch to canvas tab when first deliverable arrives (once only)
  const hasAutoSwitchedRef = useRef(false);
  useEffect(() => {
    if (deliverables.length === 1 && !hasAutoSwitchedRef.current) {
      hasAutoSwitchedRef.current = true;
      setPanelTab("canvas");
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

  // (scrollToMessage removed — canvas blocks now render in sidebar panel)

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
      {/* ─── Top-level tab switcher: ACTIVITY | CANVAS | DEALS | SCHEDULE ─── */}
      <div className="px-2 py-2.5 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-0">
        <button
          onClick={() => setPanelTab("activity")}
          className={`flex items-center gap-1 px-2 py-1.5 text-[11px] font-heading uppercase tracking-wider rounded-lg transition-all ${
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
          onClick={() => setPanelTab("canvas")}
          className={`flex items-center gap-1 px-2 py-1.5 text-[11px] font-heading uppercase tracking-wider rounded-lg transition-all ${
            panelTab === "canvas"
              ? "text-white bg-[rgba(255,255,255,0.08)]"
              : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]"
          }`}
        >
          {panelTab === "canvas" && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#DA4E24] animate-pulse" />
          )}
          Canvas
          {deliverables.length > 0 && (
            <span className="text-[10px] font-medium text-[#DA4E24] tabular-nums">
              {deliverables.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setPanelTab("deals")}
          className={`flex items-center gap-1 px-2 py-1.5 text-[11px] font-heading uppercase tracking-wider rounded-lg transition-all ${
            panelTab === "deals"
              ? "text-white bg-[rgba(255,255,255,0.08)]"
              : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]"
          }`}
        >
          {panelTab === "deals" && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#DA4E24] animate-pulse" />
          )}
          Deals
          {deals.length > 0 && panelTab !== "deals" && (
            <span className="text-[10px] font-medium text-[rgba(255,255,255,0.4)] tabular-nums">
              {deals.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setPanelTab("scheduled")}
          className={`flex items-center gap-1 px-2 py-1.5 text-[11px] font-heading uppercase tracking-wider rounded-lg transition-all ${
            panelTab === "scheduled"
              ? "text-white bg-[rgba(255,255,255,0.08)]"
              : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]"
          }`}
        >
          {panelTab === "scheduled" && (
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
          )}
          Schedule
          {scheduledTasks.filter(t => t.enabled).length > 0 && panelTab !== "scheduled" && (
            <span className="text-[10px] font-medium text-[rgba(255,255,255,0.4)] tabular-nums">
              {scheduledTasks.filter(t => t.enabled).length}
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
            Builder
          </button>
        )}
        <div className="flex-1" />
      </div>

      {/* ─── ACTIVITY VIEW ─── */}
      {panelTab === "activity" && (
        <>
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
                      {pinnedMemories.map(mem => {
                        const isMemExpanded = expandedMemoryId === mem.id;
                        return (
                          <div
                            key={mem.id}
                            className="group/pin rounded-md hover:bg-[rgba(255,255,255,0.03)] transition-colors"
                          >
                            <div className="flex items-start gap-2 px-2 py-1.5">
                              <div className="w-1 h-1 rounded-full bg-[#DA4E24] mt-1.5 shrink-0" />
                              <button
                                onClick={() => setExpandedMemoryId(isMemExpanded ? null : mem.id)}
                                className="text-left flex-1 min-w-0"
                              >
                                {isMemExpanded ? (
                                  <span className="text-[10px] text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.5)] inline-flex items-center gap-0.5">
                                    Show less
                                  </span>
                                ) : (
                                  <p className="text-[11px] text-[rgba(255,255,255,0.6)] leading-relaxed line-clamp-2">
                                    {mem.text.replace(/[#*_~`>|[\]-]/g, "").replace(/\n{2,}/g, " ").slice(0, 200)}
                                  </p>
                                )}
                              </button>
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
                            {isMemExpanded && (
                              <div className="px-2 pb-2 ml-5 max-h-[300px] overflow-y-auto">
                                <div className="text-[11px] text-[rgba(255,255,255,0.6)] leading-relaxed">
                                  <MarkdownContent content={mem.text} />
                                </div>
                                {mem.tags && mem.tags.length > 0 && (
                                  <div className="flex gap-1 flex-wrap mt-2 pt-2 border-t border-[rgba(255,255,255,0.06)]">
                                    {mem.tags.map(tag => (
                                      <span key={tag} className="text-[9px] px-1.5 py-0.5 rounded bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)]">
                                        {tag}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                <span className="text-[10px] text-[rgba(255,255,255,0.3)] mt-1 block">
                                  {formatRelativeTime(mem.created_at)}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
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

      {/* ─── SCHEDULED VIEW ─── */}
      {panelTab === "scheduled" && (
        <div className="flex-1 overflow-y-auto">
          {showCreateTask || editingTask ? (
            /* ── Create / Edit form ── */
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => { setShowCreateTask(false); setEditingTask(null); }}
                  className="flex items-center gap-1 text-[11px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
                >
                  <ChevronRight className="w-3 h-3 rotate-180" />
                  All scheduled tasks
                </button>
              </div>
              <h3 className="text-[13px] font-heading font-semibold text-white">
                {editingTask ? "Edit task" : "New scheduled task"}
              </h3>

              {/* Name */}
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Name</label>
                <input
                  type="text"
                  value={editingTask ? editingTask.name : newTask.name}
                  onChange={e => editingTask ? setEditingTask({ ...editingTask, name: e.target.value }) : setNewTask(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., Daily lead research"
                  className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
                />
              </div>

              {/* Prompt */}
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Prompt</label>
                <textarea
                  value={editingTask ? editingTask.prompt : newTask.prompt}
                  onChange={e => editingTask ? setEditingTask({ ...editingTask, prompt: e.target.value }) : setNewTask(p => ({ ...p, prompt: e.target.value }))}
                  placeholder="Describe what Ultron should do in each session"
                  rows={4}
                  className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.15)] resize-none"
                />
              </div>

              {/* Department */}
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Department</label>
                <select
                  value={editingTask ? editingTask.department : newTask.department}
                  onChange={e => editingTask ? setEditingTask({ ...editingTask, department: e.target.value }) : setNewTask(p => ({ ...p, department: e.target.value }))}
                  className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] appearance-none"
                >
                  <option value="general">General</option>
                  <option value="sales">Sales</option>
                  <option value="marketing">Marketing</option>
                  <option value="operations">Operations</option>
                  <option value="research">Research</option>
                </select>
              </div>

              {/* Frequency */}
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Frequency</label>
                <select
                  value={editingTask ? editingTask.frequency : newTask.frequency}
                  onChange={e => editingTask ? setEditingTask({ ...editingTask, frequency: e.target.value }) : setNewTask(p => ({ ...p, frequency: e.target.value }))}
                  className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] appearance-none"
                >
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>

              {/* Time */}
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Time</label>
                <input
                  type="time"
                  value={editingTask ? editingTask.time : newTask.time}
                  onChange={e => editingTask ? setEditingTask({ ...editingTask, time: e.target.value }) : setNewTask(p => ({ ...p, time: e.target.value }))}
                  className="bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
                />
                <p className="text-[10px] text-[rgba(255,255,255,0.35)] mt-1">
                  Runs {(editingTask || newTask).frequency} at {(editingTask || newTask).time || "09:00"} UTC
                </p>
              </div>

              {/* Day of week (for weekly) */}
              {(editingTask ? editingTask.frequency : newTask.frequency) === "weekly" && (
                <div>
                  <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Day</label>
                  <select
                    value={editingTask ? (editingTask.day_of_week ?? 1) : (newTask.day_of_week ?? 1)}
                    onChange={e => {
                      const val = parseInt(e.target.value);
                      if (editingTask) { setEditingTask({ ...editingTask, day_of_week: val }); } else { setNewTask(p => ({ ...p, day_of_week: val })); }
                    }}
                    className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] appearance-none"
                  >
                    <option value={0}>Sunday</option>
                    <option value={1}>Monday</option>
                    <option value={2}>Tuesday</option>
                    <option value={3}>Wednesday</option>
                    <option value={4}>Thursday</option>
                    <option value={5}>Friday</option>
                    <option value={6}>Saturday</option>
                  </select>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => { setShowCreateTask(false); setEditingTask(null); }}
                  className="px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.6)] hover:text-white rounded-lg border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    if (editingTask) {
                      setTaskSaving(true);
                      await handleUpdateTask(editingTask.id, {
                        name: editingTask.name,
                        prompt: editingTask.prompt,
                        department: editingTask.department,
                        frequency: editingTask.frequency,
                        time: editingTask.time,
                        day_of_week: editingTask.day_of_week,
                      });
                      setEditingTask(null);
                      setTaskSaving(false);
                    } else {
                      await handleCreateTask();
                    }
                  }}
                  disabled={taskSaving || !(editingTask ? editingTask.name && editingTask.prompt : newTask.name && newTask.prompt)}
                  className="px-4 py-1.5 text-[11px] font-medium text-white bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] rounded-lg border border-[rgba(255,255,255,0.1)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {taskSaving ? "Saving..." : editingTask ? "Save" : "Create"}
                </button>
              </div>
            </div>
          ) : (
            /* ── Task list ── */
            <div className="p-3 space-y-2">
              {scheduledLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.15)] border-t-white rounded-full animate-spin" />
                </div>
              ) : scheduledTasks.length === 0 ? (
                <div className="text-center py-12">
                  <Clock className="w-8 h-8 mx-auto mb-3 text-[rgba(255,255,255,0.15)]" />
                  <p className="text-[11px] text-[rgba(255,255,255,0.45)] font-heading">
                    No scheduled tasks yet
                  </p>
                  <p className="text-[10px] text-[rgba(255,255,255,0.35)] mt-1 mb-4">
                    Create a scheduled task to run Ultron on a schedule.
                  </p>
                  <button
                    onClick={() => setShowCreateTask(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.6)] border border-[rgba(255,255,255,0.1)] rounded-lg hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-all"
                  >
                    <Plus className="w-3 h-3" />
                    Create scheduled task
                  </button>
                </div>
              ) : (
                <>
                  {/* Create button */}
                  <button
                    onClick={() => setShowCreateTask(true)}
                    className="w-full flex items-center gap-1.5 px-3 py-2 text-[11px] text-[rgba(255,255,255,0.5)] border border-dashed border-[rgba(255,255,255,0.08)] rounded-lg hover:bg-[rgba(255,255,255,0.03)] hover:text-white hover:border-[rgba(255,255,255,0.15)] transition-all"
                  >
                    <Plus className="w-3 h-3" />
                    New task
                  </button>

                  {/* Task cards */}
                  {scheduledTasks.map(task => {
                    const isRunning = runningTaskId === task.id || task.last_result === "running...";
                    const lastRunFailed = task.last_result?.startsWith("Error:");

                    return (
                      <div
                        key={task.id}
                        className="relative rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]"
                      >
                        <div className="px-3 py-2.5">
                          {/* Header row */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="text-[12px] text-[rgba(255,255,255,0.8)] font-medium truncate">
                                {task.name}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[10px] text-[rgba(255,255,255,0.35)] capitalize">
                                  {task.frequency}
                                </span>
                                <span className="text-[10px] text-[rgba(255,255,255,0.25)]">&middot;</span>
                                <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                                  {task.time}
                                </span>
                                {task.department !== "general" && (
                                  <>
                                    <span className="text-[10px] text-[rgba(255,255,255,0.25)]">&middot;</span>
                                    <span className="text-[10px] text-[rgba(255,255,255,0.35)] capitalize">
                                      {task.department}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Toggle + menu */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => handleUpdateTask(task.id, { enabled: !task.enabled } as Partial<ScheduledTask>)}
                                className={`p-1 rounded transition-colors ${task.enabled ? "text-green-400/70 hover:text-green-400" : "text-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.4)]"}`}
                                title={task.enabled ? "Pause" : "Resume"}
                              >
                                {task.enabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                              <div className="relative">
                                <button
                                  onClick={() => setTaskMenuOpen(taskMenuOpen === task.id ? null : task.id)}
                                  className="p-1 text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.5)] transition-colors"
                                >
                                  <MoreHorizontal className="w-3 h-3" />
                                </button>
                                {taskMenuOpen === task.id && (
                                  <div className="absolute right-0 bottom-full mb-1 z-50 w-32 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-lg shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
                                    <button
                                      onClick={() => handleRunNow(task.id)}
                                      className="w-full px-3 py-1.5 text-left text-[11px] text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.06)] flex items-center gap-2"
                                    >
                                      <Play className="w-3 h-3" /> Run now
                                    </button>
                                    <button
                                      onClick={() => { setEditingTask(task); setTaskMenuOpen(null); }}
                                      className="w-full px-3 py-1.5 text-left text-[11px] text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.06)] flex items-center gap-2"
                                    >
                                      <Pencil className="w-3 h-3" /> Edit
                                    </button>
                                    <button
                                      onClick={() => handleDeleteTask(task.id)}
                                      className="w-full px-3 py-1.5 text-left text-[11px] text-red-400/70 hover:bg-[rgba(255,255,255,0.06)] flex items-center gap-2"
                                    >
                                      <Trash2 className="w-3 h-3" /> Delete
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Prompt preview */}
                          <p className="text-[10px] text-[rgba(255,255,255,0.35)] mt-1.5 line-clamp-2 leading-relaxed">
                            {task.prompt}
                          </p>

                          {/* Status row */}
                          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[rgba(255,255,255,0.04)]">
                            {isRunning ? (
                              <div className="flex items-center gap-1.5">
                                <div className="w-3 h-3 border-2 border-[rgba(255,255,255,0.15)] border-t-white rounded-full animate-spin" />
                                <span className="text-[10px] text-[rgba(255,255,255,0.5)] animate-pulse">Running...</span>
                              </div>
                            ) : task.last_run_at ? (
                              <div className="flex items-center gap-1.5">
                                {lastRunFailed ? (
                                  <AlertTriangle className="w-3 h-3 text-red-400/60" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3 text-green-400/50" />
                                )}
                                <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                                  {formatRelativeTime(task.last_run_at)}
                                </span>
                                {task.run_count > 0 && (
                                  <>
                                    <span className="text-[10px] text-[rgba(255,255,255,0.2)]">&middot;</span>
                                    <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                                      {task.run_count} run{task.run_count !== 1 ? "s" : ""}
                                    </span>
                                  </>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
                                Not run yet
                              </span>
                            )}
                            <div className="flex-1" />
                            {task.next_run_at && task.enabled && (
                              <span className="text-[10px] text-[rgba(255,255,255,0.25)]" title={`Next: ${new Date(task.next_run_at).toLocaleString()}`}>
                                Next: {formatRelativeTime(task.next_run_at)}
                              </span>
                            )}
                            {!task.enabled && (
                              <span className="text-[10px] text-[rgba(255,255,255,0.2)]">Paused</span>
                            )}
                          </div>

                          {/* Last result preview */}
                          {task.last_result && task.last_result !== "running..." && (
                            <p className={`text-[10px] mt-1.5 line-clamp-2 leading-relaxed ${lastRunFailed ? "text-red-400/50" : "text-[rgba(255,255,255,0.3)]"}`}>
                              {task.last_result.slice(0, 150)}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─── CANVAS VIEW — rendered canvas blocks ─── */}
      {panelTab === "canvas" && (
        <div className="flex-1 overflow-y-auto">
          {deliverables.length === 0 ? (
            <div className="text-center py-16 px-6">
              <FileText className="w-8 h-8 mx-auto mb-3 text-[rgba(255,255,255,0.15)]" />
              <p className="text-[11px] text-[rgba(255,255,255,0.45)] font-heading mb-1">
                No canvases yet
              </p>
              <p className="text-[10px] text-[rgba(255,255,255,0.35)]">
                Visual canvases generated by Ultron will render here.
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-6">
              {/* Toolbar: count + fullscreen + export */}
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                  {deliverables.length} canvas{deliverables.length !== 1 ? "es" : ""}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCanvasFullscreen(true)}
                    className="flex items-center gap-1 text-[10px] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                    title="Fullscreen"
                  >
                    <Maximize2 className="w-3 h-3" />
                    Fullscreen
                  </button>
                  {deliverables.length > 1 && (
                    <button
                      onClick={downloadAll}
                      className="flex items-center gap-1 text-[10px] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      Export
                    </button>
                  )}
                </div>
              </div>

              {deliverables.map((d) => {
                const canvasMeta = CANVAS_META[d.type];
                const typeLabel = canvasMeta?.label || d.type.replace(/_/g, " ");

                return (
                  <div key={d.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-medium text-[rgba(255,255,255,0.6)] uppercase tracking-wider">
                        {d.title || typeLabel}
                      </p>
                      <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
                        {formatRelativeTime(d.timestamp)}
                      </span>
                    </div>
                    {d.data && (
                      <Suspense fallback={<div className="h-24 rounded-xl bg-[rgba(255,255,255,0.02)] animate-pulse" />}>
                        <CanvasBlock type={d.type} data={d.data} />
                      </Suspense>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── CANVAS FULLSCREEN OVERLAY ─── */}
      {canvasFullscreen && (
        <div className="fixed inset-0 z-[100] bg-[#0A0A0A] flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(255,255,255,0.08)]">
            <div className="flex items-center gap-3">
              <FileText className="w-4 h-4 text-[rgba(255,255,255,0.5)]" />
              <span className="text-sm font-heading font-semibold text-white">
                Canvas ({deliverables.length})
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={downloadAll}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-[rgba(255,255,255,0.5)] hover:text-white border border-[rgba(255,255,255,0.1)] rounded-lg hover:bg-[rgba(255,255,255,0.05)] transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                Export all
              </button>
              <button
                onClick={() => setCanvasFullscreen(false)}
                className="p-2 text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.08)] rounded-lg transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-8">
            <div className="max-w-5xl mx-auto space-y-8">
              {deliverables.map((d) => {
                const canvasMeta = CANVAS_META[d.type];
                const typeLabel = canvasMeta?.label || d.type.replace(/_/g, " ");
                return (
                  <div key={d.id} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-[rgba(255,255,255,0.7)] uppercase tracking-wider">
                        {d.title || typeLabel}
                      </p>
                      <span className="text-xs text-[rgba(255,255,255,0.3)]">
                        {formatRelativeTime(d.timestamp)}
                      </span>
                    </div>
                    {d.data && (
                      <Suspense fallback={<div className="h-32 rounded-xl bg-[rgba(255,255,255,0.02)] animate-pulse" />}>
                        <CanvasBlock type={d.type} data={d.data} />
                      </Suspense>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ─── DEALS VIEW ─── */}
      {panelTab === "deals" && (() => {
        // Sample pipeline data when no real deals exist
        const SAMPLE_DEALS: Deal[] = [
          { id: "s1", user_id: "", company: "Acme Corp", contact_name: "Sarah Chen", contact_email: "sarah@acme.com", value: 48000, stage: "discovery", probability: 20, source: "inbound", notes: "", created_at: new Date(Date.now() - 12 * 86400000).toISOString(), updated_at: new Date(Date.now() - 2 * 86400000).toISOString() } as Deal,
          { id: "s2", user_id: "", company: "TechFlow Inc", contact_name: "Mike Rodriguez", contact_email: "mike@techflow.io", value: 125000, stage: "proposal", probability: 45, source: "outbound", notes: "", created_at: new Date(Date.now() - 20 * 86400000).toISOString(), updated_at: new Date(Date.now() - 1 * 86400000).toISOString() } as Deal,
          { id: "s3", user_id: "", company: "Nexus Digital", contact_name: "Lisa Park", contact_email: "lisa@nexus.co", value: 72000, stage: "negotiation", probability: 65, source: "referral", notes: "", created_at: new Date(Date.now() - 30 * 86400000).toISOString(), updated_at: new Date(Date.now() - 3 * 86400000).toISOString() } as Deal,
          { id: "s4", user_id: "", company: "CloudBase", contact_name: "James Wu", contact_email: "james@cloudbase.dev", value: 95000, stage: "verbal", probability: 85, source: "inbound", notes: "", created_at: new Date(Date.now() - 45 * 86400000).toISOString(), updated_at: new Date(Date.now() - 1 * 86400000).toISOString() } as Deal,
          { id: "s5", user_id: "", company: "GreenScale", contact_name: "Ana Torres", contact_email: "ana@greenscale.com", value: 38000, stage: "discovery", probability: 15, source: "outbound", notes: "", created_at: new Date(Date.now() - 5 * 86400000).toISOString(), updated_at: new Date(Date.now() - 1 * 86400000).toISOString() } as Deal,
          { id: "s6", user_id: "", company: "DataVault", contact_name: "Raj Patel", contact_email: "raj@datavault.io", value: 210000, stage: "contract", probability: 90, source: "referral", notes: "", created_at: new Date(Date.now() - 60 * 86400000).toISOString(), updated_at: new Date().toISOString() } as Deal,
          { id: "s7", user_id: "", company: "PixelForge", contact_name: "Emma Blake", contact_email: "emma@pixelforge.co", value: 55000, stage: "won", probability: 100, source: "inbound", notes: "", created_at: new Date(Date.now() - 90 * 86400000).toISOString(), updated_at: new Date(Date.now() - 10 * 86400000).toISOString() } as Deal,
          { id: "s8", user_id: "", company: "Orbit Systems", contact_name: "Tom Lee", contact_email: "tom@orbit.io", value: 32000, stage: "won", probability: 100, source: "outbound", notes: "", created_at: new Date(Date.now() - 75 * 86400000).toISOString(), updated_at: new Date(Date.now() - 5 * 86400000).toISOString() } as Deal,
          { id: "s9", user_id: "", company: "Blueshift", contact_name: "Kara Novak", contact_email: "kara@blueshift.dev", value: 18000, stage: "lost", probability: 0, source: "inbound", notes: "", created_at: new Date(Date.now() - 40 * 86400000).toISOString(), updated_at: new Date(Date.now() - 15 * 86400000).toISOString() } as Deal,
        ];
        const displayDeals = deals.length > 0 ? deals : SAMPLE_DEALS;
        const isSample = deals.length === 0;

        const active = displayDeals.filter((d) => !["won", "lost"].includes(d.stage));
        const won = displayDeals.filter((d) => d.stage === "won");
        const lost = displayDeals.filter((d) => d.stage === "lost");
        const totalPipeline = active.reduce((s, d) => s + (Number(d.value) || 0), 0);
        const weightedPipeline = active.reduce((s, d) => s + (Number(d.value) || 0) * (d.probability / 100), 0);
        const wonValue = won.reduce((s, d) => s + (Number(d.value) || 0), 0);
        const closedTotal = won.length + lost.length;
        const winRate = closedTotal > 0 ? Math.round((won.length / closedTotal) * 100) : 0;
        const dealsWithValue = displayDeals.filter((d) => (Number(d.value) || 0) > 0);
        const avgDealValue = dealsWithValue.length > 0 ? dealsWithValue.reduce((s, d) => s + (Number(d.value) || 0), 0) / dealsWithValue.length : 0;
        const wonWithDates = won.filter((d) => d.created_at && d.updated_at);
        const avgCycleTime = wonWithDates.length > 0 ? Math.round(wonWithDates.reduce((s, d) => s + (new Date(d.updated_at).getTime() - new Date(d.created_at).getTime()) / 86400000, 0) / wonWithDates.length) : 0;
        const velocity = avgCycleTime > 0 ? (active.length * avgDealValue * (winRate / 100)) / avgCycleTime : 0;
        const now = Date.now();
        const stalledDeals = active.filter((d) => (now - new Date(d.updated_at).getTime()) > 14 * 86400000);
        const stalledValue = stalledDeals.reduce((s, d) => s + (Number(d.value) || 0), 0);
        const forecastConfidence = totalPipeline > 0 ? Math.round((weightedPipeline / totalPipeline) * 100) : 0;
        const stages = ["discovery", "proposal", "negotiation", "verbal", "contract"];
        const stageLabelsMap: Record<string, string> = { discovery: "Discovery", proposal: "Proposal", negotiation: "Negotiation", verbal: "Verbal", contract: "Contract", won: "Won", lost: "Lost" };
        const stageColors: Record<string, string> = { discovery: "bg-blue-500/20", proposal: "bg-amber-500/20", negotiation: "bg-purple-500/20", verbal: "bg-emerald-500/20", contract: "bg-[rgba(218,78,36,0.2)]" };

        return (
          <div className="flex-1 overflow-y-auto">
            <div className="p-3 space-y-3">

              {isSample && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[rgba(218,78,36,0.08)] border border-[rgba(218,78,36,0.15)]">
                  <span className="text-[10px] text-[#DA4E24] font-medium">Sample data</span>
                  <span className="text-[10px] text-[rgba(255,255,255,0.4)]">Create deals to see your real pipeline</span>
                </div>
              )}

              {/* ── Pipeline Funnel ── */}
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl overflow-hidden">
                <div className="px-3 py-2.5 border-b border-[rgba(255,255,255,0.06)]">
                  <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Pipeline</p>
                </div>
                <div className="divide-y divide-[rgba(255,255,255,0.04)]">
                  {stages.map((stage) => {
                    const stageDeals = displayDeals.filter((d) => d.stage === stage);
                    const stageValue = stageDeals.reduce((s, d) => s + (Number(d.value) || 0), 0);
                    const isExpanded = !!expandedStages[stage];
                    return (
                      <div key={stage}>
                        <button
                          onClick={() => setExpandedStages((prev) => ({ ...prev, [stage]: !prev[stage] }))}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-[rgba(255,255,255,0.03)] transition-colors text-left"
                        >
                          {isExpanded ? <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)] shrink-0" /> : <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)] shrink-0" />}
                          <span className="text-xs text-white font-medium flex-1">{stageLabelsMap[stage]}</span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.5)] tabular-nums">{stageDeals.length}</span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.4)] tabular-nums w-16 text-right">{formatCurrency(stageValue)}</span>
                        </button>
                        {isExpanded && stageDeals.length > 0 && (
                          <div className="px-3 pb-2 space-y-1">
                            {stageDeals.map((deal) => (
                              <div key={deal.id} className={`flex items-center gap-2 px-2.5 py-2 rounded-lg ${stageColors[stage] || "bg-[rgba(255,255,255,0.03)]"} border border-[rgba(255,255,255,0.04)]`}>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs text-white font-medium truncate">{deal.company || "Unknown"}</p>
                                  {deal.contact_name && (
                                    <p className="text-[10px] text-[rgba(255,255,255,0.5)] truncate">{deal.contact_name}</p>
                                  )}
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="text-xs text-white font-medium tabular-nums">{formatCurrency(Number(deal.value) || 0)}</p>
                                  <p className="text-[10px] text-[rgba(255,255,255,0.4)] tabular-nums">{deal.probability}%</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {isExpanded && stageDeals.length === 0 && (
                          <p className="px-8 pb-2 text-[10px] text-[rgba(255,255,255,0.3)]">No deals</p>
                        )}
                      </div>
                    );
                  })}
                  {/* Won / Lost summary */}
                  {(won.length > 0 || lost.length > 0) && (
                    <div className="px-3 py-2 flex items-center gap-3">
                      {won.length > 0 && (
                        <span className="text-[10px] text-emerald-400 font-medium">Won: {won.length} ({formatCurrency(wonValue)})</span>
                      )}
                      {lost.length > 0 && (
                        <span className="text-[10px] text-red-400 font-medium">Lost: {lost.length}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* ── Revenue ── */}
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4">
                <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1">Revenue</p>
                <p className="text-2xl font-heading font-bold text-white">{formatCurrency(wonValue)}</p>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-[10px] text-[rgba(255,255,255,0.5)]">{won.length} deal{won.length !== 1 ? "s" : ""} closed</span>
                  {winRate > 0 && (
                    <span className="text-[10px] text-emerald-400 font-medium">{winRate}% win rate</span>
                  )}
                </div>
              </div>

              {/* ── Key Metrics (2×2) ── */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-3">
                  <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Total Pipeline</p>
                  <p className="text-sm font-heading font-bold text-white">{formatCurrency(totalPipeline)}</p>
                </div>
                <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-3">
                  <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Weighted Pipeline</p>
                  <p className="text-sm font-heading font-bold text-white">{formatCurrency(weightedPipeline)}</p>
                </div>
                <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-3">
                  <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Avg Deal Value</p>
                  <p className="text-sm font-heading font-bold text-white">{formatCurrency(avgDealValue)}</p>
                </div>
                <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-3">
                  <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Avg Cycle</p>
                  <p className="text-sm font-heading font-bold text-white">{avgCycleTime > 0 ? `${avgCycleTime}d` : "—"}</p>
                </div>
              </div>

              {/* ── Pipeline Health ── */}
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4">
                <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3">Pipeline Health</p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)]">
                    <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Velocity</p>
                    <p className="text-sm font-heading font-bold text-white">{formatCurrency(velocity)}</p>
                    <p className="text-[9px] text-[rgba(255,255,255,0.4)]">per day</p>
                  </div>
                  <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)]">
                    <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">At Risk</p>
                    <p className={`text-sm font-heading font-bold ${stalledDeals.length > 0 ? "text-red-400" : "text-white"}`}>{formatCurrency(stalledValue)}</p>
                    <p className="text-[9px] text-[rgba(255,255,255,0.4)]">{stalledDeals.length} stalled</p>
                  </div>
                </div>
              </div>

              {/* ── Forecast vs Target ── */}
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4">
                <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3">Forecast vs Target</p>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="text-center">
                    <p className="text-sm font-heading font-bold text-white">{winRate}%</p>
                    <p className="text-[9px] text-[rgba(255,255,255,0.4)]">win rate</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-heading font-bold text-white">{forecastConfidence}%</p>
                    <p className="text-[9px] text-[rgba(255,255,255,0.4)]">confidence</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-heading font-bold text-white">{displayDeals.length}</p>
                    <p className="text-[9px] text-[rgba(255,255,255,0.4)]">total deals</p>
                  </div>
                </div>
                {/* Stage bars */}
                <div className="space-y-1.5">
                  {stages.map((stage) => {
                    const stgDeals = displayDeals.filter((d) => d.stage === stage);
                    const stgValue = stgDeals.reduce((s, d) => s + (Number(d.value) || 0), 0);
                    const pct = totalPipeline > 0 ? (stgValue / totalPipeline) * 100 : 0;
                    return (
                      <div key={stage} className="flex items-center gap-2">
                        <span className="text-[9px] text-[rgba(255,255,255,0.6)] font-heading w-16 capitalize truncate">{stageLabelsMap[stage]}</span>
                        <div className="flex-1 h-4 bg-[rgba(255,255,255,0.03)] rounded overflow-hidden relative">
                          <div className="h-full bg-[rgba(218,78,36,0.3)] rounded transition-all" style={{ width: `${Math.max(pct, 2)}%` }} />
                        </div>
                        <span className="text-[9px] text-[rgba(255,255,255,0.4)] tabular-nums w-10 text-right">{stgDeals.length}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ── Stripe Revenue ── */}
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4">
                <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3">Stripe Revenue</p>
                {dealsRevenue ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)]">
                      <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">MRR</p>
                      <p className="text-sm font-heading font-bold text-white">{formatCurrency(dealsRevenue.mrr)}</p>
                      <p className="text-[9px] text-[rgba(255,255,255,0.4)]">ARR {formatCurrency(dealsRevenue.arr)}</p>
                    </div>
                    <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)]">
                      <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Collected (30d)</p>
                      <p className="text-sm font-heading font-bold text-white">{formatCurrency(dealsRevenue.totalCollected)}</p>
                      <p className="text-[9px] text-[rgba(255,255,255,0.4)]">{dealsRevenue.activeSubscriptions} active subs</p>
                    </div>
                    <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)]">
                      <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Outstanding</p>
                      <p className="text-sm font-heading font-bold text-white">{formatCurrency(dealsRevenue.outstanding)}</p>
                      <p className="text-[9px] text-[rgba(255,255,255,0.4)]">unpaid invoices</p>
                    </div>
                    <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)]">
                      <p className="text-[10px] text-[rgba(255,255,255,0.6)] font-heading mb-0.5">Subscriptions</p>
                      <p className={`text-sm font-heading font-bold ${dealsRevenue.pastDueSubscriptions > 0 ? "text-red-400" : "text-white"}`}>{dealsRevenue.activeSubscriptions}</p>
                      <p className="text-[9px] text-[rgba(255,255,255,0.4)]">{dealsRevenue.pastDueSubscriptions > 0 ? `${dealsRevenue.pastDueSubscriptions} past due` : "all current"}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[10px] text-[rgba(255,255,255,0.4)]">Connect Stripe to see revenue metrics.</p>
                )}
              </div>

            </div>
          </div>
        );
      })()}
    </div>
  );
}
