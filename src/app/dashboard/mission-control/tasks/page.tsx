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

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const userId = session.user.id;

      const [tasksRes, agentsRes] = await Promise.all([
        supabase
          .from("mc_tasks")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        supabase
          .from("agents")
          .select("*")
          .eq("user_id", userId),
      ]);

      setTasks(tasksRes.data || []);
      setAgents(agentsRes.data || []);
      setLoading(false);
    }
    load();
  }, []);

  // Real-time subscription for task updates
  useEffect(() => {
    const channel = supabase
      .channel("mc_tasks_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mc_tasks" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setTasks((prev) => [payload.new as McTask, ...prev]);
          } else if (payload.eventType === "UPDATE") {
            setTasks((prev) =>
              prev.map((t) => (t.id === (payload.new as McTask).id ? (payload.new as McTask) : t))
            );
          } else if (payload.eventType === "DELETE") {
            setTasks((prev) => prev.filter((t) => t.id !== (payload.old as { id: string }).id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleTaskCreated = (task: McTask) => {
    setTasks((prev) => [task, ...prev]);
  };

  const handleDeleteTask = async (taskId: string) => {
    const { error } = await supabase.from("mc_tasks").delete().eq("id", taskId);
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
