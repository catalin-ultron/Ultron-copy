"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import type { DealTask } from "@/lib/supabase";
import { formatDate } from "@/lib/utils";
import {
  CheckCircle2,
  Circle,
  Plus,
  X,
  Loader2,
  AlertTriangle,
} from "lucide-react";

type DealTasksProps = {
  dealId: string;
  onTasksChange?: () => void;
};

const priorityStyles: Record<DealTask["priority"], { bg: string; text: string; label: string }> = {
  low: { bg: "rgba(156,163,175,0.15)", text: "#9CA3AF", label: "Low" },
  medium: { bg: "rgba(59,130,246,0.15)", text: "#3B82F6", label: "Medium" },
  high: { bg: "rgba(249,115,22,0.15)", text: "#F97316", label: "High" },
  urgent: { bg: "rgba(239,68,68,0.15)", text: "#EF4444", label: "Urgent" },
};

function isOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false;
  return new Date(dueDate) < new Date() && new Date(dueDate).toDateString() !== new Date().toDateString();
}

export default function DealTasks({ dealId, onTasksChange }: DealTasksProps) {
  const [tasks, setTasks] = useState<DealTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newPriority, setNewPriority] = useState<DealTask["priority"]>("medium");
  const [submitting, setSubmitting] = useState(false);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("crm_tasks")
      .select("*")
      .eq("deal_id", dealId)
      .order("completed", { ascending: true })
      .order("due_date", { ascending: true });

    if (data) {
      // Sort: incomplete first by due_date ASC, then completed
      const incomplete = (data as DealTask[]).filter((t) => !t.completed);
      const completed = (data as DealTask[]).filter((t) => t.completed);
      incomplete.sort((a, b) => {
        if (!a.due_date && !b.due_date) return 0;
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
      });
      setTasks([...incomplete, ...completed]);
    }
    setLoading(false);
  }, [dealId]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  async function toggleTask(task: DealTask) {
    await supabase
      .from("crm_tasks")
      .update({ completed: !task.completed, updated_at: new Date().toISOString() })
      .eq("id", task.id);

    await fetchTasks();
    onTasksChange?.();
  }

  async function addTask() {
    if (!newTitle.trim()) return;
    setSubmitting(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      await supabase.from("crm_tasks").insert({
        deal_id: dealId,
        user_id: user.id,
        title: newTitle.trim(),
        due_date: newDueDate || null,
        priority: newPriority,
        completed: false,
      });

      setNewTitle("");
      setNewDueDate("");
      setNewPriority("medium");
      setShowForm(false);
      await fetchTasks();
      onTasksChange?.();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">
          Tasks
        </h3>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-1.5 rounded-md bg-[#DA4E24] px-3 py-1.5 text-xs font-heading font-semibold text-white hover:bg-[#c4441f] transition-colors"
        >
          {showForm ? <X size={14} /> : <Plus size={14} />}
          {showForm ? "Cancel" : "Add task"}
        </button>
      </div>

      {/* Add task form */}
      {showForm && (
        <div className="mb-4 rounded-md border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-3 space-y-3">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTask()}
            placeholder="Task title..."
            className="w-full rounded-md border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm font-body text-[rgba(255,255,255,0.85)] placeholder:text-[rgba(255,255,255,0.40)] focus:outline-none focus:border-[#DA4E24]"
            autoFocus
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="rounded-md border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-sm font-body text-[rgba(255,255,255,0.85)] focus:outline-none focus:border-[#DA4E24] [color-scheme:dark]"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as DealTask["priority"])}
              className="rounded-md border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-sm font-body text-[rgba(255,255,255,0.85)] focus:outline-none focus:border-[#DA4E24] [color-scheme:dark]"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <button
              onClick={addTask}
              disabled={submitting || !newTitle.trim()}
              className="ml-auto flex items-center gap-1.5 rounded-md bg-[#DA4E24] px-3 py-1.5 text-xs font-heading font-semibold text-white hover:bg-[#c4441f] transition-colors disabled:opacity-50"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Add
            </button>
          </div>
        </div>
      )}

      {/* Task list */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 size={20} className="animate-spin text-[rgba(255,255,255,0.60)]" />
        </div>
      ) : tasks.length === 0 ? (
        <p className="text-center text-sm font-body text-[rgba(255,255,255,0.60)] py-10">
          No tasks yet
        </p>
      ) : (
        <div className="space-y-1">
          {tasks.map((task) => {
            const pStyle = priorityStyles[task.priority];
            const overdue = !task.completed && isOverdue(task.due_date);

            return (
              <div
                key={task.id}
                className="group flex items-center gap-3 rounded-md px-2 py-2 hover:bg-[rgba(255,255,255,0.03)] transition-colors"
              >
                {/* Checkbox */}
                <button
                  onClick={() => toggleTask(task)}
                  className="shrink-0"
                >
                  {task.completed ? (
                    <CheckCircle2 size={18} className="text-emerald-500" />
                  ) : (
                    <Circle size={18} className="text-[rgba(255,255,255,0.40)] group-hover:text-[rgba(255,255,255,0.60)]" />
                  )}
                </button>

                {/* Title */}
                <span
                  className={`flex-1 text-sm font-body ${
                    task.completed
                      ? "text-[rgba(255,255,255,0.40)] line-through"
                      : "text-[rgba(255,255,255,0.85)]"
                  }`}
                >
                  {task.title}
                </span>

                {/* Due date */}
                {task.due_date && (
                  <span
                    className={`flex items-center gap-1 text-xs font-body shrink-0 ${
                      overdue ? "text-red-400" : "text-[rgba(255,255,255,0.60)]"
                    }`}
                  >
                    {overdue && <AlertTriangle size={12} />}
                    {formatDate(task.due_date)}
                  </span>
                )}

                {/* Priority badge */}
                <span
                  className="shrink-0 rounded px-2 py-0.5 text-[10px] font-heading font-semibold uppercase tracking-wider"
                  style={{ backgroundColor: pStyle.bg, color: pStyle.text }}
                >
                  {pStyle.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
