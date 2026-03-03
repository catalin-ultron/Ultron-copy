"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { McTask, Agent } from "@/lib/supabase";

interface TaskCreatorProps {
  agents: Agent[];
  onTaskCreated?: (task: McTask) => void;
}

export function TaskCreator({ agents, onTaskCreated }: TaskCreatorProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"P0" | "P1" | "P2">("P1");
  const [assignee, setAssignee] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [agentError, setAgentError] = useState(false);
  const [freePlanBlock, setFreePlanBlock] = useState(false);
  const canSubmit = title.trim().length > 0 && description.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (!assignee) {
      setAgentError(true);
      setStatusMessage("You must select an agent to assign this task.");
      return;
    }

    setAgentError(false);
    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      // ── Free plan guard ────────────────────────────────────────────────
      const { data: profile } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", session.user.id)
        .single();
      if ((profile?.plan ?? "free") === "free") {
        setFreePlanBlock(true);
        setStatusMessage(null);
        setIsSubmitting(false);
        return;
      }

      const { data, error } = await supabase
        .from("mc_tasks")
        .insert({
          user_id: session.user.id,
          title: title.trim(),
          description: description.trim(),
          status: "inbox",
          assignee: assignee || null,
          priority,
        })
        .select()
        .single();

      if (error) throw error;

      // Fire assigned agent immediately (fire-and-forget)
      fetch("/api/mc/fire-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignee: assignee }),
      }).catch(() => {});

      setTitle("");
      setDescription("");
      setPriority("P1");
      setAssignee("");
      setStatusMessage("Task created");
      if (data && onTaskCreated) onTaskCreated(data as McTask);
    } catch (error) {
      console.error("Failed to create task:", error);
      setStatusMessage("Task creation failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4 h-fit">
      <div className="mb-4">
        <h2 className="font-heading text-sm text-[#DA4E24] tracking-widest uppercase">Quick Task</h2>
        <p className="text-xs text-[rgba(255,255,255,0.4)] mt-1">Create a new task and push it into the inbox.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase mb-1">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title"
            className="input-field w-full"
            required
          />
        </div>

        <div>
          <label className="block font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Task description"
            rows={4}
            className="input-field w-full resize-none"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase mb-1">
              Assignee <span className="text-[#FF453A]">*</span>
            </label>
            <select
              value={assignee}
              onChange={(e) => { setAssignee(e.target.value); setAgentError(false); setStatusMessage(null); }}
              className={cn("input-field w-full", agentError && "border-[#FF453A] ring-1 ring-[rgba(255,69,58,0.3)]")}
            >
              <option value="">Select agent</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.name}>
                  {agent.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "P0" | "P1" | "P2")}
              className="input-field w-full"
            >
              <option value="P0">P0: Critical</option>
              <option value="P1">P1: Normal</option>
              <option value="P2">P2: Low</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={!canSubmit || isSubmitting}
          className="btn-primary w-full"
        >
          {isSubmitting ? "Creating..." : "Create Task"}
        </button>
      </form>

      {freePlanBlock && (
        <div className="mt-3 text-xs text-[rgba(255,255,255,0.5)]">
          Task creation is a Max feature.{" "}
          <Link href="/dashboard/settings" className="text-white hover:underline font-medium">
            Upgrade to Max &rarr;
          </Link>
        </div>
      )}

      {statusMessage && !freePlanBlock && (
        <div className={cn("mt-3 text-xs", agentError ? "text-[#FF453A]" : "text-[rgba(255,255,255,0.4)]")}>{statusMessage}</div>
      )}
    </div>
  );
}
