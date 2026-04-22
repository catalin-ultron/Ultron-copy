"use client";

import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { supabase } from "@/lib/supabase";

const BuilderCanvas = lazy(() => import("@/components/BuilderCanvas"));
const CanvasBlock = lazy(() => import("@/components/canvas/CanvasBlock"));
const BrainGraph = lazy(() => import("@/components/BrainGraph"));
const PostComposer = lazy(() => import("@/components/content/PostComposer"));
const PostDetailPanel = lazy(() => import("@/components/content/PostDetailPanel"));
const ContentCalendarView = lazy(() => import("@/components/content/ContentCalendarView"));
const DomainManager = lazy(() => import("@/components/crm/DomainManager"));
const SequencePreviewPanel = lazy(() => import("@/components/crm/SequencePreviewPanel"));
const SegmentsManagerPanel = lazy(() => import("@/components/crm/SegmentsManagerPanel"));
import type { SequencePreviewData } from "@/components/crm/SequencePreviewPanel";
const WorkflowBuilder = lazy(() => import("@/components/crm/WorkflowBuilder"));
import { PlatformIcon } from "@/components/content/PlatformIcon";
import { formatRelativeTime, formatCurrency } from "@/lib/utils";
import { Deal, Profile, CreditTransaction, Lead, EmailSequence, SocialPost, SocialAccount, CrmWorkflow, AutomationRule } from "@/lib/supabase";
import { AreaChart, Area, ResponsiveContainer, Tooltip, RadarChart, Radar as RechartsRadar, PolarGrid, PolarAngleAxis } from "recharts";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  Shield, Brain, Eye, Zap, Activity, Trash2,
  Search, Mail, Globe, BarChart3, Save, HeartPulse,
  Monitor, BookOpen, ListChecks, CheckCircle2, AlertTriangle,
  Table2, Columns3, Gauge, CalendarDays, CreditCard, Clock,
  Triangle, Grid3X3, CheckSquare, GitBranch, Target, Radar,
  FileText, Download, ChevronRight, ChevronDown,
  Plus, Play, Pause, MoreHorizontal, Pencil, Maximize2, X,
  Loader2, Check, Crown, Coins, ChevronUp, User,
  Users, PenLine, Send, RefreshCw,
  Twitter, Linkedin, Instagram,
  Upload, Link2, LogOut, Code2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const AGENT_TABS = ["SENTINEL", "CORTEX", "SPECTER", "STRIKER", "PULSE"] as const;
type AgentTab = (typeof AGENT_TABS)[number];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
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
// eslint-disable-next-line @typescript-eslint/no-unused-vars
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


interface DispatchEvent {
  agent: AgentTab;
  time: number;
}

interface AgentActivitySidebarProps {
  dispatchedAgent?: DispatchEvent | null;
}

// ── Top-level panel tabs ──────────────────────────────────────────────────

type PanelTab = "activity" | "canvas" | "builder" | "preview" | "scheduled" | "deals" | "settings" | "brain";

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

// Keep for backwards compat with generate_deck SSE path
interface BuilderContent {
  code: string;
  title: string;
}

export interface SandboxArtifact {
  id: string;
  name: string;
  type: "html" | "code" | "file" | "data" | "markdown" | "url" | "image" | "pdf";
  content?: string;
  url?: string;
  language?: string;
  created_at: string;
}

