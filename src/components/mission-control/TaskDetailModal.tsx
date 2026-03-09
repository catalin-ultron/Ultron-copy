"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X, Copy, Trash2 } from "lucide-react";
import type { McTask, Agent } from "@/lib/supabase";
import { formatRelativeTime } from "@/lib/utils";
import MarkdownContent from "@/components/MarkdownContent";

const STATUS_COLORS: Record<McTask["status"], { bg: string; text: string; border: string }> = {
  inbox: { bg: "rgba(255,255,255,0.06)", text: "rgba(255,255,255,0.5)", border: "rgba(255,255,255,0.1)" },
  in_progress: { bg: "rgba(218,78,36,0.12)", text: "#DA4E24", border: "rgba(218,78,36,0.2)" },
  review: { bg: "rgba(255,214,10,0.12)", text: "#FFD60A", border: "rgba(255,214,10,0.2)" },
  done: { bg: "rgba(0,152,243,0.12)", text: "#0098F3", border: "rgba(0,152,243,0.2)" },
  blocked: { bg: "rgba(255,69,58,0.12)", text: "#FF453A", border: "rgba(255,69,58,0.2)" },
};

const STATUS_LABELS: Record<McTask["status"], string> = {
  inbox: "INBOX",
  in_progress: "IN PROGRESS",
  review: "REVIEW",
  done: "DONE",
  blocked: "BLOCKED",
};

function formatTimestamp(ts: string): string {
  return new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function linkifyText(text: string): ReactNode[] {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match;

  while ((match = urlRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    parts.push(
      <a
        key={match.index}
        href={match[0]}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#DA4E24] hover:text-[#E8622C] underline transition-colors"
      >
        {match[0]}
      </a>
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return parts.length > 0 ? parts : [text];
}

interface TaskDetailModalProps {
  task: McTask | null;
  agents: Agent[];
  onClose: () => void;
  onDelete?: (taskId: string) => void;
}

export function TaskDetailModal({ task, agents, onClose, onDelete }: TaskDetailModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  void agents; // agents available for future use

  useEffect(() => {
    if (!task) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [task, onClose]);

  useEffect(() => {
    if (!task || !modalRef.current) return;

    const modal = modalRef.current;
    const focusableElements = modal.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    closeButtonRef.current?.focus();

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };

    modal.addEventListener("keydown", handleTab);
    return () => modal.removeEventListener("keydown", handleTab);
  }, [task]);

  const copyTaskJSON = async () => {
    if (!task) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(task, null, 2));
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  if (!task) return null;

  const statusColor = STATUS_COLORS[task.status];
  const priorityStyles: Record<string, string> = {
    P0: "bg-[rgba(255,69,58,0.12)] text-[#FF453A] border-[rgba(255,69,58,0.2)]",
    P1: "bg-[rgba(255,214,10,0.12)] text-[#FFD60A] border-[rgba(255,214,10,0.2)]",
    P2: "bg-[rgba(0,152,243,0.12)] text-[#0098F3] border-[rgba(0,152,243,0.2)]",
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
        onClick={onClose}
        aria-hidden="true"
        style={{ animation: "fadeIn 0.2s ease-out" }}
      />

      {/* Modal */}
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-2xl max-h-[90vh] overflow-hidden"
        style={{ animation: "scaleIn 0.2s ease-out" }}
      >
        <div className="bg-[#0A0A0A] border border-[rgba(255,255,255,0.12)] rounded-xl shadow-2xl flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[rgba(255,255,255,0.08)]">
            <div className="flex-1 min-w-0">
              <h2
                id="task-modal-title"
                className="text-lg font-heading font-medium text-white mb-3 leading-tight"
              >
                {task.title}
              </h2>

              {/* Badges */}
              <div className="flex flex-wrap gap-2">
                <div
                  className="px-2.5 py-1 rounded font-heading text-[10px] font-bold uppercase tracking-wide border"
                  style={{
                    background: statusColor.bg,
                    color: statusColor.text,
                    borderColor: statusColor.border,
                  }}
                >
                  {STATUS_LABELS[task.status]}
                </div>

                <div className={`px-2.5 py-1 rounded font-heading text-[10px] font-bold border ${priorityStyles[task.priority]}`}>
                  {task.priority}
                </div>

                {task.assignee && (
                  <div className="px-2.5 py-1 rounded font-heading text-[10px] font-medium bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.5)] border border-[rgba(255,255,255,0.08)]">
                    {task.assignee}
                  </div>
                )}
              </div>
            </div>

            <button
              ref={closeButtonRef}
              onClick={onClose}
              className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {/* Timestamps */}
            <div className="flex gap-6 text-xs">
              <div>
                <span className="font-heading text-[rgba(255,255,255,0.3)] uppercase tracking-wide">Created</span>
                <p className="text-[rgba(255,255,255,0.5)] mt-1">{formatTimestamp(task.created_at)}</p>
              </div>
              {task.updated_at !== task.created_at && (
                <div>
                  <span className="font-heading text-[rgba(255,255,255,0.3)] uppercase tracking-wide">Updated</span>
                  <p className="text-[rgba(255,255,255,0.5)] mt-1">{formatTimestamp(task.updated_at)}</p>
                </div>
              )}
              {task.status === "done" && (
                <div>
                  <span className="font-heading text-[rgba(255,255,255,0.3)] uppercase tracking-wide">Completed</span>
                  <p className="text-[rgba(255,255,255,0.5)] mt-1">{formatRelativeTime(task.updated_at)}</p>
                </div>
              )}
            </div>

            {/* Description */}
            <div>
              <h3 className="font-heading text-[10px] text-[rgba(255,255,255,0.3)] uppercase tracking-wider mb-2">
                Description
              </h3>
              <div className="text-sm text-white leading-relaxed">
                <MarkdownContent content={task.description} />
              </div>
            </div>

            {/* Task ID */}
            <div>
              <h3 className="font-heading text-[10px] text-[rgba(255,255,255,0.3)] uppercase tracking-wider mb-2">
                Task ID
              </h3>
              <code className="text-xs text-[rgba(255,255,255,0.4)] font-mono bg-black px-2 py-1 rounded border border-[rgba(255,255,255,0.08)]">
                {task.id}
              </code>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[rgba(255,255,255,0.08)] bg-black">
            <div className="flex items-center gap-2">
              <button
                onClick={copyTaskJSON}
                className="btn-secondary flex items-center gap-2 text-xs"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy JSON
              </button>

              {onDelete && (
                <button
                  onClick={() => onDelete(task.id)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg font-heading text-xs text-[#FF453A] bg-[rgba(255,69,58,0.08)] hover:bg-[rgba(255,69,58,0.15)] border border-[rgba(255,69,58,0.15)] hover:border-[rgba(255,69,58,0.25)] transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>

            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-heading text-xs text-white bg-[rgba(218,78,36,0.1)] hover:bg-[rgba(218,78,36,0.2)] border border-[rgba(218,78,36,0.2)] hover:border-[rgba(218,78,36,0.3)] transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: translate(-50%, -50%) scale(0.95); }
          to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
      `}</style>
    </>
  );
}
