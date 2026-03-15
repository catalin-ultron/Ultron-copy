"use client";

import { useMemo, useState } from "react";
import type { McTask, Agent } from "@/lib/supabase";
import { TaskDetailModal } from "./TaskDetailModal";

const COLUMNS: { key: McTask["status"]; label: string; color: string }[] = [
  { key: "inbox", label: "INBOX", color: "rgba(255,255,255,0.3)" },
  { key: "in_progress", label: "IN PROGRESS", color: "#DA4E24" },
  { key: "review", label: "REVIEW", color: "#FFD60A" },
  { key: "done", label: "DONE", color: "#0098F3" },
];

function PriorityBadge({ priority }: { priority: McTask["priority"] }) {
  const styles: Record<string, string> = {
    P0: "bg-[rgba(255,69,58,0.12)] text-[#FF453A] border-[rgba(255,69,58,0.2)]",
    P1: "bg-[rgba(255,214,10,0.12)] text-[#FFD60A] border-[rgba(255,214,10,0.2)]",
    P2: "bg-[rgba(0,152,243,0.12)] text-[#0098F3] border-[rgba(0,152,243,0.2)]",
  };

  return (
    <span className={`shrink-0 text-[9px] font-heading font-bold px-1.5 py-0.5 rounded border ${styles[priority]}`}>
      {priority}
    </span>
  );
}

function TaskCard({
  task,
  onClick,
}: {
  task: McTask;
  onClick: () => void;
}) {
  return (
    <div
      className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-black p-2.5 hover:border-[rgba(255,255,255,0.15)] transition-colors cursor-pointer"
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      aria-label={`View details for ${task.title}`}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span className="text-xs text-white font-medium leading-tight line-clamp-2">
          {task.title}
        </span>
        <PriorityBadge priority={task.priority} />
      </div>
      {task.assignee && (
        <div className="flex items-center gap-1.5">
          <span className="font-heading text-[10px] text-[rgba(255,255,255,0.5)]">{task.assignee}</span>
        </div>
      )}
    </div>
  );
}

export function TaskBoard({
  tasks,
  agents,
  onDeleteTask,
}: {
  tasks: McTask[];
  agents: Agent[];
  onDeleteTask?: (taskId: string) => void;
}) {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const selectedTask = useMemo(
    () => tasks.find((task) => task.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  const handleTaskClick = (task: McTask) => {
    setSelectedTaskId(task.id);
  };

  const handleCloseModal = () => {
    setSelectedTaskId(null);
  };

  return (
    <>
      <div className="flex-1 flex flex-col rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] min-h-0 max-h-[400px]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
          <span className="font-heading text-xs text-[rgba(255,255,255,0.55)] uppercase tracking-wider">
            Task Board
          </span>
          <span className="font-heading text-[10px] text-[rgba(255,255,255,0.35)]">
            {tasks.length} tasks
          </span>
        </div>

        {/* Columns */}
        <div className="flex-1 overflow-y-auto p-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 h-full">
            {COLUMNS.map((col) => {
              const columnTasks = tasks.filter((t) => t.status === col.key);
              return (
                <div key={col.key} className="flex flex-col min-h-0">
                  {/* Column header */}
                  <div className="flex items-center gap-2 mb-2 px-1">
                    <div
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: col.color }}
                    />
                    <span className="font-heading text-[9px] text-[rgba(255,255,255,0.5)] tracking-wider">
                      {col.label}
                    </span>
                    <span className="font-heading text-[9px] text-[rgba(255,255,255,0.35)]">
                      {columnTasks.length}
                    </span>
                  </div>

                  {/* Tasks */}
                  <div className="space-y-2 flex-1 overflow-y-auto">
                    {columnTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onClick={() => handleTaskClick(task)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Task Detail Modal */}
      <TaskDetailModal
        task={selectedTask}
        agents={agents}
        onClose={handleCloseModal}
        onDelete={onDeleteTask ? (taskId) => { onDeleteTask(taskId); handleCloseModal(); } : undefined}
      />
    </>
  );
}
