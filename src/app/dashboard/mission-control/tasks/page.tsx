"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { McTask, Agent } from "@/lib/supabase";
import { TaskBoard } from "@/components/mission-control/TaskBoard";
import { TaskCreator } from "@/components/mission-control/TaskCreator";

export default function TasksPage() {
  const [tasks, setTasks] = useState<McTask[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const uid = session.user.id;
      setUserId(uid);

      const [tasksRes, agentsRes] = await Promise.all([
        supabase
          .from("mc_tasks")
          .select("*")
          .eq("user_id", uid)
          .order("created_at", { ascending: false }),
        supabase
          .from("agents")
          .select("*")
          .eq("user_id", uid),
      ]);

      setTasks(tasksRes.data || []);
      setAgents(agentsRes.data || []);
      setLoading(false);
    }
    load();
  }, []);

  // Real-time subscription for task updates — filtered by user_id
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("mc_tasks_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mc_tasks", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const t = payload.new as McTask;
            if (t.user_id && t.user_id !== userId) return;
            setTasks((prev) => [t, ...prev]);
          } else if (payload.eventType === "UPDATE") {
            const t = payload.new as McTask;
            if (t.user_id && t.user_id !== userId) return;
            setTasks((prev) => prev.map((x) => (x.id === t.id ? t : x)));
          } else if (payload.eventType === "DELETE") {
            setTasks((prev) => prev.filter((t) => t.id !== (payload.old as { id: string }).id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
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

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-48" />
          <div className="h-[600px] bg-[rgba(255,255,255,0.04)] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Task Board</h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">Track and manage agent tasks</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-6">
        <TaskBoard tasks={tasks} agents={agents} onDeleteTask={handleDeleteTask} />
        <TaskCreator agents={agents} onTaskCreated={handleTaskCreated} />
      </div>
    </div>
  );
}
