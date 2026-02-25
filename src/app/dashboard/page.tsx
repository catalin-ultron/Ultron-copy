"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { McTask, McActionLog, McBuildQueueItem, McMetric, Agent, Content } from "@/lib/supabase";
import KPICard from "@/components/KPICard";
import { TaskBoard } from "@/components/mission-control/TaskBoard";
import { TaskCreator } from "@/components/mission-control/TaskCreator";
import { ActivityFeed } from "@/components/mission-control/ActivityFeed";
import { MetricsBar } from "@/components/mission-control/MetricsBar";
import { SystemHeader } from "@/components/mission-control/SystemHeader";
import { AgentStatusGrid } from "@/components/mission-control/AgentStatusGrid";
import {
  ListTodo,
  CheckCircle,
  Layers,
  Zap,
  ArrowRight,
  DollarSign,
  FileText,
  Sunrise,
  Users,
  Brain,
  Target,
} from "lucide-react";

type ActivityEntry = { id: string; description: string; created_at: string };

export default function CommandCenterPage() {
  const [tasks, setTasks] = useState<McTask[]>([]);
  const [actions, setActions] = useState<McActionLog[]>([]);
  const [queueItems, setQueueItems] = useState<McBuildQueueItem[]>([]);
  const [metrics, setMetrics] = useState<McMetric[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [contentDrops, setContentDrops] = useState<Content[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const uid = session.user.id;

      const [tasksRes, actionsRes, queueRes, metricsRes, activityRes, agentsRes, contentRes] = await Promise.all([
        supabase.from("mc_tasks").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
        supabase.from("mc_action_logs").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(5),
        supabase.from("mc_build_queue").select("*").eq("user_id", uid).order("sort_order", { ascending: true }),
        supabase.from("mc_metrics").select("*").eq("user_id", uid),
        supabase.from("activity_feed").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(20),
        supabase.from("agents").select("*").eq("user_id", uid),
        supabase.from("content").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(5),
      ]);

      const now = new Date().toISOString();
      const base = { user_id: uid, status: "sleeping" as const, schedule: null, tasks_completed: 0, tasks_assigned: 0, performance_score: null, last_active: null, created_at: now, updated_at: now };
      const DEFAULT_CC_AGENTS: Agent[] = [
        { ...base, id: "default-cortex", name: "Cortex", agent_type: "Research & Intelligence", config: { archetype: "cortex", icon: "Brain", color: "#8B5CF6" } },
        { ...base, id: "default-specter", name: "Specter", agent_type: "Outreach & Lead Gen", config: { archetype: "specter", icon: "Ghost", color: "#06B6D4" } },
        { ...base, id: "default-striker", name: "Striker", agent_type: "Sales & Deal Tracking", config: { archetype: "striker", icon: "Target", color: "#F59E0B" } },
        { ...base, id: "default-pulse", name: "Pulse", agent_type: "Content & Social Media", config: { archetype: "pulse", icon: "Radio", color: "#EC4899" } },
        { ...base, id: "default-sentinel", name: "Sentinel", agent_type: "Infrastructure & Monitoring", config: { archetype: "sentinel", icon: "Shield", color: "#DA4E24" } },
      ];

      setTasks(tasksRes.data || []);
      setActions(actionsRes.data || []);
      setQueueItems(queueRes.data || []);
      setMetrics(metricsRes.data || []);
      setActivity(activityRes.data || []);
      setAgents(agentsRes.data?.length ? agentsRes.data : DEFAULT_CC_AGENTS);
      setContentDrops(contentRes.data || []);
      setUserId(uid);
      setLoading(false);
    }
    load();
  }, []);

  // Real-time subscriptions — filtered by user_id to prevent cross-user data leaks
  useEffect(() => {
    if (!userId) return;

    const taskChannel = supabase
      .channel("cc_hub_tasks")
      .on("postgres_changes", { event: "*", schema: "public", table: "mc_tasks", filter: `user_id=eq.${userId}` }, (payload) => {
        if (payload.eventType === "INSERT") {
          const newTask = payload.new as McTask;
          // Double-check user_id — Realtime filters not always enforced server-side
          if (newTask.user_id && newTask.user_id !== userId) return;
          setTasks((prev) => {
            if (prev.some((t) => t.id === newTask.id)) return prev;
            return [newTask, ...prev];
          });
        } else if (payload.eventType === "UPDATE") {
          const updated = payload.new as McTask;
          if (updated.user_id && updated.user_id !== userId) return;
          setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        } else if (payload.eventType === "DELETE") {
          setTasks((prev) => prev.filter((t) => t.id !== (payload.old as { id: string }).id));
        }
      })
      .subscribe();

    const activityChannel = supabase
      .channel("cc_hub_activity")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_feed", filter: `user_id=eq.${userId}` }, (payload) => {
        // Double-check user_id matches — Supabase Realtime filters are not always enforced server-side
        const entry = payload.new as ActivityEntry & { user_id?: string };
        if (entry.user_id && entry.user_id !== userId) return;
        setActivity((prev) => [entry, ...prev].slice(0, 20));
      })
      .subscribe();

    // Also refresh agents every 5s so status changes (heartbeats) appear fast
    const agentChannel = supabase
      .channel("cc_hub_agents")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "agents", filter: `user_id=eq.${userId}` }, (payload) => {
        const updated = payload.new as Agent;
        if (updated.user_id && updated.user_id !== userId) return;
        setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      })
      .subscribe();

    // 5-second polling fallback for activity + agents (real-time may miss events)
    const pollInterval = setInterval(async () => {
      const [activityRes, agentsRes] = await Promise.all([
        supabase.from("activity_feed").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
        supabase.from("agents").select("*").eq("user_id", userId),
      ]);
      if (activityRes.data) setActivity(activityRes.data);
      if (agentsRes.data?.length) setAgents(agentsRes.data);
    }, 5000);

    return () => {
      supabase.removeChannel(taskChannel);
      supabase.removeChannel(activityChannel);
      supabase.removeChannel(agentChannel);
      clearInterval(pollInterval);
    };
  }, [userId]);

  const handleTaskCreated = (task: McTask) => {
    setTasks((prev) => [task, ...prev]);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!userId) return;
    const { error } = await supabase.from("mc_tasks").delete().eq("id", taskId).eq("user_id", userId);
    if (error) {
      console.error("Failed to delete task:", error.message);
      return;
    }
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  // Computed KPIs
  const activeTasks = tasks.filter((t) => t.status === "in_progress" || t.status === "review").length;
  const successRate = actions.length > 0
    ? ((actions.filter((a) => a.status === "success").length / actions.length) * 100)
    : 0;
  const queuedCount = queueItems.filter((q) => q.status === "queued").length;
  const recentActions = actions.length;
  const activeAgents = agents.filter((a) => a.status === "active").length;

  // Daily Briefing
  const briefing = (() => {
    const lines: string[] = [];
    const doneTasks = tasks.filter((t) => t.status === "done").length;
    const inProgress = tasks.filter((t) => t.status === "in_progress").length;
    const pendingReview = tasks.filter((t) => t.status === "review").length;
    if (agents.length > 0) lines.push(`${activeAgents}/${agents.length} agents online.`);
    if (tasks.length > 0) lines.push(`${doneTasks} tasks done, ${inProgress} in progress, ${pendingReview} in review.`);
    if (actions.length > 0) {
      const successCount = actions.filter((a) => a.status === "success").length;
      lines.push(`${successCount}/${actions.length} recent actions succeeded.`);
    }
    if (queueItems.length > 0) {
      const qd = queueItems.filter((q) => q.status === "queued").length;
      lines.push(`${qd} items queued for build.`);
    }
    const revMetric = metrics.find((m) => m.key === "revenue");
    if (revMetric) lines.push(`Revenue tracked: $${(revMetric.value).toLocaleString()}.`);
    if (lines.length === 0) lines.push("No data yet. Seed demo data or connect your agents to get started.");
    return lines;
  })();

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-56" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <div key={i} className="h-24 bg-[rgba(255,255,255,0.04)] rounded-xl" />)}
          </div>
          <div className="h-[400px] bg-[rgba(255,255,255,0.04)] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-full">
      <div className="flex-1 p-6 lg:p-8 space-y-6">
        {/* System Header */}
        <SystemHeader agentCount={agents.length} activeCount={activeAgents} />

        {/* Daily Briefing */}
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
          <div className="flex items-center gap-2 mb-2">
            <Sunrise className="w-4 h-4 text-[#DA4E24]" />
            <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase">Daily Briefing</h3>
          </div>
          <div className="space-y-1">
            {briefing.map((line, i) => (
              <p key={i} className="text-xs text-[rgba(255,255,255,0.5)]">{line}</p>
            ))}
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard title="Active Tasks" value={activeTasks} icon={ListTodo} />
          <KPICard title="Success Rate" value={`${successRate.toFixed(0)}%`} icon={CheckCircle} />
          <KPICard title="Queue Depth" value={queuedCount} icon={Layers} />
          <KPICard title="Recent Actions" value={recentActions} icon={Zap} />
        </div>

        {/* Agent Status Grid */}
        {agents.length > 0 && <AgentStatusGrid agents={agents} />}

        {/* Quick Nav Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Link href="/dashboard/agents" className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 hover:bg-[rgba(255,255,255,0.02)] transition-colors">
            <Users className="w-4 h-4 text-[#DA4E24] mb-2" />
            <div className="text-xs font-heading text-white">Agents</div>
            <div className="text-[10px] text-[rgba(255,255,255,0.3)]">Manage squad</div>
          </Link>
          <Link href="/dashboard/leads" className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 hover:bg-[rgba(255,255,255,0.02)] transition-colors">
            <Target className="w-4 h-4 text-[#DA4E24] mb-2" />
            <div className="text-xs font-heading text-white">Leads</div>
            <div className="text-[10px] text-[rgba(255,255,255,0.3)]">Pipeline view</div>
          </Link>
          <Link href="/dashboard/memory" className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 hover:bg-[rgba(255,255,255,0.02)] transition-colors">
            <Brain className="w-4 h-4 text-[#DA4E24] mb-2" />
            <div className="text-xs font-heading text-white">Memory</div>
            <div className="text-[10px] text-[rgba(255,255,255,0.3)]">Browse memories</div>
          </Link>
          <Link href="/dashboard/mission-control/ops" className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 hover:bg-[rgba(255,255,255,0.02)] transition-colors">
            <Zap className="w-4 h-4 text-[#DA4E24] mb-2" />
            <div className="text-xs font-heading text-white">Ops Kernel</div>
            <div className="text-[10px] text-[rgba(255,255,255,0.3)]">Workflows</div>
          </Link>
        </div>

        {/* Activity Feed + Task Board */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_1fr] gap-6" style={{ minHeight: "400px" }}>
          <ActivityFeed activities={activity} agents={agents} />
          <TaskBoard tasks={tasks.slice(0, 12)} agents={agents} onDeleteTask={handleDeleteTask} />
        </div>

        {/* Bottom Row: Action Log + Build Queue + Quick Task */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Action Log Summary */}
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase">Recent Actions</h3>
              <Link href="/dashboard/mission-control/actions" className="flex items-center gap-1 text-xs text-[rgba(255,255,255,0.3)] hover:text-white transition-colors">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="space-y-2">
              {actions.slice(0, 5).map((action) => (
                <div key={action.id} className="flex items-start justify-between gap-2 py-1.5">
                  <div className="flex-1 min-w-0">
                    <span className="text-xs text-[#DA4E24] font-heading">{action.agent}</span>
                    <p className="text-xs text-[rgba(255,255,255,0.6)] truncate">{action.action}</p>
                  </div>
                  <span className="text-[10px] text-[rgba(255,255,255,0.2)] shrink-0 font-heading">{action.status}</span>
                </div>
              ))}
              {actions.length === 0 && (
                <p className="text-xs text-[rgba(255,255,255,0.2)] text-center py-4">No actions yet</p>
              )}
            </div>
          </div>

          {/* Build Queue Summary */}
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase">Build Queue</h3>
              <Link href="/dashboard/mission-control/queue" className="flex items-center gap-1 text-xs text-[rgba(255,255,255,0.3)] hover:text-white transition-colors">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="text-center">
                <div className="font-heading text-lg text-white">{queueItems.filter((q) => q.status === "queued").length}</div>
                <div className="text-[9px] text-[rgba(255,255,255,0.3)] font-heading uppercase">Queued</div>
              </div>
              <div className="text-center">
                <div className="font-heading text-lg text-[#FFD60A]">{queueItems.filter((q) => q.status === "in_progress").length}</div>
                <div className="text-[9px] text-[rgba(255,255,255,0.3)] font-heading uppercase">In Progress</div>
              </div>
              <div className="text-center">
                <div className="font-heading text-lg text-[#34C759]">{queueItems.filter((q) => q.status === "shipped").length}</div>
                <div className="text-[9px] text-[rgba(255,255,255,0.3)] font-heading uppercase">Shipped</div>
              </div>
            </div>
            <div className="space-y-1.5">
              {queueItems.filter((q) => q.status !== "shipped").slice(0, 3).map((item) => (
                <div key={item.id} className="flex items-center gap-2 py-1">
                  <span className={`text-[9px] font-heading px-1.5 py-0.5 rounded border ${
                    item.priority === "P0"
                      ? "text-[#FF453A] border-[rgba(255,69,58,0.2)] bg-[rgba(255,69,58,0.08)]"
                      : item.priority === "P1"
                      ? "text-[#FFD60A] border-[rgba(255,214,10,0.2)] bg-[rgba(255,214,10,0.08)]"
                      : "text-[#0098F3] border-[rgba(0,152,243,0.2)] bg-[rgba(0,152,243,0.08)]"
                  }`}>{item.priority}</span>
                  <span className="text-xs text-[rgba(255,255,255,0.6)] truncate">{item.title}</span>
                </div>
              ))}
              {queueItems.length === 0 && (
                <p className="text-xs text-[rgba(255,255,255,0.2)] text-center py-4">Queue empty</p>
              )}
            </div>
          </div>

          {/* Quick Task Creator */}
          <TaskCreator agents={agents} onTaskCreated={handleTaskCreated} />
        </div>

        {/* Content Drops + Revenue Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase">Content Drops</h3>
              <Link href="/dashboard/mission-control/content" className="flex items-center gap-1 text-xs text-[rgba(255,255,255,0.3)] hover:text-white transition-colors">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="space-y-2">
              {contentDrops.slice(0, 4).map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-2 py-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white truncate">{c.title || "Untitled"}</p>
                    <p className="text-[10px] text-[rgba(255,255,255,0.3)]">{c.content_type || c.platform || "\u2014"}</p>
                  </div>
                  <span className="text-[10px] text-[rgba(255,255,255,0.2)] shrink-0 font-heading">{c.status}</span>
                </div>
              ))}
              {contentDrops.length === 0 && (
                <div className="text-center py-4">
                  <FileText className="w-5 h-5 text-[rgba(255,255,255,0.15)] mx-auto mb-1" />
                  <p className="text-xs text-[rgba(255,255,255,0.2)]">No content drops yet</p>
                </div>
              )}
            </div>
          </div>

          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase">Revenue</h3>
              <Link href="/dashboard/mission-control/revenue" className="flex items-center gap-1 text-xs text-[rgba(255,255,255,0.3)] hover:text-white transition-colors">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            {(() => {
              const revMetric = metrics.find((m) => m.key === "revenue");
              const emailsSent = metrics.find((m) => m.key === "emails_sent");
              const tweetsPosted = metrics.find((m) => m.key === "tweets_posted");
              const shipped = metrics.find((m) => m.key === "products_shipped");
              return (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-white" />
                    <span className="text-lg font-heading font-bold text-white">
                      ${revMetric ? revMetric.value.toLocaleString() : "0"}
                    </span>
                    <span className="text-[10px] text-[rgba(255,255,255,0.3)]">tracked</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                      <div className="font-heading text-sm text-white">{emailsSent?.value ?? 0}</div>
                      <div className="text-[9px] text-[rgba(255,255,255,0.3)]">Emails</div>
                    </div>
                    <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                      <div className="font-heading text-sm text-white">{tweetsPosted?.value ?? 0}</div>
                      <div className="text-[9px] text-[rgba(255,255,255,0.3)]">Tweets</div>
                    </div>
                    <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                      <div className="font-heading text-sm text-white">{shipped?.value ?? 0}</div>
                      <div className="text-[9px] text-[rgba(255,255,255,0.3)]">Shipped</div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Metrics Bar Footer */}
      <MetricsBar metrics={metrics} tasks={tasks} />
    </div>
  );
}
