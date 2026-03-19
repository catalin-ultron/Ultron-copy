"use client";

import { useState, useMemo } from "react";
import {
  CheckCircle, XCircle, Loader2, Trash2, Eye, EyeOff,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import MarkdownContent from "@/components/MarkdownContent";
import CanvasBlock from "@/components/canvas/CanvasBlock";
import type { DeploymentOutput } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Canvas block detection – try to parse body as structured canvas output
// ---------------------------------------------------------------------------

interface CanvasBlockData {
  type: string;
  title?: string;
  data: Record<string, unknown>;
}

function parseCanvasBlocks(body: string): CanvasBlockData[] | null {
  try {
    const parsed = JSON.parse(body);

    // Single block: { type: "score_card", data: { ... } }
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      typeof parsed.type === "string" &&
      parsed.data &&
      typeof parsed.data === "object"
    ) {
      return [parsed as CanvasBlockData];
    }

    // Composite: [{ type: "score_card", data: { ... } }, ...]
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.every(
        (b: unknown) =>
          b &&
          typeof b === "object" &&
          typeof (b as Record<string, unknown>).type === "string" &&
          (b as Record<string, unknown>).data &&
          typeof (b as Record<string, unknown>).data === "object",
      )
    ) {
      return parsed as CanvasBlockData[];
    }
  } catch {
    // Not JSON – fall through to markdown rendering
  }
  return null;
}

const typeBadge: Record<string, string> = {
  text: "bg-[rgba(0,152,243,0.1)] text-[#0098F3] border-[rgba(0,152,243,0.2)]",
  report: "bg-[rgba(175,82,222,0.1)] text-[#AF52DE] border-[rgba(175,82,222,0.2)]",
  email_draft: "bg-[rgba(255,214,10,0.1)] text-[#FFD60A] border-[rgba(255,214,10,0.2)]",
  spreadsheet: "bg-[rgba(52,199,89,0.1)] text-[#34C759] border-[rgba(52,199,89,0.2)]",
  file: "bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.1)]",
  other: "bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.1)]",
};

const approvalBadge: Record<string, { class: string; label: string }> = {
  approved: { class: "text-[#34C759] bg-[rgba(52,199,89,0.1)] border-[rgba(52,199,89,0.2)]", label: "Approved" },
  rejected: { class: "text-[#FF453A] bg-[rgba(255,69,58,0.1)] border-[rgba(255,69,58,0.2)]", label: "Rejected" },
  pending:  { class: "text-[#FFD60A] bg-[rgba(255,214,10,0.1)] border-[rgba(255,214,10,0.2)]", label: "Pending" },
};

// ---------------------------------------------------------------------------
// Body renderer – canvas blocks vs markdown fallback
// ---------------------------------------------------------------------------

