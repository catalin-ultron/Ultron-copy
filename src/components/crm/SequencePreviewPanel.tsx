"use client";
import React, { useState } from "react";
import { X } from "lucide-react";

export interface SequenceStep {
  order: number;
  type: "email" | "wait";
  subject?: string;
  body?: string;
  delay_days?: number;
  send_via?: string;
}

export interface SequencePreviewData {
  id: string;
  name: string;
  status: string;
  steps: SequenceStep[];
  created_at?: string;
  enrolled_count?: number;
  open_rate?: number;
}

interface SequencePreviewPanelProps {
  open: boolean;
  sequence: SequencePreviewData | null;
  onClose: () => void;
}

function statusPillClass(status: string) {
  if (status === "active") return "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20";
  if (status === "paused") return "bg-yellow-500/15 text-yellow-400 border border-yellow-500/20";
  return "bg-white/[0.06] text-white/40 border border-white/[0.08]";
}

// Replace {{merge_tag}} placeholders with styled inline chip spans
function renderMergeTagChips(html: string): string {
  return html.replace(
    /\{\{\s*([a-zA-Z_][\w.]*)\s*\}\}/g,
    '<code class="bg-white/[0.06] rounded px-1.5 py-0.5 text-[10px] font-mono text-white/70">{{$1}}</code>'
  );
}

export default function SequencePreviewPanel({ open, sequence, onClose }: SequencePreviewPanelProps) {
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set());

  if (!open || !sequence) return null;

  function toggleStep(order: number) {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(order)) next.delete(order);
      else next.add(order);
      return next;
    });
  }

  const emailCount = sequence.steps.filter((s) => s.type === "email").length;
  const sorted = [...sequence.steps].sort((a, b) => a.order - b.order);

  return (
    <>
      <div
        className="fixed inset-0 z-40"
        style={{ right: 366 }}
        onClick={onClose}
      />
      <div
        className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-white/[0.10] bg-[#1a1a1a] shadow-2xl"
        style={{ right: 374, width: 360, top: 68, bottom: 200 }}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/[0.06] shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[13px] font-heading font-semibold text-white truncate max-w-[160px]">
              {sequence.name}
            </span>
            <span className={`text-[9px] font-heading uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0 ${statusPillClass(sequence.status)}`}>
              {sequence.status}
            </span>
          </div>
          <button
            className="w-7 h-7 rounded-lg hover:bg-white/[0.05] flex items-center justify-center shrink-0"
            onClick={onClose}
          >
            <X size={14} className="text-white/50" />
          </button>
        </div>

        {/* Stats */}
        <div className="px-4 py-2.5 border-b border-white/[0.06] shrink-0 flex items-center gap-1.5">
          <span className="text-[11px] text-white/50">{emailCount} emails</span>
          <span className="text-white/25">·</span>
          <span className="text-[11px] text-white/50">{sequence.enrolled_count || 0} enrolled</span>
          <span className="text-white/25">·</span>
          <span className="text-[11px] text-white/50">
            {sequence.open_rate ? `${sequence.open_rate}% open` : "no data"}
          </span>
        </div>

        {/* Steps */}
        <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">
          {sorted.map((step) => (
            <div key={step.order} className="border-b border-white/[0.04] last:border-0">
              <div
                className="flex items-start gap-2.5 px-4 py-3 hover:bg-white/[0.02] transition-colors cursor-pointer"
                onClick={() => toggleStep(step.order)}
              >
                <div className="w-5 h-5 rounded bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-[9px] font-heading font-bold shrink-0 mt-0.5">
                  {step.type === "wait" ? (
                    <span className="text-white/30 text-[7px]">W</span>
                  ) : (
                    <span className="text-white/50">{step.order}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  {step.type === "email" ? (
                    <>
                      <p className="text-[12px] font-body text-white/80 leading-snug truncate">
                        {step.subject || "No subject"}
                      </p>
                      <p className="text-[10px] text-white/35 mt-0.5">
                        {step.delay_days != null ? `Day ${step.delay_days}` : "Immediate"}
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-white/35">Wait {step.delay_days ?? 0} day(s)</p>
                  )}
                </div>
              </div>
              {expandedSteps.has(step.order) && step.body && (
                <div className="mx-3 mb-2 rounded-lg bg-white/[0.02] border border-white/[0.04] px-3 py-2.5 max-h-48 overflow-y-auto">
                  <div
                    className="text-[11px] text-white/60 font-body leading-relaxed prose-sequence"
                    dangerouslySetInnerHTML={{ __html: renderMergeTagChips(step.body) }}
                  />
                  {step.send_via && (
                    <p className="text-[10px] text-white/30 mt-2 pt-2 border-t border-white/[0.05]">via {step.send_via}</p>
                  )}
                </div>
              )}
            </div>
          ))}
          {sorted.length === 0 && (
            <p className="px-4 py-6 text-[11px] text-white/30 text-center">No steps defined</p>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/[0.06] shrink-0 flex flex-col gap-2">
          <button
            className="flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.10] border border-white/[0.08] text-[11px] font-heading font-semibold text-white/70 transition-colors"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("ultron:inject-to-chat", {
                  detail: { text: `Enroll leads in sequence: ${sequence.name}` },
                })
              )
            }
          >
            Enroll leads
          </button>
          <button
            className="flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.10] border border-white/[0.08] text-[11px] font-heading font-semibold text-white/70 transition-colors"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("ultron:inject-to-chat", {
                  detail: { text: `Edit sequence: ${sequence.name}` },
                })
              )
            }
          >
            Edit via chat →
          </button>
        </div>
      </div>
    </>
  );
}