export default function AgentActivitySidebar({ dispatchedAgent, onBuilderActiveChange, initialPanelTab }: AgentActivitySidebarProps & { onBuilderActiveChange?: (active: boolean) => void; initialPanelTab?: PanelTab }) {
  const [panelTab, setPanelTab] = useState<PanelTab>(initialPanelTab || "activity");
  // Artifact list: sandbox save_artifact + builder_code SSE, persisted to localStorage
  const [sandboxArtifacts, setSandboxArtifacts] = useState<SandboxArtifact[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const s = localStorage.getItem("ultron:sandbox-artifacts");
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [workspaceCode, setWorkspaceCode] = useState<string | null>(null);
  const [sandboxPreviewUrl, setSandboxPreviewUrl] = useState<string | null>(null);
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
  const [dealsRevenueLoading, setDealsRevenueLoading] = useState(false);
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
    setDealsRevenueLoading(true);
    try {
      const res = await fetch("/api/stripe/deals");
      if (res.ok) {
        const data = await res.json();
        if (data.mrr !== undefined) setDealsRevenue(data);
      }
    } catch { /* Stripe not configured */ }
    setDealsRevenueLoading(false);
  }, []);

  useEffect(() => {
    if (panelTab === "deals") { fetchDeals(); fetchDealsRevenue(); }
  }, [panelTab, fetchDeals, fetchDealsRevenue]);

  // Listen for "open settings tab" events from banners
  useEffect(() => {
    const handler = () => setPanelTab("settings");
    window.addEventListener("ultron:open-settings-tab", handler);
    return () => window.removeEventListener("ultron:open-settings-tab", handler);
  }, []);

  // ── Realtime subscription for deals ──
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel("deals-realtime")
      .on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table: "deals", filter: `user_id=eq.${userId}` },
        () => { fetchDeals(); }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, fetchDeals]);

  // ── Activity command center state ──
  const [activityLeads, setActivityLeads] = useState<Lead[]>([]);
  const [activityPosts, setActivityPosts] = useState<SocialPost[]>([]);
  const [activityAccounts, setActivityAccounts] = useState<SocialAccount[]>([]);
  const [activitySequences, setActivitySequences] = useState<EmailSequence[]>([]);
  const [activityAnalytics, setActivityAnalytics] = useState<{ impressions: number; engagement: number; clicks: number; published: number } | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityLeadsOpen, setActivityLeadsOpen] = useState(true);
  const [activityContentOpen, setActivityContentOpen] = useState(true);
  const [activityOutreachOpen, setActivityOutreachOpen] = useState(true);
  // Leads pagination + search
  const [leadsPage, setLeadsPage] = useState(0);
  const [leadsSearch, setLeadsSearch] = useState("");
  const [leadsSearchOpen, setLeadsSearchOpen] = useState(false);
  const LEADS_PER_PAGE = 8;
  // Posts pagination + search
  const [postsPage, setPostsPage] = useState(0);
  const [postsSearch, setPostsSearch] = useState("");
  const [postsSearchOpen, setPostsSearchOpen] = useState(false);
  const POSTS_PER_PAGE = 8;
  // Modals
  const [composeOpen, setComposeOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [domainsOpen, setDomainsOpen] = useState(false);
  const [sequencePreviewOpen, setSequencePreviewOpen] = useState(false);
  const [segmentsOpen, setSegmentsOpen] = useState(false);
  const [sequencesPage, setSequencesPage] = useState(0);
  const SEQUENCES_PER_PAGE = 4;
  const [previewSequence, setPreviewSequence] = useState<SequencePreviewData | null>(null);
  const openDomains = () => { setSequencePreviewOpen(false); setSegmentsOpen(false); setDomainsOpen(true); };
  const openSequencePreview = (s: SequencePreviewData) => { setDomainsOpen(false); setSegmentsOpen(false); setPreviewSequence(s); setSequencePreviewOpen(true); };
  const openSegments = () => { setDomainsOpen(false); setSequencePreviewOpen(false); setSegmentsOpen(true); };
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [activityChannelsOpen, setActivityChannelsOpen] = useState(true);
  const [showCreateWorkflow, setShowCreateWorkflow] = useState(false);
  const [showCreateAutomation, setShowCreateAutomation] = useState(false);
  const [newAutomation, setNewAutomation] = useState({ name: "", trigger_type: "post_published", action_type: "send_report" });
  const [automationSaving, setAutomationSaving] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState<CrmWorkflow | null>(null);

  const fetchActivityData = useCallback(async () => {
    if (!userId) return;
    setActivityLoading(true);
    try {
      const [leadsRes, postsRes, accountsRes, analyticsRes, seqRes] = await Promise.all([
        supabase.from("leads").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(10000),
        fetch("/api/content/posts?limit=100").then(r => r.ok ? r.json() : { posts: [] }),
        fetch("/api/content/accounts").then(r => r.ok ? r.json() : { accounts: [] }),
        fetch("/api/content/analytics?days=30").then(r => r.ok ? r.json() : { postAnalytics: [], accountAnalytics: [] }),
        supabase.from("crm_sequences").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
      ]);
      if (leadsRes.data) setActivityLeads(leadsRes.data);
      if (postsRes.posts) setActivityPosts(postsRes.posts);
      if (accountsRes.accounts) setActivityAccounts(accountsRes.accounts);
      if (seqRes.data) setActivitySequences(seqRes.data);
      // Derive analytics summary
      const pa = analyticsRes.postAnalytics || [];
      if (pa.length > 0) {
        setActivityAnalytics({
          impressions: pa.reduce((s: number, r: { impressions?: number }) => s + (r.impressions || 0), 0),
          engagement: pa.length > 0 ? Math.round((pa.reduce((s: number, r: { engagement_rate?: number }) => s + (r.engagement_rate || 0), 0) / pa.length) * 100) / 100 : 0,
          clicks: pa.reduce((s: number, r: { clicks?: number }) => s + (r.clicks || 0), 0),
          published: (postsRes.posts || []).filter((p: SocialPost) => p.status === "published").length,
        });
      }
    } catch { /* ignore */ }
    setActivityLoading(false);
  }, [userId]);

  useEffect(() => {
    if (panelTab === "activity") fetchActivityData();
  }, [panelTab, fetchActivityData]);

  const handleDisconnectAccount = useCallback(async (id: string) => {
    try {
      await fetch(`/api/content/accounts?id=${id}`, { method: "DELETE" });
      fetchActivityData();
    } catch { /* ignore */ }
  }, [fetchActivityData]);

  const handlePostSave = useCallback(async (post: {
    plain_text: string; platforms: string[]; scheduled_at: string | null;
    status: "draft" | "scheduled"; tags: string[]; media_urls: string[];
  }) => {
    const res = await fetch("/api/content/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(post),
    });
    if (res.ok) {
      setComposeOpen(false);
      fetchActivityData();
    }
  }, [fetchActivityData]);

  const handlePostUpdate = useCallback(async (id: string, updates: Partial<SocialPost>) => {
    await fetch(`/api/content/posts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    fetchActivityData();
    setSelectedPost(prev => prev?.id === id ? { ...prev, ...updates } as SocialPost : prev);
  }, [fetchActivityData]);

  const handlePostDelete = useCallback(async (id: string) => {
    await fetch(`/api/content/posts/${id}`, { method: "DELETE" });
    setSelectedPost(null);
    fetchActivityData();
  }, [fetchActivityData]);

  // ── Scheduled: workflows + automations ──
  const [crmWorkflows, setCrmWorkflows] = useState<CrmWorkflow[]>([]);
  const [contentAutomations, setContentAutomations] = useState<AutomationRule[]>([]);
  const [scheduledSubTab, setScheduledSubTab] = useState<"tasks" | "workflows" | "automations">("tasks");

  const fetchScheduledExtra = useCallback(async () => {
    if (!userId) return;
    try {
      const [wfRes, autoRes] = await Promise.all([
        supabase.from("crm_workflows").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
        fetch("/api/content/automations").then(r => r.ok ? r.json() : { rules: [] }),
      ]);
      if (wfRes.data) setCrmWorkflows(wfRes.data);
      if (autoRes.rules) setContentAutomations(autoRes.rules);
    } catch { /* ignore */ }
  }, [userId]);

  useEffect(() => {
    if (panelTab === "scheduled") fetchScheduledExtra();
  }, [panelTab, fetchScheduledExtra]);

  const handleSaveWorkflow = useCallback(async (wf: Partial<CrmWorkflow>) => {
    if (!userId) return;
    try {
      if (editingWorkflow) {
        await supabase.from("crm_workflows").update(wf).eq("id", editingWorkflow.id);
      } else {
        await supabase.from("crm_workflows").insert({ ...wf, user_id: userId });
      }
      setShowCreateWorkflow(false);
      setEditingWorkflow(null);
      fetchScheduledExtra();
    } catch { /* ignore */ }
  }, [editingWorkflow, userId, fetchScheduledExtra]);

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

  // ── Realtime subscription for scheduled tasks ──
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel("scheduled-tasks-realtime")
      .on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table: "scheduled_tasks", filter: `user_id=eq.${userId}` },
        () => { fetchScheduledTasks(); }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, fetchScheduledTasks]);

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

  // ── Settings state ──
  const [settingsProfile, setSettingsProfile] = useState<Partial<Profile>>({});
  const [settingsEmail, setSettingsEmail] = useState("");
  const [settingsAccessToken, setSettingsAccessToken] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [creditBalance, setCreditBalance] = useState(0);
  const [creditLoading, setCreditLoading] = useState<number | null>(null);
  const [creditTransactions, setCreditTransactions] = useState<CreditTransaction[]>([]);
  const [showUsageHistory, setShowUsageHistory] = useState(false);
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  const fetchSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      setSettingsEmail(session.user.email || "");
      setSettingsAccessToken(session.access_token);

      const [profileRes, creditsRes, txRes] = await Promise.all([
        fetch("/api/profile", { headers: { Authorization: `Bearer ${session.access_token}` } }).then(r => r.ok ? r.json() : { profile: null }),
        fetch(`/api/credits/balance?t=${Date.now()}`, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" }).then(async r => { try { return await r.json(); } catch { return { balance: 0 }; } }),
        supabase.from("credit_transactions").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20),
      ]);
      if (profileRes.profile) setSettingsProfile(profileRes.profile);
      setCreditBalance(creditsRes.balance ?? 0);
      if (txRes.data) setCreditTransactions(txRes.data);
    } catch { /* ignore */ }
    setSettingsLoading(false);
  }, []);

  useEffect(() => {
    if (panelTab === "settings") fetchSettings();
  }, [panelTab, fetchSettings]);

  // ── Realtime subscription for credit transactions ──
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel("credits-realtime")
      .on(
        "postgres_changes" as never,
        { event: "INSERT", schema: "public", table: "credit_transactions", filter: `user_id=eq.${userId}` },
        () => { if (panelTab === "settings") fetchSettings(); }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, panelTab, fetchSettings]);

  const handleSettingsSave = useCallback(async () => {
    setSettingsSaving(true);
    if (!settingsAccessToken) { setSettingsSaving(false); return; }
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${settingsAccessToken}` },
      body: JSON.stringify({ full_name: settingsProfile.full_name || null, updated_at: new Date().toISOString() }),
    });
    if (res.ok) { const { profile: updated } = await res.json(); if (updated) setSettingsProfile(updated); }
    setSettingsSaving(false);
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2000);
  }, [settingsAccessToken, settingsProfile.full_name]);

  const handleSettingsUpgrade = useCallback(async () => {
    setUpgradeLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST", headers: { "Content-Type": "application/json", ...(settingsAccessToken ? { Authorization: `Bearer ${settingsAccessToken}` } : {}) } });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setUpgradeLoading(false);
    } catch { setUpgradeLoading(false); }
  }, [settingsAccessToken]);

  const handleSettingsManageSub = useCallback(async () => {
    setPortalLoading(true);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST", headers: { "Content-Type": "application/json", ...(settingsAccessToken ? { Authorization: `Bearer ${settingsAccessToken}` } : {}) } });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setPortalLoading(false);
    } catch { setPortalLoading(false); }
  }, [settingsAccessToken]);

  const handleSettingsBuyCredits = useCallback(async (amount: number) => {
    setCreditLoading(amount);
    try {
      const res = await fetch("/api/credits/buy", { method: "POST", headers: { "Content-Type": "application/json", ...(settingsAccessToken ? { Authorization: `Bearer ${settingsAccessToken}` } : {}) }, body: JSON.stringify({ amount }) });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setCreditLoading(null);
    } catch { setCreditLoading(null); }
  }, [settingsAccessToken]);

  const handleSettingsCancel = useCallback(async () => {
    if (!cancelReason) return;
    setCancelSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) await supabase.from("cancellation_reasons").insert({ user_id: session.user.id, reason: cancelReason });
      setShowCancelModal(false);
      await handleSettingsManageSub();
    } catch { setCancelSubmitting(false); }
  }, [cancelReason, handleSettingsManageSub]);

  // (Chat tool events removed — no longer shown in Activity tab)


  // Deliverables state — restored from sessionStorage to survive sidebar collapse/remount
  const [deliverables, setDeliverables] = useState<Deliverable[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = sessionStorage.getItem("ultron:deliverables");
      return stored ? (JSON.parse(stored) as Deliverable[]) : [];
    } catch { return []; }
  });

  // Persist deliverables to sessionStorage whenever they change
  useEffect(() => {
    try { sessionStorage.setItem("ultron:deliverables", JSON.stringify(deliverables)); } catch { /* ignore */ }
  }, [deliverables]);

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
      sessionStorage.removeItem("ultron:deliverables");
      setSandboxArtifacts([]);
      setSelectedArtifactId(null);
      try { localStorage.removeItem("ultron:sandbox-artifacts"); } catch { /* ignore */ }
      setPanelTab("activity");
    }
    window.addEventListener("ultron:deliverable", onDeliverable);
    window.addEventListener("ultron:clear-deliverables", onClearDeliverables);
    return () => {
      window.removeEventListener("ultron:deliverable", onDeliverable);
      window.removeEventListener("ultron:clear-deliverables", onClearDeliverables);
    };
  }, []);

  // Listen for builder content events from ChatInterface (generate_deck SSE path)
  useEffect(() => {
    function onBuilderContent(e: Event) {
      const detail = (e as CustomEvent).detail as BuilderContent;
      // Also push into artifacts list so it persists and shows in the list
      const artifact: SandboxArtifact = {
        id: `builder-${Date.now()}`,
        name: detail.title || "Builder",
        type: "html",
        content: detail.code,
        created_at: new Date().toISOString(),
      };
      setSandboxArtifacts(prev => {
        // Replace any existing placeholder with the same name
        const filtered = prev.filter(a => a.name !== "Generating...");
        return [artifact, ...filtered].slice(0, 30);
      });
      setSelectedArtifactId(artifact.id);
      setPanelTab("builder");
    }
    // Auto-switch to builder tab when generate_deck tool starts
    function onToolEvent(e: Event) {
      const event = (e as CustomEvent).detail as ChatToolEvent;
      if (event.phase === "start" && event.name === "generate_deck") {
        const placeholder: SandboxArtifact = {
          id: `builder-generating-${Date.now()}`,
          name: "Generating...",
          type: "html",
          content: "",
          created_at: new Date().toISOString(),
        };
        setSandboxArtifacts(prev => [placeholder, ...prev.filter(a => a.name !== "Generating...")].slice(0, 30));
        setSelectedArtifactId(placeholder.id);
        setPanelTab("builder");
      }
    }
    // Switch to canvas tab when user clicks ref card in chat
    function onShowCanvas() {
      setPanelTab("canvas");
    }
    function onSandboxPreview(e: Event) {
      const { url } = (e as CustomEvent).detail as { url: string };
      setSandboxPreviewUrl(url);
      setPanelTab("preview" as PanelTab);
    }
    window.addEventListener("ultron:builder-content", onBuilderContent);
    window.addEventListener("ultron:chat-tool-event", onToolEvent);
    window.addEventListener("ultron:show-canvas-tab", onShowCanvas);
    window.addEventListener("ultron:sandbox-preview", onSandboxPreview);
    return () => {
      window.removeEventListener("ultron:builder-content", onBuilderContent);
      window.removeEventListener("ultron:chat-tool-event", onToolEvent);
      window.removeEventListener("ultron:show-canvas-tab", onShowCanvas);
      window.removeEventListener("ultron:sandbox-preview", onSandboxPreview);
    };
  }, []);

  // Notify parent when canvas, builder, or brain tab is active (for layout expansion)
  useEffect(() => {
    onBuilderActiveChange?.(panelTab === "canvas" || panelTab === "builder" || panelTab === "preview" || panelTab === "brain");
  }, [panelTab, onBuilderActiveChange]);

  // ── Broadcast panel state for the unified top nav (rendered in ChatInterface) ──
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("ultron:panel-state", {
      detail: {
        panelTab,
        deliverablesCount: deliverables.length,
        dealsCount: deals.length,
        sandboxArtifactsCount: sandboxArtifacts.length,
        scheduledEnabledCount: scheduledTasks.filter(t => t.enabled).length,
        sandboxPreviewUrl,
      },
    }));
  }, [panelTab, deliverables.length, deals.length, sandboxArtifacts.length, scheduledTasks, sandboxPreviewUrl]);

  // Listen for "Go to Memory" event from ChatInterface
  useEffect(() => {
    const handler = () => setPanelTab("brain");
    window.addEventListener("ultron:switch-brain-memories", handler);
    return () => window.removeEventListener("ultron:switch-brain-memories", handler);
  }, []);

  // ── Bridge to ChatInterface top nav (panel tab buttons live there now) ──
  useEffect(() => {
    function onSetPanelTab(e: Event) {
      const tab = (e as CustomEvent).detail?.tab as PanelTab | undefined;
      if (tab) setPanelTab(tab);
    }
    window.addEventListener("ultron:set-panel-tab", onSetPanelTab);
    return () => window.removeEventListener("ultron:set-panel-tab", onSetPanelTab);
  }, []);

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

  // Get user session + workspace code
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return;
      setUserId(session.user.id);
      // Fetch workspace_code for Realtime artifact subscription
      const { data: profile } = await supabase
        .from("profiles")
        .select("workspace_code")
        .eq("user_id", session.user.id)
        .single();
      if (profile?.workspace_code) setWorkspaceCode(profile.workspace_code);
    });
  }, []);

  // Fallback fetch: load recent artifacts from DB on mount (catches anything Realtime missed)
  const fetchArtifacts = useCallback(async (wc: string) => {
    const { data } = await supabase
      .from("sandbox_artifacts")
      .select("id, name, type, content, url, language, created_at")
      .eq("workspace_code", wc)
      .order("created_at", { ascending: false })
      .limit(30);
    if (!data || data.length === 0) return;
    setSandboxArtifacts(prev => {
      const existingIds = new Set(prev.map(a => a.id));
      const incoming = (data as SandboxArtifact[]).filter(a => !existingIds.has(a.id));
      if (incoming.length === 0) return prev;
      const merged = [...incoming, ...prev].slice(0, 30);
      return merged;
    });
    setSelectedArtifactId(prev => prev ?? (data[0]?.id ?? null));
  }, []);

  useEffect(() => {
    if (!workspaceCode) return;
    fetchArtifacts(workspaceCode);
  }, [workspaceCode, fetchArtifacts]);

  // Re-fetch artifacts whenever a sandbox task tool ends (covers Realtime gaps)
  useEffect(() => {
    if (!workspaceCode) return;
    const wc = workspaceCode; // capture narrowed non-null for the closure
    const SANDBOX_TOOLS = new Set(["code_task", "research_task", "data_task", "deploy_task", "multi_agent_task", "complex_execution"]);
    function onToolEvent(e: Event) {
      const event = (e as CustomEvent).detail as ChatToolEvent;
      if (event.phase === "end" && SANDBOX_TOOLS.has(event.name)) {
        // Short delay so the DB write propagates before we fetch
        setTimeout(() => fetchArtifacts(wc), 2000);
      }
    }
    window.addEventListener("ultron:chat-tool-event", onToolEvent);
    return () => window.removeEventListener("ultron:chat-tool-event", onToolEvent);
  }, [workspaceCode, fetchArtifacts]);

  // Persist sandbox artifacts to localStorage (keep last 30)
  useEffect(() => {
    try { localStorage.setItem("ultron:sandbox-artifacts", JSON.stringify(sandboxArtifacts.slice(0, 30))); } catch { /* ignore */ }
  }, [sandboxArtifacts]);

  // Supabase Realtime: pick up new sandbox_artifacts saved by the MCP during tasks
  useEffect(() => {
    if (!workspaceCode) return;
    const channel = supabase
      .channel("sandbox-artifacts-realtime")
      .on(
        "postgres_changes" as never,
        { event: "INSERT", schema: "public", table: "sandbox_artifacts", filter: `workspace_code=eq.${workspaceCode}` },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new;
          const artifact: SandboxArtifact = {
            id: row.id as string,
            name: row.name as string,
            type: row.type as SandboxArtifact["type"],
            content: row.content as string | undefined,
            url: row.url as string | undefined,
            language: row.language as string | undefined,
            created_at: row.created_at as string,
          };
          setSandboxArtifacts(prev => [artifact, ...prev].slice(0, 30));
          setSelectedArtifactId(artifact.id);
          setPanelTab("builder");
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [workspaceCode]);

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
    <div className="w-full h-full bg-[#1a1a1a] flex flex-col">
      {/* Top-level tab bar moved into ChatInterface's main top nav.
          Panel state is bridged via "ultron:set-panel-tab" / "ultron:panel-state" events. */}

      {/* ─── ACTIVITY VIEW — Mini Command Center ─── */}
      {panelTab === "activity" && (() => {
        // Leads: filter + paginate
        const filteredLeads = leadsSearch
          ? activityLeads.filter(l =>
              (l.name || "").toLowerCase().includes(leadsSearch.toLowerCase()) ||
              (l.company || "").toLowerCase().includes(leadsSearch.toLowerCase()) ||
              (l.email || "").toLowerCase().includes(leadsSearch.toLowerCase())
            )
          : activityLeads;
        const totalLeadsPages = Math.max(1, Math.ceil(filteredLeads.length / LEADS_PER_PAGE));
        const pagedLeads = filteredLeads.slice(leadsPage * LEADS_PER_PAGE, (leadsPage + 1) * LEADS_PER_PAGE);
        const hotLeads = activityLeads.filter(l => l.score >= 80 || l.status === "hot");
        const newLeads7d = activityLeads.filter(l => (Date.now() - new Date(l.created_at).getTime()) < 7 * 86400000);
        const avgScore = activityLeads.length > 0 ? Math.round(activityLeads.reduce((s, l) => s + (l.score || 0), 0) / activityLeads.length) : 0;
        // Sparkline
        const leadsSparkData = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(); d.setDate(d.getDate() - (6 - i));
          return { day: d.toLocaleDateString("en", { weekday: "short" }), count: activityLeads.filter(l => new Date(l.created_at).toDateString() === d.toDateString()).length };
        });
        // Content stats
        const publishedPosts = activityPosts.filter(p => p.status === "published");
        const scheduledPosts = activityPosts.filter(p => p.status === "scheduled");
        const draftPosts = activityPosts.filter(p => p.status === "draft");
        // Outreach stats
        const activeSeq = activitySequences.filter(s => s.status === "active");
        const totalEnrolled = activitySequences.reduce((s, seq) => s + (seq.enrolled_count || 0), 0);
        const totalReplies = activitySequences.reduce((s, seq) => s + (seq.reply_count || 0), 0);
        const replyRate = totalEnrolled > 0 ? Math.round((totalReplies / totalEnrolled) * 100) : 0;

        const statusPill = (s: string) => {
          const map: Record<string, string> = {
            hot: "text-white bg-[rgba(255,255,255,0.1)]",
            qualified: "text-[rgba(255,255,255,0.8)] bg-[rgba(255,255,255,0.07)]",
            new: "text-[rgba(255,255,255,0.6)] bg-[rgba(255,255,255,0.05)]",
            cold: "text-[rgba(255,255,255,0.4)] bg-[rgba(255,255,255,0.04)]",
            published: "text-white bg-[rgba(255,255,255,0.09)]",
            scheduled: "text-[rgba(255,255,255,0.65)] bg-[rgba(255,255,255,0.06)]",
            draft: "text-[rgba(255,255,255,0.4)] bg-[rgba(255,255,255,0.04)]",
            active: "text-white bg-[rgba(255,255,255,0.09)]",
            paused: "text-[rgba(255,255,255,0.45)] bg-[rgba(255,255,255,0.05)]",
            completed: "text-[rgba(255,255,255,0.35)] bg-[rgba(255,255,255,0.04)]",
          };
          return <span className={`text-[9px] px-1.5 py-0.5 rounded font-heading uppercase tracking-wide shrink-0 ${map[s] || "text-[rgba(255,255,255,0.4)] bg-[rgba(255,255,255,0.04)]"}`}>{s}</span>;
        };

        const platformIcon = (platforms: string[]) => {
          const p = platforms?.[0];
          if (p === "linkedin") return <Linkedin className="w-3 h-3 text-[rgba(255,255,255,0.45)]" />;
          if (p === "twitter" || p === "x") return <Twitter className="w-3 h-3 text-[rgba(255,255,255,0.45)]" />;
          if (p === "instagram") return <Instagram className="w-3 h-3 text-[rgba(255,255,255,0.45)]" />;
          return <FileText className="w-3 h-3 text-[rgba(255,255,255,0.35)]" />;
        };

        // Metric grid cell
        const MetricCell = ({ label, value, sub }: { label: string; value: string | number; sub?: string }) => (
          <div className="p-2.5">
            <p className="text-[9px] text-[rgba(255,255,255,0.45)] font-heading mb-0.5">{label}</p>
            <p className="text-sm font-heading font-bold text-white tabular-nums">{value}</p>
            {sub && <p className="text-[9px] text-[rgba(255,255,255,0.3)]">{sub}</p>}
          </div>
        );

        return (
          <>
            <div className="flex-1 overflow-y-auto scrollbar-hide">
              <div className="p-3 space-y-2.5">
                {activityLoading && (
                  <div className="space-y-2">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="h-24 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)] animate-pulse" />
                    ))}
                  </div>
                )}

                {!activityLoading && (
                  <>
                    {/* ── Leads ── */}
                    <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl overflow-hidden">
                      <button
                        onClick={() => setActivityLeadsOpen(v => !v)}
                        className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-[rgba(255,255,255,0.02)] transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                          <span className="text-[11px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.85)] font-semibold">Leads</span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">{activityLeads.length}</span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <button
                            onClick={e => { e.stopPropagation(); setLeadsSearchOpen(v => !v); setLeadsSearch(""); setLeadsPage(0); }}
                            className="p-1 rounded text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
                            title="Search leads"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              const headers = ["name","email","company","title","industry","location","score","status","linkedin_url","created_at"];
                              const esc = (v: unknown) => { const s = v == null ? "" : String(v); return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g,'""')}"` : s; };
                              const csv = [headers.join(","), ...activityLeads.map(l => headers.map(h => esc((l as Record<string,unknown>)[h])).join(","))].join("\n");
                              const blob = new Blob([csv], { type: "text/csv" });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement("a");
                              a.href = url; a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
                              URL.revokeObjectURL(url);
                            }}
                            className="p-1 rounded text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
                            title="Export leads"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          <label
                            onClick={e => e.stopPropagation()}
                            className="p-1 rounded text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all cursor-pointer"
                            title="Import leads (JSON)"
                          >
                            <Upload className="w-3 h-3" />
                            <input
                              type="file"
                              accept=".json,application/json"
                              className="hidden"
                              onChange={async e => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const text = await file.text();
                                  const parsed = JSON.parse(text);
                                  const rows = Array.isArray(parsed) ? parsed : parsed.leads || [];
                                  if (rows.length === 0) return;
                                  await fetch("/api/leads/import", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ leads: rows }),
                                  }).catch(() => null);
                                  fetchActivityData();
                                } catch { /* ignore */ }
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {activityLeadsOpen ? <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)]" /> : <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />}
                        </div>
                      </button>
                      {activityLeadsOpen && (
                        <div className="border-t border-[rgba(255,255,255,0.05)]">
                          {/* Search bar */}
                          {leadsSearchOpen && (
                            <div className="px-3 pt-2.5 pb-1">
                              <input
                                autoFocus
                                type="text"
                                value={leadsSearch}
                                onChange={e => { setLeadsSearch(e.target.value); setLeadsPage(0); }}
                                placeholder="Search leads..."
                                className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-1.5 text-[11px] font-body text-white placeholder-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.18)] transition-colors"
                              />
                            </div>
                          )}
                          {/* Metric grid */}
                          <div className="grid grid-cols-2 divide-x divide-y divide-[rgba(255,255,255,0.05)] mx-3 mt-3 mb-2 rounded-lg overflow-hidden border border-[rgba(255,255,255,0.05)]">
                            <MetricCell label="Total" value={activityLeads.length} />
                            <MetricCell label="Hot" value={hotLeads.length} />
                            <MetricCell label="New 7d" value={newLeads7d.length} />
                            <MetricCell label="Avg Score" value={avgScore} />
                          </div>
                          {/* Sparkline */}
                          {activityLeads.length > 0 && (
                            <div className="px-3 pb-1 h-[48px]">
                              <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={leadsSparkData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                                  <defs>
                                    <linearGradient id="lgLeads" x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="5%" stopColor="rgba(255,255,255,0.12)" stopOpacity={1} />
                                      <stop offset="95%" stopColor="rgba(255,255,255,0)" stopOpacity={0} />
                                    </linearGradient>
                                  </defs>
                                  <Tooltip content={({ active, payload }) => active && payload?.length ? (
                                    <div className="bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded px-2 py-1">
                                      <p className="text-[10px] text-white font-heading">{payload[0].payload.day}: {payload[0].value}</p>
                                    </div>
                                  ) : null} />
                                  <Area type="monotone" dataKey="count" stroke="rgba(255,255,255,0.25)" strokeWidth={1.5} fill="url(#lgLeads)" dot={false} />
                                </AreaChart>
                              </ResponsiveContainer>
                            </div>
                          )}
                          {/* Leads table */}
                          <div className="divide-y divide-[rgba(255,255,255,0.04)] pb-1">
                            {pagedLeads.map(lead => (
                              <button
                                key={lead.id}
                                onClick={() => setSelectedLead(lead)}
                                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-[rgba(255,255,255,0.03)] transition-colors text-left"
                              >
                                <div className="w-6 h-6 rounded-full bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center shrink-0">
                                  <span className="text-[9px] text-[rgba(255,255,255,0.6)] font-heading font-semibold">
                                    {(lead.name || lead.company || "?").charAt(0).toUpperCase()}
                                  </span>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-[11px] text-white font-medium truncate">{lead.name || "Unknown"}</p>
                                  <p className="text-[9px] text-[rgba(255,255,255,0.5)] truncate">{lead.company || lead.email || "—"}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-[11px] font-heading font-bold text-white tabular-nums">{lead.score}</p>
                                  <p className="text-[9px] text-[rgba(255,255,255,0.4)]">score</p>
                                </div>
                              </button>
                            ))}
                            {filteredLeads.length === 0 && (
                              <p className="px-3 py-3 text-[11px] text-[rgba(255,255,255,0.3)] text-center">{leadsSearch ? "No results" : "No leads yet"}</p>
                            )}
                          </div>
                          {/* Pagination */}
                          {totalLeadsPages > 1 && (
                            <div className="flex items-center justify-between px-3 py-2 border-t border-[rgba(255,255,255,0.04)]">
                              <button
                                onClick={() => setLeadsPage(p => Math.max(0, p - 1))}
                                disabled={leadsPage === 0}
                                className="p-1 rounded text-[rgba(255,255,255,0.35)] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                              >
                                <ChevronDown className="w-3.5 h-3.5 rotate-90" />
                              </button>
                              <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading">
                                Page {leadsPage + 1} of {totalLeadsPages}
                              </span>
                              <button
                                onClick={() => setLeadsPage(p => Math.min(totalLeadsPages - 1, p + 1))}
                                disabled={leadsPage >= totalLeadsPages - 1}
                                className="p-1 rounded text-[rgba(255,255,255,0.35)] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                              >
                                <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ── Content ── */}
                    <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl overflow-hidden">
                      <button
                        onClick={() => setActivityContentOpen(v => !v)}
                        className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-[rgba(255,255,255,0.02)] transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <PenLine className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                          <span className="text-[11px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.85)] font-semibold">Content</span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">{activityPosts.length}</span>
                        </div>
                        {activityContentOpen ? <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)]" /> : <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />}
                      </button>
                      {activityContentOpen && (() => {
                        const filteredPosts = postsSearch
                          ? activityPosts.filter(p =>
                              (p.plain_text || "").toLowerCase().includes(postsSearch.toLowerCase()) ||
                              (p.title || "").toLowerCase().includes(postsSearch.toLowerCase()) ||
                              (p.tags || []).some((t: string) => t.toLowerCase().includes(postsSearch.toLowerCase()))
                            )
                          : activityPosts;
                        const totalPostsPages = Math.max(1, Math.ceil(filteredPosts.length / POSTS_PER_PAGE));
                        const pagedPosts = filteredPosts.slice(postsPage * POSTS_PER_PAGE, (postsPage + 1) * POSTS_PER_PAGE);
                        const radarData = activityAnalytics ? [
                          { m: "Reach", v: Math.min(100, Math.round((activityAnalytics.impressions / 5000) * 100)) },
                          { m: "Engage", v: Math.min(100, Math.round(activityAnalytics.engagement * 100)) },
                          { m: "Clicks", v: Math.min(100, Math.round((activityAnalytics.clicks / 500) * 100)) },
                          { m: "Posts", v: Math.min(100, Math.round((activityAnalytics.published / 20) * 100)) },
                        ] : [];
                        return (
                        <div className="border-t border-[rgba(255,255,255,0.05)]">
                          {/* Post status grid */}
                          <div className="grid grid-cols-2 divide-x divide-y divide-[rgba(255,255,255,0.05)] mx-3 mt-3 rounded-lg overflow-hidden border border-[rgba(255,255,255,0.05)]">
                            <MetricCell label="Total" value={activityPosts.length} />
                            <MetricCell label="Published" value={publishedPosts.length} />
                            <MetricCell label="Scheduled" value={scheduledPosts.length} />
                            <MetricCell label="Drafts" value={draftPosts.length} />
                          </div>
                          {/* Analytics Radar chart */}
                          {activityAnalytics && radarData.length > 0 && (
                            <div className="mx-3 mt-3 rounded-lg border border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.01)] p-2">
                              <p className="text-[9px] text-[rgba(255,255,255,0.4)] font-heading uppercase tracking-wide mb-1.5 text-center">Performance (30d)</p>
                              <div className="h-[100px]">
                                <ResponsiveContainer width="100%" height="100%">
                                  <RadarChart data={radarData} margin={{ top: 4, right: 16, bottom: 4, left: 16 }}>
                                    <PolarGrid stroke="rgba(255,255,255,0.08)" />
                                    <PolarAngleAxis dataKey="m" tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 8 }} />
                                    <RechartsRadar dataKey="v" stroke="rgba(255,255,255,0.4)" fill="rgba(255,255,255,0.07)" strokeWidth={1.5} dot={false} />
                                  </RadarChart>
                                </ResponsiveContainer>
                              </div>
                              <div className="grid grid-cols-2 gap-1 mt-1">
                                <p className="text-[9px] text-[rgba(255,255,255,0.5)] text-center tabular-nums">{activityAnalytics.impressions.toLocaleString()} impr.</p>
                                <p className="text-[9px] text-[rgba(255,255,255,0.5)] text-center tabular-nums">{(activityAnalytics.engagement * 100).toFixed(1)}% eng.</p>
                              </div>
                            </div>
                          )}
                          {/* Actions */}
                          <div className="px-3 pt-2.5 pb-1.5 flex flex-col gap-1.5">
                            {/* Content Calendar — prominent */}
                            <button
                              onClick={() => setCalendarOpen(true)}
                              className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.07)] hover:border-[rgba(255,255,255,0.18)] transition-all group"
                            >
                              <div className="w-8 h-8 rounded-lg bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center shrink-0">
                                <CalendarDays className="w-4 h-4 text-white/70" />
                              </div>
                              <div className="flex-1 text-left min-w-0">
                                <p className="text-[12px] text-white font-medium font-heading">Content Calendar</p>
                                <p className="text-[9px] text-[rgba(255,255,255,0.45)]">{activityPosts.length} post{activityPosts.length !== 1 ? "s" : ""} total</p>
                              </div>
                              <ChevronRight className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] group-hover:text-white transition-colors shrink-0" />
                            </button>
                            {/* Compose Post — compact */}
                            <button
                              onClick={() => setComposeOpen(true)}
                              className="flex items-center justify-between px-3 py-2 rounded-lg border border-[rgba(255,255,255,0.07)] hover:bg-[rgba(255,255,255,0.04)] transition-colors group"
                            >
                              <div className="flex items-center gap-2">
                                <PenLine className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)] group-hover:text-white transition-colors" />
                                <span className="text-[11px] text-[rgba(255,255,255,0.65)] font-body group-hover:text-white transition-colors">Compose Post</span>
                              </div>
                              <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.2)]" />
                            </button>
                          </div>
                          {/* Posts search bar */}
                          <div className="flex items-center justify-between px-3 pb-1">
                            <span className="text-[9px] text-[rgba(255,255,255,0.4)] font-heading uppercase tracking-wide">Recent Posts</span>
                            <button
                              onClick={() => { setPostsSearchOpen(v => !v); setPostsSearch(""); setPostsPage(0); }}
                              className="p-1 rounded text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
                              title="Search posts"
                            >
                              <Search className="w-3 h-3" />
                            </button>
                          </div>
                          {postsSearchOpen && (
                            <div className="px-3 pb-1.5">
                              <input
                                autoFocus
                                type="text"
                                value={postsSearch}
                                onChange={e => { setPostsSearch(e.target.value); setPostsPage(0); }}
                                placeholder="Search posts..."
                                className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-1.5 text-[11px] font-body text-white placeholder-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.18)] transition-colors"
                              />
                            </div>
                          )}
                          {/* Posts list */}
                          <div className="divide-y divide-[rgba(255,255,255,0.04)] pb-1">
                            {pagedPosts.map(post => (
                              <button
                                key={post.id}
                                onClick={() => setSelectedPost(post)}
                                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-[rgba(255,255,255,0.03)] transition-colors text-left"
                              >
                                <div className="shrink-0">{platformIcon(post.platforms)}</div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-[11px] text-white truncate">
                                    {post.title || (post.plain_text || "").slice(0, 60) || "Untitled"}
                                  </p>
                                  <p className="text-[9px] text-[rgba(255,255,255,0.5)] truncate">
                                    {post.platforms.join(", ") || "No platform"} · {post.scheduled_at ? new Date(post.scheduled_at).toLocaleDateString() : "—"}
                                  </p>
                                </div>
                                {statusPill(post.status)}
                              </button>
                            ))}
                            {filteredPosts.length === 0 && (
                              <p className="px-3 py-3 text-[11px] text-[rgba(255,255,255,0.3)] text-center">{postsSearch ? "No results" : "No posts yet"}</p>
                            )}
                          </div>
                          {/* Pagination — always visible when posts exist */}
                          {filteredPosts.length > 0 && (
                            <div className="flex items-center justify-between px-3 py-2 border-t border-[rgba(255,255,255,0.04)]">
                              <button onClick={() => setPostsPage(p => Math.max(0, p - 1))} disabled={postsPage === 0} className="p-1 rounded text-[rgba(255,255,255,0.3)] hover:text-white disabled:opacity-20 disabled:cursor-not-allowed transition-colors">
                                <ChevronDown className="w-3.5 h-3.5 rotate-90" />
                              </button>
                              <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading tabular-nums">
                                Page {postsPage + 1} of {totalPostsPages}
                              </span>
                              <button onClick={() => setPostsPage(p => Math.min(totalPostsPages - 1, p + 1))} disabled={postsPage >= totalPostsPages - 1} className="p-1 rounded text-[rgba(255,255,255,0.3)] hover:text-white disabled:opacity-20 disabled:cursor-not-allowed transition-colors">
                                <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
                              </button>
                            </div>
                          )}
                        </div>
                        );
                      })()}
                    </div>

                    {/* ── Outreach ── */}
                    <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl overflow-hidden">
                      <button
                        onClick={() => setActivityOutreachOpen(v => !v)}
                        className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-[rgba(255,255,255,0.02)] transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <Send className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                          <span className="text-[11px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.85)] font-semibold">Outreach</span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">{activitySequences.length}</span>
                        </div>
                        {activityOutreachOpen ? <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)]" /> : <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />}
                      </button>
                      {activityOutreachOpen && (
                        <div className="border-t border-[rgba(255,255,255,0.05)]">
                          <div className="grid grid-cols-2 divide-x divide-y divide-[rgba(255,255,255,0.05)] mx-3 mt-3 mb-2 rounded-lg overflow-hidden border border-[rgba(255,255,255,0.05)]">
                            <MetricCell label="Sequences" value={activitySequences.length} />
                            <MetricCell label="Active" value={activeSeq.length} />
                            <MetricCell label="Enrolled" value={totalEnrolled} />
                            <MetricCell label="Replies" value={totalReplies} />
                          </div>
                          {totalEnrolled > 0 && (
                            <div className="px-3 pb-2">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[9px] text-[rgba(255,255,255,0.4)] font-heading">Reply rate</span>
                                <span className="text-[9px] font-heading font-bold text-white tabular-nums">{replyRate}%</span>
                              </div>
                              <div className="h-1 bg-[rgba(255,255,255,0.06)] rounded-full overflow-hidden">
                                <div className="h-full bg-[rgba(255,255,255,0.3)] rounded-full transition-all" style={{ width: `${Math.min(replyRate, 100)}%` }} />
                              </div>
                            </div>
                          )}
                          {/* Manage buttons */}
                          <div className="px-3 pb-2 flex flex-col gap-1.5">
                            <button
                              onClick={openDomains}
                              className="flex items-center justify-between w-full px-3 py-2 rounded-lg border border-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.04)] transition-colors group"
                            >
                              <div className="flex items-center gap-2">
                                <Globe className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)] group-hover:text-white transition-colors" />
                                <span className="text-[11px] text-[rgba(255,255,255,0.7)] font-body group-hover:text-white transition-colors">Manage Domains</span>
                              </div>
                              <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.25)]" />
                            </button>
                            <button
                              onClick={openSegments}
                              className="flex items-center justify-between w-full px-3 py-2 rounded-lg border border-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.04)] transition-colors group"
                            >
                              <div className="flex items-center gap-2">
                                <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)] group-hover:text-white transition-colors" />
                                <span className="text-[11px] text-[rgba(255,255,255,0.7)] font-body group-hover:text-white transition-colors">Manage Segments</span>
                              </div>
                              <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.25)]" />
                            </button>
                          </div>
                          {(() => {
                            const totalSeqPages = Math.max(1, Math.ceil(activitySequences.length / SEQUENCES_PER_PAGE));
                            const pagedSequences = activitySequences.slice(sequencesPage * SEQUENCES_PER_PAGE, (sequencesPage + 1) * SEQUENCES_PER_PAGE);
                            return (
                              <>
                                <div className="divide-y divide-[rgba(255,255,255,0.04)] pb-1">
                                  {pagedSequences.map(seq => (
                                    <div
                                      key={seq.id}
                                      className="flex items-center gap-2 px-3 py-2 hover:bg-[rgba(255,255,255,0.02)] transition-colors cursor-pointer"
                                      onClick={() => openSequencePreview(seq as unknown as SequencePreviewData)}
                                    >
                                      <Mail className="w-3 h-3 text-[rgba(255,255,255,0.3)] shrink-0" />
                                      <div className="flex-1 min-w-0">
                                        <p className="text-[11px] text-white truncate">{seq.name}</p>
                                        <p className="text-[9px] text-[rgba(255,255,255,0.5)]">{Array.isArray(seq.steps) ? seq.steps.length : 0} steps · {seq.enrolled_count || 0} enrolled</p>
                                      </div>
                                      {statusPill(seq.status)}
                                    </div>
                                  ))}
                                  {activitySequences.length === 0 && (
                                    <p className="px-3 py-3 text-[11px] text-[rgba(255,255,255,0.3)] text-center">No sequences yet</p>
                                  )}
                                </div>
                                {activitySequences.length > SEQUENCES_PER_PAGE && (
                                  <div className="flex items-center justify-between px-3 py-2 border-t border-[rgba(255,255,255,0.04)]">
                                    <button
                                      onClick={() => setSequencesPage(p => Math.max(0, p - 1))}
                                      disabled={sequencesPage === 0}
                                      className="p-1 rounded text-[rgba(255,255,255,0.35)] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <ChevronDown className="w-3.5 h-3.5 rotate-90" />
                                    </button>
                                    <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading">
                                      Page {sequencesPage + 1} of {totalSeqPages}
                                    </span>
                                    <button
                                      onClick={() => setSequencesPage(p => Math.min(totalSeqPages - 1, p + 1))}
                                      disabled={sequencesPage >= totalSeqPages - 1}
                                      className="p-1 rounded text-[rgba(255,255,255,0.35)] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
                                    </button>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>

                    {/* ── Social Channels ── */}
                    {(() => {
                      const ALL_CHANNELS = [
                        { id: "linkedin", label: "LinkedIn" },
                        { id: "x", label: "X / Twitter" },
                        { id: "instagram", label: "Instagram" },
                        { id: "tiktok", label: "TikTok" },
                        { id: "facebook", label: "Facebook" },
                        { id: "youtube", label: "YouTube" },
                      ];
                      // Channels routed through Composio's verified OAuth app (no per-app review burden)
                      const COMPOSIO_CHANNELS = new Set(["instagram", "facebook", "youtube"]);
                      const connectedCount = activityAccounts.length;
                      return (
                        <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl overflow-hidden">
                          <button
                            onClick={() => setActivityChannelsOpen(v => !v)}
                            className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-[rgba(255,255,255,0.02)] transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <Link2 className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                              <span className="text-[11px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.85)] font-semibold">Channels</span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.35)] tabular-nums">{connectedCount}/5</span>
                            </div>
                            {activityChannelsOpen ? <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)]" /> : <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />}
                          </button>
                          {activityChannelsOpen && (
                            <div className="border-t border-[rgba(255,255,255,0.05)] divide-y divide-[rgba(255,255,255,0.04)]">
                              {ALL_CHANNELS.map(ch => {
                                const acc = activityAccounts.find(a => a.provider === ch.id || (ch.id === "x" && (a.provider === "twitter" || a.provider === "x")));
                                const connectUrl = COMPOSIO_CHANNELS.has(ch.id)
                                  ? `/api/integrations/composio/connect?provider=${ch.id}&returnTo=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "/dashboard/chat")}`
                                  : `/api/auth/social/connect?provider=${ch.id}`;
                                return (
                                  <div key={ch.id} className="flex items-center gap-2.5 px-3 py-2">
                                    <PlatformIcon provider={ch.id} size="xs" className="shrink-0" />
                                    <div className="flex-1 min-w-0">
                                      <p className="text-[11px] text-white truncate">{acc ? (acc.display_name || acc.username || ch.label) : ch.label}</p>
                                      {acc?.username && <p className="text-[9px] text-[rgba(255,255,255,0.45)]">@{acc.username}</p>}
                                    </div>
                                    {acc ? (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-heading uppercase tracking-wide ${
                                          acc.status === "active" ? "text-green-400 bg-green-500/10" : "text-amber-400 bg-amber-500/10"
                                        }`}>{acc.status === "active" ? "Live" : acc.status}</span>
                                        <button
                                          onClick={() => handleDisconnectAccount(acc.id)}
                                          className="p-1 rounded text-[rgba(255,255,255,0.2)] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                          title="Disconnect"
                                        >
                                          <X className="w-2.5 h-2.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        onClick={async () => {
                                          if (!COMPOSIO_CHANNELS.has(ch.id)) {
                                            window.location.href = connectUrl;
                                            return;
                                          }
                                          // Composio path — requires a bearer token, so fetch then redirect
                                          const { createBrowserClient } = await import("@supabase/ssr");
                                          const sb = createBrowserClient(
                                            process.env.NEXT_PUBLIC_SUPABASE_URL!,
                                            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
                                          );
                                          const { data: { session } } = await sb.auth.getSession();
                                          if (!session?.access_token) { window.location.href = "/login"; return; }
                                          const res = await fetch(connectUrl, {
                                            headers: { Authorization: `Bearer ${session.access_token}` },
                                          });
                                          const data = await res.json().catch(() => ({}));
                                          if (data.url) window.location.href = data.url;
                                        }}
                                        className="text-[9px] px-2 py-1 rounded border border-[rgba(255,255,255,0.12)] text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.25)] transition-colors font-heading uppercase tracking-wide shrink-0"
                                      >
                                        Connect
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Refresh */}
                    <div className="flex justify-center pb-2">
                      <button onClick={fetchActivityData} className="flex items-center gap-1.5 text-[10px] text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors">
                        <RefreshCw className="w-3 h-3" />Refresh
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* ── Compose Post Modal (using PostComposer) ── */}
            <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
              <DialogContent className="!bg-[#141414] !border-[rgba(255,255,255,0.1)] !text-white overflow-hidden flex flex-col max-h-[90vh] max-w-2xl w-full p-0">
                <Suspense fallback={<div className="flex items-center justify-center p-12"><Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.4)]" /></div>}>
                  <PostComposer
                    accounts={activityAccounts}
                    onSave={handlePostSave}
                    onCancel={() => setComposeOpen(false)}
                  />
                </Suspense>
              </DialogContent>
            </Dialog>

            {/* ── Post Detail Panel (fixed overlay — renders itself, no Dialog wrapper needed) ── */}
            {selectedPost && (
              <Suspense fallback={null}>
                <PostDetailPanel
                  post={selectedPost}
                  onClose={() => setSelectedPost(null)}
                  onUpdate={handlePostUpdate}
                  onDelete={handlePostDelete}
                />
              </Suspense>
            )}

            {/* ── Content Calendar Modal ── */}
            <Dialog open={calendarOpen} onOpenChange={setCalendarOpen}>
              <DialogContent className="!bg-[#0d0d0d] !border-[rgba(255,255,255,0.08)] !text-white overflow-hidden flex flex-col !max-w-[96vw] !w-[96vw] !h-[92vh] !max-h-[92vh] p-0">
                <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[rgba(255,255,255,0.07)] shrink-0">
                  <p className="text-[13px] font-heading font-semibold text-white">Content Calendar</p>
                  <button onClick={() => setCalendarOpen(false)} className="p-1 rounded text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-hidden min-h-0">
                  <Suspense fallback={<div className="flex items-center justify-center p-12"><Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.4)]" /></div>}>
                    <ContentCalendarView
                      posts={activityPosts}
                      onViewPost={post => { setCalendarOpen(false); setSelectedPost(post); }}
                      onNewPost={() => { setCalendarOpen(false); setComposeOpen(true); }}
                    />
                  </Suspense>
                </div>
              </DialogContent>
            </Dialog>

            {/* ── Domain Manager Panel ── */}
            <Suspense fallback={null}>
              <DomainManager open={domainsOpen} onClose={() => setDomainsOpen(false)} />
            </Suspense>

            {/* ── Sequence Preview Panel ── */}
            <Suspense fallback={null}>
              <SequencePreviewPanel
                open={sequencePreviewOpen}
                sequence={previewSequence}
                onClose={() => setSequencePreviewOpen(false)}
              />
            </Suspense>

            {/* ── Segments Manager Panel ── */}
            <Suspense fallback={null}>
              <SegmentsManagerPanel open={segmentsOpen} onClose={() => setSegmentsOpen(false)} />
            </Suspense>

            {/* ── Lead Detail Modal ── */}
            <Dialog open={!!selectedLead} onOpenChange={open => { if (!open) setSelectedLead(null); }}>
              <DialogContent className="!bg-[#141414] !border-[rgba(255,255,255,0.1)] !text-white overflow-hidden flex flex-col max-h-[90vh] max-w-lg w-full p-0">
                {selectedLead && (
                  <>
                    <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[rgba(255,255,255,0.07)] shrink-0">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[rgba(255,255,255,0.07)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center shrink-0">
                          <span className="text-[13px] font-heading font-semibold text-white">
                            {(selectedLead.name || selectedLead.company || "?").charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div>
                          <p className="text-[13px] font-heading font-semibold text-white">{selectedLead.name || "Unknown"}</p>
                          {selectedLead.title && <p className="text-[11px] text-[rgba(255,255,255,0.5)]">{selectedLead.title}</p>}
                        </div>
                      </div>
                      <button onClick={() => setSelectedLead(null)} className="p-1 rounded text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto scrollbar-hide p-5 space-y-4">
                      {/* Score + status */}
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col items-center px-4 py-2 rounded-lg bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)]">
                          <span className="text-xl font-heading font-bold text-white tabular-nums">{selectedLead.score || 0}</span>
                          <span className="text-[9px] text-[rgba(255,255,255,0.4)] font-heading uppercase tracking-wide">Score</span>
                        </div>
                        {selectedLead.status && (
                          <span className="text-[10px] px-2 py-1 rounded-md bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.7)] font-heading uppercase tracking-wide">
                            {selectedLead.status}
                          </span>
                        )}
                      </div>
                      {/* Details grid */}
                      <div className="space-y-2">
                        {[
                          { label: "Company", value: selectedLead.company },
                          { label: "Email", value: selectedLead.email },
                          { label: "Industry", value: selectedLead.industry },
                          { label: "Location", value: selectedLead.location },
                          { label: "LinkedIn", value: selectedLead.linkedin_url },
                        ].filter(r => r.value).map(row => (
                          <div key={row.label} className="flex items-start gap-3">
                            <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase tracking-wide w-16 shrink-0 pt-0.5">{row.label}</span>
                            {row.label === "LinkedIn" || row.label === "Email" ? (
                              <a
                                href={row.label === "Email" ? `mailto:${row.value}` : row.value!}
                                target={row.label === "LinkedIn" ? "_blank" : undefined}
                                rel="noreferrer"
                                className="text-[12px] text-[#DA4E24] hover:text-[#E8633D] transition-colors truncate"
                              >
                                {row.value}
                              </a>
                            ) : (
                              <span className="text-[12px] text-[rgba(255,255,255,0.8)] truncate">{row.value}</span>
                            )}
                          </div>
                        ))}
                        <div className="flex items-start gap-3">
                          <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase tracking-wide w-16 shrink-0 pt-0.5">Added</span>
                          <span className="text-[12px] text-[rgba(255,255,255,0.8)]">{new Date(selectedLead.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                      {/* Research summary */}
                      {selectedLead.research_summary && (
                        <div className="rounded-lg bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.07)] p-3">
                          <p className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase tracking-wide mb-1.5">Research</p>
                          <p className="text-[11px] text-[rgba(255,255,255,0.7)] leading-relaxed">{selectedLead.research_summary}</p>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </DialogContent>
            </Dialog>


          </>
        );
      })()}

      {/* ─── BUILDER VIEW ─── */}
      {panelTab === "builder" && (() => {
        const selectedArtifact = sandboxArtifacts.find(a => a.id === selectedArtifactId) ?? sandboxArtifacts[0] ?? null;

        // Empty state
        if (sandboxArtifacts.length === 0) {
          return (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
              <div className="w-12 h-12 rounded-2xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center">
                <Code2 className="w-5 h-5 text-[rgba(255,255,255,0.5)]" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-[rgba(255,255,255,0.7)]">No build yet</p>
                <p className="text-xs text-[rgba(255,255,255,0.4)] mt-1">Ask Ultron to build a component, dashboard, or tool and it will appear here.</p>
              </div>
            </div>
          );
        }

        // Artifact type → icon
        const artifactIcon = (type: SandboxArtifact["type"]) => {
          if (type === "html") return <Code2 className="w-3 h-3 shrink-0" />;
          if (type === "image") return <FileText className="w-3 h-3 shrink-0" />;
          if (type === "pdf") return <FileText className="w-3 h-3 shrink-0" />;
          if (type === "markdown") return <FileText className="w-3 h-3 shrink-0" />;
          if (type === "url") return <Globe className="w-3 h-3 shrink-0" />;
          return <FileText className="w-3 h-3 shrink-0" />;
        };

        // Render selected artifact content
        const renderContent = (artifact: SandboxArtifact) => {
          // HTML — render in iframe via BuilderCanvas
          if (artifact.type === "html") {
            if (!artifact.content) {
              return (
                <div className="flex-1 flex flex-col items-center justify-center gap-3">
                  <div className="w-6 h-6 border-2 border-[rgba(255,255,255,0.15)] border-t-[#DA4E24] rounded-full animate-spin" />
                  <p className="text-xs text-[rgba(255,255,255,0.5)]">Building {artifact.name}...</p>
                </div>
              );
            }
            return (
              <Suspense fallback={<div className="flex-1 flex items-center justify-center"><div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.15)] border-t-white rounded-full animate-spin" /></div>}>
                <BuilderCanvas
                  code={artifact.content}
                  title={artifact.name}
                  onClose={() => setPanelTab("activity")}
                />
              </Suspense>
            );
          }

          // Image
          if (artifact.type === "image") {
            const src = artifact.url || artifact.content;
            return src ? (
              <div className="flex-1 flex items-center justify-center p-4 overflow-auto scrollbar-hide">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={artifact.name} className="max-w-full max-h-full object-contain rounded-lg" />
              </div>
            ) : <div className="flex-1 flex items-center justify-center"><p className="text-xs text-[rgba(255,255,255,0.3)]">No image URL</p></div>;
          }

          // PDF or URL with external link
          if (artifact.type === "pdf" || (artifact.type === "url" && artifact.url)) {
            return (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
                <div className="w-10 h-10 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center">
                  <FileText className="w-4 h-4 text-[rgba(255,255,255,0.5)]" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-[rgba(255,255,255,0.7)]">{artifact.name}</p>
                  <p className="text-[11px] text-[rgba(255,255,255,0.3)] mt-0.5 font-mono truncate max-w-[220px]">{artifact.url}</p>
                </div>
                <button
                  onClick={() => window.open(artifact.url, "_blank")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[rgba(255,255,255,0.06)] hover:bg-[rgba(255,255,255,0.1)] text-xs text-[rgba(255,255,255,0.7)] hover:text-white transition-colors border border-[rgba(255,255,255,0.08)]"
                >
                  <Globe className="w-3 h-3" /> Open in browser
                </button>
              </div>
            );
          }

          // Markdown, code, data, file — text viewer
          const text = artifact.content || "";
          return (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-[rgba(255,255,255,0.06)] shrink-0">
                <span className="text-[10px] text-[rgba(255,255,255,0.3)] font-mono">{artifact.type}{artifact.language ? ` · ${artifact.language}` : ""}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => navigator.clipboard.writeText(text)}
                    className="text-[10px] text-[rgba(255,255,255,0.3)] hover:text-white transition-colors px-1.5 py-0.5 rounded hover:bg-[rgba(255,255,255,0.06)]"
                  >
                    Copy
                  </button>
                  <button
                    onClick={() => {
                      const blob = new Blob([text], { type: "text/plain" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url; a.download = artifact.name; a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="text-[rgba(255,255,255,0.3)] hover:text-white transition-colors p-0.5 rounded hover:bg-[rgba(255,255,255,0.06)]"
                    title="Download"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto scrollbar-hide p-3">
                <pre className="text-[11px] text-[rgba(255,255,255,0.75)] font-mono whitespace-pre-wrap break-words leading-relaxed">{text}</pre>
              </div>
            </div>
          );
        };

        return (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Artifact list — horizontal scrolling pills */}
            <div className="shrink-0 px-2 py-1.5 border-b border-[rgba(255,255,255,0.06)] flex gap-1 overflow-x-auto scrollbar-none">
              {sandboxArtifacts.map(a => (
                <button
                  key={a.id}
                  onClick={() => setSelectedArtifactId(a.id)}
                  className={cn(
                    "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] whitespace-nowrap shrink-0 transition-all",
                    (selectedArtifact?.id === a.id)
                      ? "bg-[rgba(255,255,255,0.1)] text-white"
                      : "text-[rgba(255,255,255,0.45)] hover:text-white hover:bg-[rgba(255,255,255,0.06)]"
                  )}
                >
                  {artifactIcon(a.type)}
                  <span className="max-w-[120px] truncate">{a.name}</span>
                </button>
              ))}
            </div>
            {/* Selected artifact viewer */}
            {selectedArtifact ? renderContent(selectedArtifact) : null}
          </div>
        );
      })()}

      {/* ─── BUILDER VIEW (SANDBOX PREVIEW) ─── */}
      {panelTab === "preview" && sandboxPreviewUrl && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-[rgba(255,255,255,0.06)] shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            <span className="text-[11px] text-[rgba(255,255,255,0.5)] font-mono truncate flex-1">{sandboxPreviewUrl}</span>
            <button
              onClick={() => window.open(sandboxPreviewUrl, "_blank")}
              className="text-[10px] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors px-1.5 py-0.5 rounded border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.2)]"
            >
              Open
            </button>
            <button
              onClick={() => { setSandboxPreviewUrl(null); setPanelTab("activity"); }}
              className="text-[rgba(255,255,255,0.25)] hover:text-white transition-colors text-base leading-none"
            >
              &times;
            </button>
          </div>
          <iframe
            src={sandboxPreviewUrl}
            className="flex-1 w-full border-0 bg-white"
            title="Builder View"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        </div>
      )}

      {/* ─── SCHEDULED VIEW ─── */}
      {panelTab === "scheduled" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub-tab bar — underline style, same visual weight as main tab bar */}
          {!showCreateTask && !editingTask && !showCreateWorkflow && !showCreateAutomation && (
            <div className="flex shrink-0 border-b border-[rgba(255,255,255,0.06)]">
              {(["tasks", "workflows", "automations"] as const).map(sub => (
                <button
                  key={sub}
                  onClick={() => setScheduledSubTab(sub)}
                  className={cn(
                    "flex-1 py-2 text-[10px] font-heading uppercase tracking-wider transition-all relative",
                    scheduledSubTab === sub
                      ? "text-white"
                      : "text-[rgba(255,255,255,0.4)] hover:text-white"
                  )}
                >
                  {sub === "tasks" ? "Tasks" : sub === "workflows" ? "CRM" : "Content"}
                  {scheduledSubTab === sub && (
                    <span className="absolute bottom-0 left-1/4 right-1/4 h-px bg-[rgba(255,255,255,0.5)] rounded-full" />
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1 overflow-y-auto scrollbar-hide">
          {showCreateWorkflow ? (
            /* ── Workflow Builder (inline) ── */
            <div className="flex flex-col h-full">
              <div className="flex items-center gap-2 px-3 py-2 border-b border-[rgba(255,255,255,0.05)] shrink-0">
                <button
                  onClick={() => { setShowCreateWorkflow(false); setEditingWorkflow(null); }}
                  className="flex items-center gap-1 text-[11px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
                >
                  <ChevronRight className="w-3 h-3 rotate-180" />
                  Back to workflows
                </button>
              </div>
              <div className="flex-1 overflow-y-auto scrollbar-hide min-h-0">
                <Suspense fallback={<div className="flex items-center justify-center p-12"><Loader2 className="w-5 h-5 animate-spin text-[rgba(255,255,255,0.4)]" /></div>}>
                  <WorkflowBuilder
                    workflow={editingWorkflow || undefined}
                    onSave={handleSaveWorkflow}
                    onCancel={() => { setShowCreateWorkflow(false); setEditingWorkflow(null); }}
                  />
                </Suspense>
              </div>
            </div>
          ) : showCreateAutomation ? (
            /* ── New Automation (inline) ── */
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => { setShowCreateAutomation(false); setNewAutomation({ name: "", trigger_type: "post_published", action_type: "send_report" }); }}
                  className="flex items-center gap-1 text-[11px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
                >
                  <ChevronRight className="w-3 h-3 rotate-180" />
                  All automations
                </button>
              </div>
              <h3 className="text-[13px] font-heading font-semibold text-white">New automation</h3>
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Name</label>
                <input type="text" value={newAutomation.name} onChange={e => setNewAutomation(p => ({ ...p, name: e.target.value }))} placeholder="e.g., Auto-schedule on publish" className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.15)]" />
              </div>
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">When</label>
                <select value={newAutomation.trigger_type} onChange={e => setNewAutomation(p => ({ ...p, trigger_type: e.target.value }))} className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] appearance-none">
                  <option value="post_created">Post created</option>
                  <option value="post_published">Post published</option>
                  <option value="post_scheduled">Post scheduled</option>
                  <option value="engagement_threshold">Engagement threshold reached</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold block mb-1.5">Then</label>
                <select value={newAutomation.action_type} onChange={e => setNewAutomation(p => ({ ...p, action_type: e.target.value }))} className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] appearance-none">
                  <option value="send_report">Send performance report</option>
                  <option value="auto_reschedule">Auto-reschedule post</option>
                  <option value="notify_slack">Send Slack notification</option>
                  <option value="archive_post">Archive post</option>
                </select>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button onClick={() => { setShowCreateAutomation(false); setNewAutomation({ name: "", trigger_type: "post_published", action_type: "send_report" }); }} className="px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.6)] hover:text-white rounded-lg border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] transition-all">Cancel</button>
                <button
                  disabled={automationSaving || !newAutomation.name.trim()}
                  onClick={async () => {
                    setAutomationSaving(true);
                    try {
                      await fetch("/api/content/automations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newAutomation) });
                      setShowCreateAutomation(false);
                      setNewAutomation({ name: "", trigger_type: "post_published", action_type: "send_report" });
                      fetchScheduledExtra();
                    } catch { /* ignore */ }
                    setAutomationSaving(false);
                  }}
                  className="px-4 py-1.5 text-[11px] font-medium text-white bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] rounded-lg border border-[rgba(255,255,255,0.1)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {automationSaving ? "Saving..." : "Create"}
                </button>
              </div>
            </div>
          ) : showCreateTask || editingTask ? (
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
          ) : scheduledSubTab === "workflows" ? (
            /* ── CRM Workflows ── */
            <div className="p-3 space-y-2">
              <button
                onClick={() => { setEditingWorkflow(null); setShowCreateWorkflow(true); }}
                className="w-full flex items-center gap-1.5 px-3 py-2 text-[11px] text-[rgba(255,255,255,0.5)] border border-dashed border-[rgba(255,255,255,0.08)] rounded-lg hover:bg-[rgba(255,255,255,0.03)] hover:text-white hover:border-[rgba(255,255,255,0.15)] transition-all"
              >
                <Plus className="w-3 h-3" />New workflow
              </button>
              {crmWorkflows.length === 0 ? (
                <div className="text-center py-12">
                  <GitBranch className="w-8 h-8 mx-auto mb-3 text-[rgba(255,255,255,0.2)]" />
                  <p className="text-sm text-[rgba(255,255,255,0.7)] font-heading font-medium">No CRM workflows</p>
                  <p className="text-xs text-[rgba(255,255,255,0.45)] mt-1.5 mb-4">Automate your lead and deal pipeline.</p>
                  <button onClick={() => { setEditingWorkflow(null); setShowCreateWorkflow(true); }} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.6)] border border-[rgba(255,255,255,0.1)] rounded-lg hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-all">
                    <Plus className="w-3 h-3" />Create workflow
                  </button>
                </div>
              ) : (
                crmWorkflows.map(wf => (
                  <div key={wf.id} className="rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] px-3 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] text-white font-medium truncate">{wf.name}</p>
                        <p className="text-[10px] text-[rgba(255,255,255,0.45)] mt-0.5 capitalize">{(wf.trigger?.type || "manual").replace(/_/g, " ")}</p>
                      </div>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-heading uppercase tracking-wide shrink-0 ${wf.status === "active" ? "text-white bg-[rgba(255,255,255,0.09)]" : "text-[rgba(255,255,255,0.4)] bg-[rgba(255,255,255,0.04)]"}`}>
                        {wf.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : scheduledSubTab === "automations" ? (
            /* ── Content Automations ── */
            <div className="p-3 space-y-2">
              <button
                onClick={() => setShowCreateAutomation(true)}
                className="w-full flex items-center gap-1.5 px-3 py-2 text-[11px] text-[rgba(255,255,255,0.5)] border border-dashed border-[rgba(255,255,255,0.08)] rounded-lg hover:bg-[rgba(255,255,255,0.03)] hover:text-white hover:border-[rgba(255,255,255,0.15)] transition-all"
              >
                <Plus className="w-3 h-3" />New automation
              </button>
              {contentAutomations.length === 0 ? (
                <div className="text-center py-12">
                  <Zap className="w-8 h-8 mx-auto mb-3 text-[rgba(255,255,255,0.2)]" />
                  <p className="text-sm text-[rgba(255,255,255,0.7)] font-heading font-medium">No content automations</p>
                  <p className="text-xs text-[rgba(255,255,255,0.45)] mt-1.5 mb-4">Auto-trigger actions based on your posts.</p>
                  <button onClick={() => setShowCreateAutomation(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.6)] border border-[rgba(255,255,255,0.1)] rounded-lg hover:bg-[rgba(255,255,255,0.04)] hover:text-white transition-all">
                    <Plus className="w-3 h-3" />Create automation
                  </button>
                </div>
              ) : (
                contentAutomations.map(rule => (
                  <div key={rule.id} className="rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] px-3 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] text-white font-medium truncate">{rule.name}</p>
                        <p className="text-[10px] text-[rgba(255,255,255,0.45)] mt-0.5 capitalize">{(rule.trigger_type || "").replace(/_/g, " ")} → {(rule.action_type || "").replace(/_/g, " ")}</p>
                      </div>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-heading uppercase tracking-wide shrink-0 ${rule.is_active ? "text-white bg-[rgba(255,255,255,0.09)]" : "text-[rgba(255,255,255,0.4)] bg-[rgba(255,255,255,0.04)]"}`}>
                        {rule.is_active ? "Active" : "Off"}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            /* ── Task list ── */
            <div className="p-3 space-y-2">
              {scheduledLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.15)] border-t-white rounded-full animate-spin" />
                </div>
              ) : scheduledTasks.length === 0 ? (
                <div className="text-center py-16">
                  <Clock className="w-10 h-10 mx-auto mb-4 text-[rgba(255,255,255,0.25)]" />
                  <p className="text-sm text-[rgba(255,255,255,0.7)] font-heading font-medium">
                    No scheduled tasks yet
                  </p>
                  <p className="text-xs text-[rgba(255,255,255,0.5)] mt-1.5 mb-5">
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
        </div>
      )}

      {/* ─── CANVAS VIEW — rendered canvas blocks ─── */}
      {panelTab === "canvas" && (
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          {deliverables.length === 0 ? (
            <div className="text-center py-16 px-6">
              <FileText className="w-10 h-10 mx-auto mb-4 text-[rgba(255,255,255,0.25)]" />
              <p className="text-sm text-[rgba(255,255,255,0.7)] font-heading font-medium">
                No canvases yet
              </p>
              <p className="text-xs text-[rgba(255,255,255,0.5)] mt-1.5">
                Visual canvases generated by Ultron will render here.
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-6">
              {/* Toolbar: count + fullscreen + export */}
              <div className="flex items-center justify-between pb-1">
                <span className="text-xs text-[rgba(255,255,255,0.5)] font-medium">
                  {deliverables.length} canvas{deliverables.length !== 1 ? "es" : ""}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setCanvasFullscreen(true)}
                    className="flex items-center gap-1.5 text-xs text-[rgba(255,255,255,0.7)] hover:text-white transition-colors font-medium"
                    title="Fullscreen"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Fullscreen
                  </button>
                  {deliverables.length > 1 && (
                    <button
                      onClick={downloadAll}
                      className="flex items-center gap-1.5 text-xs text-[rgba(255,255,255,0.7)] hover:text-white transition-colors font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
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
          <div className="flex-1 overflow-y-auto scrollbar-hide p-8">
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
        const active = deals.filter((d) => !["won", "lost"].includes(d.stage));
        const won = deals.filter((d) => d.stage === "won");
        const lost = deals.filter((d) => d.stage === "lost");
        const totalPipeline = active.reduce((s, d) => s + (Number(d.value) || 0), 0);
        const weightedPipeline = active.reduce((s, d) => s + (Number(d.value) || 0) * (d.probability / 100), 0);
        const wonValue = won.reduce((s, d) => s + (Number(d.value) || 0), 0);
        const closedTotal = won.length + lost.length;
        const winRate = closedTotal > 0 ? Math.round((won.length / closedTotal) * 100) : 0;
        const dealsWithValue = deals.filter((d) => (Number(d.value) || 0) > 0);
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
          <div className="flex-1 overflow-y-auto scrollbar-hide">
            <div className="p-3 space-y-3">

              {/* ── Pipeline Funnel ── */}
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl overflow-hidden">
                <div className="px-3 py-2.5 border-b border-[rgba(255,255,255,0.06)]">
                  <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Pipeline</p>
                </div>
                <div className="divide-y divide-[rgba(255,255,255,0.04)]">
                  {stages.map((stage) => {
                    const stageDeals = deals.filter((d) => d.stage === stage);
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
                    <p className="text-sm font-heading font-bold text-white">{deals.length}</p>
                    <p className="text-[9px] text-[rgba(255,255,255,0.4)]">total deals</p>
                  </div>
                </div>
                {/* Stage bars */}
                <div className="space-y-1.5">
                  {stages.map((stage) => {
                    const stgDeals = deals.filter((d) => d.stage === stage);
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
                {dealsRevenueLoading ? (
                  <div className="grid grid-cols-2 gap-2">
                    {[1, 2, 3, 4].map(i => (
                      <div key={i} className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)] animate-pulse">
                        <div className="h-2.5 w-12 bg-[rgba(255,255,255,0.06)] rounded mb-2" />
                        <div className="h-4 w-16 bg-[rgba(255,255,255,0.08)] rounded mb-1" />
                        <div className="h-2 w-10 bg-[rgba(255,255,255,0.04)] rounded" />
                      </div>
                    ))}
                  </div>
                ) : dealsRevenue ? (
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
                  <p className="text-[10px] text-[rgba(255,255,255,0.4)]">Connect Stripe in Tools to see revenue metrics.</p>
                )}
              </div>

            </div>
          </div>
        );
      })()}

      {/* ─── BRAIN VIEW ─── */}
      {panelTab === "brain" && (
        <Suspense fallback={
          <div className="flex-1 flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.15)] border-t-purple-500 rounded-full animate-spin" />
          </div>
        }>
          <BrainGraph />
        </Suspense>
      )}

      {/* ─── SETTINGS VIEW ─── */}
      {panelTab === "settings" && (
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          {settingsLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.15)] border-t-white rounded-full animate-spin" />
            </div>
          ) : (
            <div className="p-3 space-y-3">

              {/* ── Profile ── */}
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <User className="w-3.5 h-3.5 text-[rgba(255,255,255,0.7)]" />
                  <p className="text-[11px] text-white uppercase tracking-wider font-heading font-semibold">Profile</p>
                </div>
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[10px] text-[rgba(255,255,255,0.7)] block mb-1">Full Name</label>
                    <input
                      type="text"
                      value={settingsProfile.full_name || ""}
                      onChange={(e) => setSettingsProfile(p => ({ ...p, full_name: e.target.value }))}
                      className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-white placeholder:text-[rgba(255,255,255,0.35)] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
                      placeholder="Your full name"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[rgba(255,255,255,0.7)] block mb-1">Email</label>
                    <input
                      type="email"
                      value={settingsEmail}
                      disabled
                      className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[12px] text-[rgba(255,255,255,0.5)] opacity-70"
                    />
                  </div>
                  <button
                    onClick={handleSettingsSave}
                    disabled={settingsSaving}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-white bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] rounded-lg border border-[rgba(255,255,255,0.1)] transition-all disabled:opacity-40"
                  >
                    {settingsSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : settingsSaved ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
                    {settingsSaved ? "Saved" : "Save"}
                  </button>
                </div>
              </div>

              {/* ── Plan ── */}
              {(() => {
                const isMax = settingsProfile.plan === "max";
                const isFree = settingsProfile.plan === "free" || !settingsProfile.plan;
                return (
                  <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <CreditCard className="w-3.5 h-3.5 text-[rgba(255,255,255,0.7)]" />
                      <p className="text-[11px] text-white uppercase tracking-wider font-heading font-semibold">Plan</p>
                    </div>
                    <div className="space-y-2.5">
                      {/* Starter card — full width */}
                      <div className={cn(
                        "rounded-xl p-4 border transition-all",
                        isFree ? "border-[rgba(255,255,255,0.15)] bg-[rgba(255,255,255,0.03)]" : "border-[rgba(255,255,255,0.06)]"
                      )}>
                        <div className="flex items-center gap-2 mb-2">
                          <Zap className={cn("w-4 h-4", isFree ? "text-white" : "text-[rgba(255,255,255,0.3)]")} />
                          <span className="text-[12px] font-heading font-semibold text-white">Starter (Free)</span>
                        </div>
                        <p className="text-xl font-heading font-bold text-white mb-3">$0</p>
                        <div className="space-y-1.5 mb-3">
                          {["10 conversations per day", "Planning & Evaluation", "Command Center", "Tools & Integrations"].map((f) => (
                            <div key={f} className="flex items-center gap-2">
                              <Check className="w-3 h-3 text-[rgba(255,255,255,0.7)] shrink-0" />
                              <span className="text-[11px] text-[rgba(255,255,255,0.65)]">{f}</span>
                            </div>
                          ))}
                        </div>
                        {isFree && <span className="text-[9px] px-2 py-0.5 rounded-full bg-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.7)] border border-[rgba(255,255,255,0.1)] font-medium">Current plan</span>}
                      </div>

                      {/* Max card — full width */}
                      <div className={cn(
                        "rounded-xl p-4 border transition-all",
                        isMax ? "border-[rgba(255,255,255,0.15)] bg-[rgba(255,255,255,0.03)]" : "border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.1)]"
                      )}>
                        <div className="flex items-center gap-2 mb-2">
                          <Crown className={cn("w-4 h-4", isMax ? "text-white" : "text-[rgba(255,255,255,0.3)]")} />
                          <span className="text-[12px] font-heading font-semibold text-white">Max</span>
                          {isMax && (
                            <span className="ml-auto text-[9px] px-1.5 py-0.5 rounded-full bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.7)] border border-[rgba(255,255,255,0.1)]">Active</span>
                          )}
                        </div>
                        <p className="text-xl font-heading font-bold text-white mb-3">$19<span className="text-[11px] font-normal text-[rgba(255,255,255,0.6)]"> /mo per user</span></p>
                        <div className="space-y-1.5 mb-3">
                          {["Everything in Free", "Execution & deployment", "Access to Agent Squad", "Unlimited conversations"].map((f) => (
                            <div key={f} className="flex items-center gap-2">
                              <Check className="w-3 h-3 text-[rgba(255,255,255,0.7)] shrink-0" />
                              <span className="text-[11px] text-[rgba(255,255,255,0.65)]">{f}</span>
                            </div>
                          ))}
                        </div>
                        {isMax ? (
                          <span className="text-[9px] px-2 py-0.5 rounded-full bg-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.7)] border border-[rgba(255,255,255,0.1)] font-medium">Current plan</span>
                        ) : (
                          <button
                            onClick={handleSettingsUpgrade}
                            disabled={upgradeLoading}
                            className="w-full text-[11px] py-2 rounded-xl bg-white text-[#1a1a1a] hover:bg-[rgba(255,255,255,0.9)] transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-40"
                          >
                            {upgradeLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Upgrade"}
                          </button>
                        )}
                      </div>

                      {/* Cancel subscription */}
                      {isMax && (
                        <div className="pt-1 flex items-center gap-3">
                          <button
                            onClick={handleSettingsManageSub}
                            disabled={portalLoading}
                            className="text-[11px] text-[rgba(255,255,255,0.7)] hover:text-white transition-colors"
                          >
                            {portalLoading ? "Loading..." : "Manage subscription"}
                          </button>
                          <button
                            onClick={() => setShowCancelModal(true)}
                            className="text-[11px] text-[rgba(255,255,255,0.55)] hover:text-white transition-colors"
                          >
                            Cancel subscription
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* ── AI Credits ── */}
              {(() => {
                const isMax = settingsProfile.plan === "max";
                return (
                  <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Coins className="w-3.5 h-3.5 text-[rgba(255,255,255,0.7)]" />
                      <p className="text-[11px] text-white uppercase tracking-wider font-heading font-semibold">AI Credits</p>
                    </div>

                    <div className="mb-4">
                      <p className="text-2xl font-heading font-bold text-white mb-0.5">
                        ${creditBalance.toFixed(2)} <span className="text-[10px] font-normal text-[rgba(255,255,255,0.6)]">remaining</span>
                      </p>
                      <p className="text-[10px] text-[rgba(255,255,255,0.6)]">
                        Approximately {Math.floor(creditBalance / 0.03)} messages remaining
                      </p>
                    </div>

                    {isMax ? (
                      <div className="space-y-2 mb-4">
                        {[10, 25, 50].map((amount) => (
                          <button
                            key={amount}
                            onClick={() => handleSettingsBuyCredits(amount)}
                            disabled={creditLoading !== null}
                            className="w-full flex items-center justify-between py-3 px-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.15)] transition-all disabled:opacity-40"
                          >
                            {creditLoading === amount ? (
                              <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                            ) : (
                              <>
                                <div className="text-left">
                                  <p className="text-sm font-heading font-bold text-white">${amount}</p>
                                  <p className="text-[9px] text-[rgba(255,255,255,0.6)]">Add credits</p>
                                </div>
                                <ChevronRight className="w-3.5 h-3.5 text-[rgba(255,255,255,0.5)]" />
                              </>
                            )}
                          </button>
                        ))}
                        <p className="text-[9px] text-[rgba(255,255,255,0.55)] pt-1">
                          Each message costs ~$0.01–0.05 depending on complexity. Credits never expire.
                        </p>
                      </div>
                    ) : (
                      <div className="mb-4 p-3 rounded-xl bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)]">
                        <p className="text-[10px] text-[rgba(255,255,255,0.65)] mb-2">
                          Upgrade to <span className="font-medium text-white">Max</span> to purchase AI credits.
                        </p>
                        <button
                          onClick={handleSettingsUpgrade}
                          disabled={upgradeLoading}
                          className="text-[10px] px-3 py-1.5 rounded-lg bg-white text-[#1a1a1a] hover:bg-[rgba(255,255,255,0.9)] transition-all font-medium flex items-center gap-1.5 disabled:opacity-40"
                        >
                          {upgradeLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : "Upgrade to Max"}
                        </button>
                      </div>
                    )}

                    {/* Usage History toggle */}
                    <div className="border-t border-[rgba(255,255,255,0.06)] pt-3">
                      <button
                        onClick={() => setShowUsageHistory(!showUsageHistory)}
                        className="flex items-center gap-1.5 text-[11px] text-[rgba(255,255,255,0.7)] hover:text-white transition-colors"
                      >
                        {showUsageHistory ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        Usage History
                      </button>
                      {showUsageHistory && (
                        <div className="mt-2.5 space-y-1.5 max-h-48 overflow-y-auto">
                          {creditTransactions.length === 0 ? (
                            <p className="text-[10px] text-[rgba(255,255,255,0.6)]">No transactions yet</p>
                          ) : (
                            creditTransactions.map((tx) => (
                              <div key={tx.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-[rgba(255,255,255,0.02)]">
                                <div>
                                  <p className="text-[10px] text-white">{tx.description || tx.type}</p>
                                  <p className="text-[9px] text-[rgba(255,255,255,0.5)]">
                                    {new Date(tx.created_at).toLocaleDateString()} {new Date(tx.created_at).toLocaleTimeString()}
                                  </p>
                                </div>
                                <span className={cn(
                                  "text-[11px] font-mono font-medium",
                                  tx.amount > 0 ? "text-white" : "text-[rgba(255,255,255,0.5)]"
                                )}>
                                  {tx.amount > 0 ? "+" : ""}{tx.amount < 0 ? "-" : ""}${Math.abs(tx.amount).toFixed(4)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* ── Log Out ── */}
              <button
                onClick={async () => { await supabase.auth.signOut(); window.location.href = "/login"; }}
                className="w-full flex items-center gap-2.5 px-4 py-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.15)] transition-all text-[rgba(255,255,255,0.7)] hover:text-white"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-heading font-semibold uppercase tracking-wider">Log Out</span>
              </button>

            </div>
          )}
        </div>
      )}

      {/* ─── CANCEL SUBSCRIPTION MODAL ─── */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setShowCancelModal(false)}>
          <div className="w-full max-w-sm bg-[#0A0A0A] border border-[rgba(255,255,255,0.1)] rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[13px] font-heading font-semibold text-white mb-1">Before you go</h3>
            <p className="text-[11px] text-[rgba(255,255,255,0.65)] mb-4">What&apos;s the main reason?</p>
            <div className="space-y-1.5 mb-4">
              {["Too expensive", "Not using it enough", "Missing features", "Switching to another tool", "Other"].map((reason) => (
                <button
                  key={reason}
                  onClick={() => setCancelReason(reason)}
                  className={cn(
                    "w-full text-left px-3 py-2 rounded-lg border text-[11px] transition-colors",
                    cancelReason === reason
                      ? "border-[rgba(218,78,36,0.4)] bg-[rgba(218,78,36,0.08)] text-white"
                      : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.6)] hover:border-[rgba(255,255,255,0.15)] hover:text-white"
                  )}
                >
                  {reason}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSettingsCancel}
                disabled={!cancelReason || cancelSubmitting}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-white bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] transition-colors disabled:opacity-40"
              >
                {cancelSubmitting ? "Redirecting..." : "Continue to cancel"}
              </button>
              <button
                onClick={() => { setShowCancelModal(false); setCancelReason(null); }}
                className="px-3 py-1.5 rounded-lg text-[11px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
              >
                Never mind
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