function OutputBody({
  body,
  expanded,
  onToggle,
}: {
  body: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const blocks = useMemo(() => parseCanvasBlocks(body), [body]);

  // Structured canvas output
  if (blocks) {
    return (
      <div className="space-y-4">
        {blocks.map((block, i) => (
          <div key={i}>
            {block.title && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/40 mb-2">
                {block.title}
              </p>
            )}
            <CanvasBlock
              type={block.type}
              data={block.data as Record<string, unknown>}
            />
          </div>
        ))}
      </div>
    );
  }

  // Markdown fallback
  return (
    <div className="space-y-2">
      <div className={cn(
        "text-sm text-[rgba(255,255,255,0.7)] leading-relaxed bg-[rgba(255,255,255,0.03)] rounded-lg p-4 border border-[rgba(255,255,255,0.06)]",
        !expanded && body.length > 300 && "max-h-[120px] overflow-hidden relative"
      )}>
        <MarkdownContent content={expanded ? body : (body.length > 300 ? body.slice(0, 300) + "..." : body)} />
        {!expanded && body.length > 300 && (
          <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-[#0a0a0a] to-transparent" />
        )}
      </div>
      {body.length > 300 && (
        <button
          onClick={onToggle}
          className="text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors font-medium"
        >
          {expanded ? "Show less" : "Show full output"}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// OutputCard
// ---------------------------------------------------------------------------

interface OutputCardProps {
  output: DeploymentOutput;
  clientName?: string;
  showDeployment?: boolean;
  onApprove?: (id: string) => void;
  onReject?: (id: string, note: string) => void;
  onToggleVisibility?: (id: string, visible: boolean) => void;
  onDelete?: (id: string) => void;
  approving?: string | null;
}

export default function OutputCard({
  output,
  clientName,
  showDeployment,
  onApprove,
  onReject,
  onToggleVisibility,
  onDelete,
  approving,
}: OutputCardProps) {
  const [rejectNote, setRejectNote] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const badge = typeBadge[output.output_type] || typeBadge.other;
  const isPending = output.requires_approval && output.approval_status === "pending";
  const approval = output.requires_approval && output.approval_status !== "none"
    ? approvalBadge[output.approval_status]
    : null;

  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium text-white">{output.title}</h3>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className={cn("text-[10px] font-heading px-2 py-0.5 rounded-md border capitalize", badge)}>
              {output.output_type.replace("_", " ")}
            </span>
            {showDeployment && clientName && (
              <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                {clientName}
              </span>
            )}
            <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
              {formatDate(output.created_at)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {approval && !isPending && (
            <div className={cn("flex items-center gap-1 text-[10px] font-heading px-2 py-1 rounded-md border", approval.class)}>
              {output.approval_status === "approved" ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
              {approval.label}
            </div>
          )}

          {onToggleVisibility && (
            <button
              onClick={() => onToggleVisibility(output.id, !output.client_visible)}
              className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.3)] hover:text-white transition-colors"
              title={output.client_visible ? "Visible to client" : "Hidden from client"}
            >
              {output.client_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          )}

          {onDelete && (
            <button
              onClick={async () => {
                setDeleting(true);
                await onDelete(output.id);
                setDeleting(false);
              }}
              disabled={deleting}
              className="p-1.5 rounded-lg hover:bg-[rgba(255,69,58,0.1)] text-[rgba(255,255,255,0.2)] hover:text-[#FF453A] transition-colors disabled:opacity-50"
              title="Delete output"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {output.body && (
        <OutputBody body={output.body} expanded={expanded} onToggle={() => setExpanded(!expanded)} />
      )}

      {/* Approve / Reject buttons */}
      {isPending && onApprove && onReject && (
        <div className="space-y-2 pt-1">
          {showRejectInput && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Rejection reason (optional)"
                className="input-field text-xs flex-1"
              />
              <button
                onClick={() => {
                  onReject(output.id, rejectNote);
                  setShowRejectInput(false);
                  setRejectNote("");
                }}
                disabled={approving === output.id}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[rgba(255,69,58,0.3)] bg-[rgba(255,69,58,0.08)] text-[#FF453A] hover:bg-[rgba(255,69,58,0.15)] transition-colors disabled:opacity-50"
              >
                Confirm
              </button>
              <button
                onClick={() => { setShowRejectInput(false); setRejectNote(""); }}
                className="text-xs text-[rgba(255,255,255,0.4)] hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}
          {!showRejectInput && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onApprove(output.id)}
                disabled={approving === output.id}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.08)] text-[#34C759] hover:bg-[rgba(52,199,89,0.15)] transition-colors disabled:opacity-50"
              >
                {approving === output.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                Approve
              </button>
              <button
                onClick={() => setShowRejectInput(true)}
                disabled={approving === output.id}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[rgba(255,69,58,0.3)] bg-[rgba(255,69,58,0.08)] text-[#FF453A] hover:bg-[rgba(255,69,58,0.15)] transition-colors disabled:opacity-50"
              >
                <XCircle className="w-3 h-3" />
                Reject
              </button>
            </div>
          )}
        </div>
      )}

      {output.approval_note && (
        <p className="text-[11px] text-[rgba(255,255,255,0.35)] italic">
          Note: {output.approval_note}
        </p>
      )}
    </div>
  );
}
