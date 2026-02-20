"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { McTask, McActionLog, McBuildQueueItem, McMetric } from "@/lib/supabase";
import KPICard from "@/components/KPICard";
import { TaskBoard } from "@/components/mission-control/TaskBoard";
import { TaskCreator } from "@/components/mission-control/TaskCreator";
import { ActivityFeed } from "@/components/mission-control/ActivityFeed";
import { MetricsBar } from "@/components/mission-control/MetricsBar";
import {
  ListTodo,
  CheckCircle,
  Layers,
  Zap,
  ArrowRight,
} from "lucide-react";

type ActivityEntry = { id: string; description: string; created_at: string };

export default function MissionControlPage() {
  const [tasks, setTasks] = useState<McTask[]>([]);
  const [actions, setActions] = useState<McActionLog[]>([]);
  const [queueItems, setQueueItems] = useState<McBuildQueueItem[]>([]);
  const [metrics, setMetrics] = useState<McMetric[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const userId = session.user.id;

      const [tasksRes, actionsRes, queueRes, metricsRes, activityRes] = await Promise.all([
        supabase
          .from("mc_tasks")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        supabase
          .from("mc_action_logs")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("mc_build_queue")
          .select("*")
          .eq("user_id", userId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("mc_metrics")
          .select("*")
          .eq("user_id", userId),
        supabase
          .from("activity_feed")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      setTasks(tasksRes.data || []);
      setActions(actionsRes.data || []);
      setQueueItems(queueRes.data || []);
      setMetrics(metricsRes.data || []);
      setActivity(activityRes.data || []);
      setLoading(false);
    }
    load();
  }, []);

  // Real-time subscriptions
  useEffect(() => {
    const taskChannel = supabase
      .channel("mc_hub_tasks")
      .on("postgres_changes", { event: "*", schema: "public", table: "mc_tasks" }, (payload) => {
        if (payload.eventType === "INSERT") {
          setTasks((prev) => [payload.new as McTask, ...prev]);
        } else if (payload.eventType === "UPDATE") {
          setTasks((prev) => prev.map((t) => (t.id === (payload.new as McTask).id ? (payload.new as McTask) : t)));
        } else if (payload.eventType === "DELETE") {
          setTasks((prev) => prev.filter((t) => t.id !== (payload.old as { id: string }).id));
        }
      })
      .subscribe();

    const activityChannel = supabase
      .channel("mc_hub_activity")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_feed" }, (payload) => {
        setActivity((prev) => [payload.new as ActivityEntry, ...prev].slice(0, 20));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(taskChannel);
      supabase.removeChannel(activityChannel);
    };
  }, []);

  const handleTaskCreated = (task: McTask) => {
    setTasks((prev) => [task, ...prev]);
  };

  // Computed KPIs
  const activeTasks = tasks.filter((t) => t.status === "in_progress" || t.status === "review").length;
  const successRate = actions.length > 0
    ? ((actions.filter((a) => a.status === "success").length / actions.length) * 100)
    : 0;
  const queuedCount = queueItems.filter((q) => q.status === "queued").length;
  const recentActions = actions.length;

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
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Mission Control</h1>
          <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">Operational intelligence hub</p>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard title="Active Tasks" value={activeTasks} icon={ListTodo} />
          <KPICard title="Success Rate" value={`${successRate.toFixed(0)}%`} icon={CheckCircle} />
          <KPICard title="Queue Depth" value={queuedCount} icon={Layers} />
          <KPICard title="Recent Actions" value={recentActions} icon={Zap} />
        </div>

        {/* Middle: Activity Feed + Task Board */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_1fr] gap-6" style={{ minHeight: "400px" }}>
          <ActivityFeed activities={activity} />
          <TaskBoard tasks={tasks.slice(0, 12)} agents={[]} />
        </div>

        {/* Bottom: Action Log Summary + Build Queue Summary + Quick Task */}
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
                  <span className="text-[10px] text-[rgba(255,255,255,0.2)] shrink-0 font-heading">
                    {action.status}
                  </span>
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
                  }`}>
                    {item.priority}
                  </span>
                  <span className="text-xs text-[rgba(255,255,255,0.6)] truncate">{item.title}</span>
                </div>
              ))}
              {queueItems.length === 0 && (
                <p className="text-xs text-[rgba(255,255,255,0.2)] text-center py-4">Queue empty</p>
              )}
            </div>
          </div>

          {/* Quick Task Creator */}
          <TaskCreator agents={[]} onTaskCreated={handleTaskCreated} />
        </div>
      </div>

      {/* Metrics Bar Footer */}
      <MetricsBar metrics={metrics} tasks={tasks} />
    </div>
  );
}
