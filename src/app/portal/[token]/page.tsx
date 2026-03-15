"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Loader2, FileText, AlertTriangle, CheckCircle, XCircle,
  Clock, ExternalLink, Activity, Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import UsageBar from "@/components/UsageBar";
import type { PortalData, DeploymentOutput, DeploymentActivity } from "@/lib/supabase";

const statusStyles: Record<string, { label: string; dot: string; bg: string }> = {
  draft:    { label: "Draft",    dot: "bg-[rgba(255,255,255,0.3)]", bg: "border-[rgba(255,255,255,0.15)] bg-[rgba(255,255,255,0.04)]" },
  active:   { label: "Active",   dot: "bg-[#34C759]",               bg: "border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.06)]" },
  paused:   { label: "Paused",   dot: "bg-[#FFD60A]",               bg: "border-[rgba(255,214,10,0.3)] bg-[rgba(255,214,10,0.06)]" },
  depleted: { label: "Depleted", dot: "bg-[#FF453A]",               bg: "border-[rgba(255,69,58,0.3)] bg-[rgba(255,69,58,0.06)]" },
  archived: { label: "Archived", dot: "bg-[rgba(255,255,255,0.15)]", bg: "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]" },
};

const outputTypeBadge: Record<string, string> = {
  text: "bg-[rgba(0,152,243,0.1)] text-[#0098F3] border-[rgba(0,152,243,0.2)]",
  report: "bg-[rgba(175,82,222,0.1)] text-[#AF52DE] border-[rgba(175,82,222,0.2)]",
  email_draft: "bg-[rgba(255,214,10,0.1)] text-[#FFD60A] border-[rgba(255,214,10,0.2)]",
  spreadsheet: "bg-[rgba(52,199,89,0.1)] text-[#34C759] border-[rgba(52,199,89,0.2)]",
  file: "bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.1)]",
  other: "bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.1)]",
};

function formatPortalDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export default function PortalPage() {
  const params = useParams();
  const token = params.token as string;

  const [portal, setPortal] = useState<PortalData | null>(null);
  const [outputs, setOutputs] = useState<DeploymentOutput[]>([]);
  const [activity, setActivity] = useState<DeploymentActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [approving, setApproving] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/portal/${token}`).then((r) => r.json()),
      fetch(`/api/portal/${token}/outputs`).then((r) => r.json()),
      fetch(`/api/portal/${token}/activity`).then((r) => r.json()),
    ])
      .then(([portalRes, outputsRes, activityRes]) => {
        if (portalRes.error) {
          setNotFound(true);
          return;
        }
        setPortal(portalRes.portal);
        setOutputs(outputsRes.outputs || []);
        setActivity(activityRes.activity || []);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [token]);

  const handleApproval = async (outputId: string, action: "approved" | "rejected") => {
    setApproving(outputId);
    try {
      const res = await fetch(`/api/portal/${token}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ output_id: outputId, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setOutputs((prev) =>
        prev.map((o) =>
          o.id === outputId
            ? { ...o, approval_status: action, approved_by: "client", approved_at: new Date().toISOString() }
            : o
        )
      );
    } catch {
      // Silent fail — user can retry
    } finally {
      setApproving(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3)]" />
      </div>
    );
  }

  if (notFound || !portal) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-3">
          <Shield className="w-12 h-12 text-[rgba(255,255,255,0.1)] mx-auto" />
          <h1 className="text-lg font-heading font-semibold text-white">Portal Not Found</h1>
          <p className="text-sm text-[rgba(255,255,255,0.45)] max-w-sm">
            This link may have expired or been deactivated. Contact your provider for a new link.
          </p>
        </div>
      </div>
    );
  }

  const isDepleted = portal.credits_allocated > 0 && portal.credits_used >= portal.credits_allocated;
  const remaining = portal.credits_allocated > 0
    ? ((portal.credits_allocated - portal.credits_used) / portal.credits_allocated) * 100
    : 100;
  const isWarning = remaining <= portal.warning_threshold && remaining > 0;
  const showPayment = (isDepleted || isWarning) && portal.payment_link_url;

  const sty = statusStyles[portal.status] || statusStyles.draft;

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Header */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-heading font-bold text-white">
                {portal.client_name}
              </h1>
              {portal.client_company && (
                <p className="text-sm text-[rgba(255,255,255,0.45)] mt-0.5">
                  {portal.client_company}
                </p>
              )}
            </div>
            <div className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium capitalize", sty.bg)}>
              <div className={cn("w-1.5 h-1.5 rounded-full", sty.dot)} />
              {sty.label}
            </div>
          </div>
        </div>

        {/* Usage */}
        {portal.credits_allocated > 0 && (
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-heading font-semibold text-white">Usage</h2>
            <UsageBar
              used={portal.credits_used}
              allocated={portal.credits_allocated}
              warningThreshold={portal.warning_threshold}
              size="md"
            />
          </div>
        )}

        {/* Payment Banner */}
        {showPayment && (
          <div className={cn(
            "rounded-xl p-5 border flex items-center justify-between gap-4",
            isDepleted
              ? "border-[rgba(255,69,58,0.25)] bg-[rgba(255,69,58,0.06)]"
              : "border-[rgba(255,214,10,0.25)] bg-[rgba(255,214,10,0.06)]"
          )}>
            <div className="flex items-center gap-3">
              <AlertTriangle className={cn("w-5 h-5 flex-shrink-0", isDepleted ? "text-[#FF453A]" : "text-[#FFD60A]")} />
              <p className="text-sm text-[rgba(255,255,255,0.7)]">
                {isDepleted
                  ? "Your agent credits have been depleted."
                  : "Your agent credits are running low."}
              </p>
            </div>
            <a
              href={portal.payment_link_url!}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary flex items-center gap-2 px-4 py-2 text-sm flex-shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {portal.payment_link_label || "Pay"}
            </a>
          </div>
        )}

        {/* Outputs */}
        <div className="space-y-4">
          <h2 className="text-sm font-heading font-semibold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-[rgba(255,255,255,0.3)]" />
            Outputs
          </h2>

          {outputs.length === 0 ? (
            <div className="border border-[rgba(255,255,255,0.06)] rounded-xl py-12 text-center">
              <FileText className="w-10 h-10 text-[rgba(255,255,255,0.08)] mx-auto mb-3" />
              <p className="text-sm text-[rgba(255,255,255,0.35)]">No outputs yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {outputs.map((output) => {
                const badge = outputTypeBadge[output.output_type] || outputTypeBadge.other;
                return (
                  <div
                    key={output.id}
                    className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-white">{output.title}</h3>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className={cn("text-[10px] font-heading px-2 py-0.5 rounded-md border capitalize", badge)}>
                            {output.output_type.replace("_", " ")}
                          </span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.3)]">
                            {formatPortalDate(output.created_at)}
                          </span>
                        </div>
                      </div>

                      {/* Approval badges */}
                      {output.requires_approval && output.approval_status === "approved" && (
                        <div className="flex items-center gap-1 text-[10px] text-[#34C759] bg-[rgba(52,199,89,0.1)] border border-[rgba(52,199,89,0.2)] px-2 py-1 rounded-md flex-shrink-0">
                          <CheckCircle className="w-3 h-3" />
                          Approved
                        </div>
                      )}
                      {output.requires_approval && output.approval_status === "rejected" && (
                        <div className="flex items-center gap-1 text-[10px] text-[#FF453A] bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] px-2 py-1 rounded-md flex-shrink-0">
                          <XCircle className="w-3 h-3" />
                          Rejected
                        </div>
                      )}
                    </div>

                    {output.body && (
                      <div className="text-sm text-[rgba(255,255,255,0.6)] whitespace-pre-wrap leading-relaxed bg-[rgba(255,255,255,0.02)] rounded-lg p-3 border border-[rgba(255,255,255,0.04)]">
                        {output.body.length > 500 ? output.body.slice(0, 500) + "..." : output.body}
                      </div>
                    )}

                    {output.file_url && (
                      <a
                        href={output.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        View file
                      </a>
                    )}

                    {/* Approve / Reject buttons */}
                    {output.requires_approval && output.approval_status === "pending" && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleApproval(output.id, "approved")}
                          disabled={approving === output.id}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.08)] text-[#34C759] hover:bg-[rgba(52,199,89,0.15)] transition-colors disabled:opacity-50"
                        >
                          {approving === output.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <CheckCircle className="w-3 h-3" />
                          )}
                          Approve
                        </button>
                        <button
                          onClick={() => handleApproval(output.id, "rejected")}
                          disabled={approving === output.id}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[rgba(255,69,58,0.3)] bg-[rgba(255,69,58,0.08)] text-[#FF453A] hover:bg-[rgba(255,69,58,0.15)] transition-colors disabled:opacity-50"
                        >
                          <XCircle className="w-3 h-3" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Activity */}
        <div className="space-y-4">
          <h2 className="text-sm font-heading font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-[rgba(255,255,255,0.3)]" />
            Recent Activity
          </h2>

          {activity.length === 0 ? (
            <div className="border border-[rgba(255,255,255,0.06)] rounded-xl py-12 text-center">
              <Activity className="w-10 h-10 text-[rgba(255,255,255,0.08)] mx-auto mb-3" />
              <p className="text-sm text-[rgba(255,255,255,0.35)]">No activity yet</p>
            </div>
          ) : (
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl divide-y divide-[rgba(255,255,255,0.06)]">
              {activity.map((item) => (
                <div key={item.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm text-[rgba(255,255,255,0.7)]">{item.action}</div>
                    {item.detail && (
                      <div className="text-xs text-[rgba(255,255,255,0.35)] mt-0.5 truncate">{item.detail}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <Clock className="w-3 h-3 text-[rgba(255,255,255,0.15)]" />
                    <span className="text-[10px] text-[rgba(255,255,255,0.3)]">
                      {formatPortalDate(item.created_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 text-center">
        <a
          href="https://51ultron.com"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] text-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.4)] transition-colors"
        >
          Powered by Ultron
        </a>
      </footer>
    </div>
  );
}
