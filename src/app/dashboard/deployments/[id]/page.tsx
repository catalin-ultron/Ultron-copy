"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Loader2, Save, Building2, Mail, User as UserIcon,
  LayoutTemplate, CreditCard, ExternalLink, Link2, Copy, RefreshCw, Check,
  FileText, Activity, Play,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import UsageBar from "@/components/UsageBar";
import OutputCard from "@/components/OutputCard";
import OutputForm from "@/components/OutputForm";
import type { DeploymentWithBlueprint, DeploymentOutput, DeploymentActivity, DeploymentRun } from "@/lib/supabase";

const STATUS_FLOW: DeploymentWithBlueprint["status"][] = [
  "draft", "active", "paused", "archived",
];

const statusStyles: Record<string, { dot: string; bg: string }> = {
  draft:    { dot: "bg-[rgba(255,255,255,0.3)]", bg: "border-[rgba(255,255,255,0.15)] bg-[rgba(255,255,255,0.04)]" },
  active:   { dot: "bg-[#34C759]",               bg: "border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.06)]" },
  paused:   { dot: "bg-[#FFD60A]",               bg: "border-[rgba(255,214,10,0.3)] bg-[rgba(255,214,10,0.06)]" },
  depleted: { dot: "bg-[#FF453A]",               bg: "border-[rgba(255,69,58,0.3)] bg-[rgba(255,69,58,0.06)]" },
  archived: { dot: "bg-[rgba(255,255,255,0.15)]", bg: "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]" },
};

export default function DeploymentDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [deployment, setDeployment] = useState<DeploymentWithBlueprint | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Editable fields
  const [status, setStatus] = useState<DeploymentWithBlueprint["status"]>("draft");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [creditsAllocated, setCreditsAllocated] = useState(0);
  const [warningThreshold, setWarningThreshold] = useState(20);
  const [paymentLinkUrl, setPaymentLinkUrl] = useState("");
  const [paymentLinkLabel, setPaymentLinkLabel] = useState("");
  const [variableOverrides, setVariableOverrides] = useState<Record<string, string>>({});

  // Share link state
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareActive, setShareActive] = useState(false);
  const [shareGenerating, setShareGenerating] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Outputs + Activity state
  const [outputs, setOutputs] = useState<DeploymentOutput[]>([]);
  const [activityLog, setActivityLog] = useState<DeploymentActivity[]>([]);
  const [outputsLoaded, setOutputsLoaded] = useState(false);
  const [approving, setApproving] = useState<string | null>(null);

  // Runs state
  const [runs, setRuns] = useState<DeploymentRun[]>([]);
  const [runTriggering, setRunTriggering] = useState(false);
  const [runPrompt, setRunPrompt] = useState("");

  useEffect(() => {
    fetch(`/api/deployments/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        const d = data.deployment as DeploymentWithBlueprint;
        setDeployment(d);
        setStatus(d.status);
        setClientName(d.client_name);
        setClientEmail(d.client_email || "");
        setClientCompany(d.client_company || "");
        setCreditsAllocated(d.credits_allocated);
        setWarningThreshold(d.warning_threshold);
        setPaymentLinkUrl(d.payment_link_url || "");
        setPaymentLinkLabel(d.payment_link_label || "");
        setVariableOverrides(d.variable_overrides || {});
        setShareToken(d.share_token || null);
        setShareActive(d.share_token_active || false);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  // Load outputs + activity once deployment is loaded
  const loadOutputs = () => {
    fetch(`/api/deployments/${id}/outputs`)
      .then((r) => r.json())
      .then((data) => { if (!data.error) setOutputs(data.outputs || []); })
      .catch(() => {})
      .finally(() => setOutputsLoaded(true));
  };

  const loadActivity = () => {
    fetch(`/api/deployments/${id}/activity`)
      .then((r) => r.json())
      .then((data) => { if (!data.error) setActivityLog(data.activity || []); })
      .catch(() => {});
  };

  const loadRuns = () => {
    fetch(`/api/deployments/${id}/runs`)
      .then((r) => r.json())
      .then((data) => { if (!data.error) setRuns(data.runs || []); })
      .catch(() => {});
  };

  useEffect(() => {
    if (!deployment) return;
    loadOutputs();
    loadActivity();
    loadRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deployment?.id]);

  // Poll runs every 10s if any are queued/running
  useEffect(() => {
    const hasActive = runs.some((r) => r.status === "queued" || r.status === "running");
    if (!hasActive) return;
    const interval = setInterval(() => {
      loadRuns();
      loadActivity();
    }, 10000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs]);

  const handleTriggerRun = async () => {
    setRunTriggering(true);
    setError("");
    try {
      const res = await fetch(`/api/deployments/${id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_prompt: runPrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to trigger run");
      setRunPrompt("");
      loadRuns();
      loadActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to trigger run");
    } finally {
      setRunTriggering(false);
    }
  };

  const handleOutputApprove = async (outputId: string) => {
    setApproving(outputId);
    try {
      const res = await fetch(`/api/approvals/${outputId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approved" }),
      });
      if (res.ok) {
        loadOutputs();
        loadActivity();
      }
    } finally {
      setApproving(null);
    }
  };

  const handleOutputReject = async (outputId: string, note: string) => {
    setApproving(outputId);
    try {
      const res = await fetch(`/api/approvals/${outputId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rejected", note }),
      });
      if (res.ok) {
        loadOutputs();
        loadActivity();
      }
    } finally {
      setApproving(null);
    }
  };

  const handleToggleVisibility = async (outputId: string, visible: boolean) => {
    const res = await fetch(`/api/deployments/${id}/outputs/${outputId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_visible: visible }),
    });
    if (res.ok) loadOutputs();
  };

  const handleDeleteOutput = async (outputId: string) => {
    const res = await fetch(`/api/deployments/${id}/outputs/${outputId}`, {
      method: "DELETE",
    });
    if (res.ok) loadOutputs();
  };

  const handleSave = async () => {
    if (!clientName.trim()) {
      setError("Client name is required");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch(`/api/deployments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          blueprint_id: deployment?.blueprint_id || null,
          client_name: clientName.trim(),
          client_email: clientEmail.trim() || null,
          client_company: clientCompany.trim() || null,
          credits_allocated: creditsAllocated,
          warning_threshold: warningThreshold,
          payment_link_url: paymentLinkUrl.trim() || null,
          payment_link_label: paymentLinkLabel.trim() || "Pay",
          variable_overrides: variableOverrides,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");

      setDeployment((prev) => prev ? { ...prev, ...data.deployment, blueprint: prev.blueprint } : prev);
      setSuccess("Changes saved");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateShare = async () => {
    setShareGenerating(true);
    try {
      const res = await fetch(`/api/deployments/${id}/share`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate");
      setShareToken(data.token);
      setShareActive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate share link");
    } finally {
      setShareGenerating(false);
    }
  };

  const handleToggleShare = async () => {
    try {
      const res = await fetch(`/api/deployments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ share_token_active: !shareActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setShareActive(!shareActive);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle share link");
    }
  };

  const shareUrl = shareToken ? `https://app.51ultron.com/portal/${shareToken}` : null;

  const handleCopyShare = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="p-6 lg:p-8 flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3)]" />
      </div>
    );
  }

  if (error && !deployment) {
    return (
      <div className="p-6 lg:p-8 space-y-4">
        <Link
          href="/dashboard/agents"
          className="inline-flex items-center gap-2 text-sm text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Link>
        <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
          {error}
        </div>
      </div>
    );
  }

  if (!deployment) return null;

  const variableKeys = Object.keys(variableOverrides);
  const sty = statusStyles[status] || statusStyles.draft;
  const isDraft = deployment.status === "draft";
  const clientLocked = !isDraft;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/agents"
            className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-heading font-bold text-white">
              {deployment.client_name}
            </h1>
            <p className="text-sm text-[rgba(255,255,255,0.45)] mt-0.5">
              Deployment details
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {success && (
            <span className="text-xs text-[#34C759] font-heading animate-pulse">
              {success}
            </span>
          )}
          <button
            onClick={handleTriggerRun}
            disabled={runTriggering || !["draft", "active"].includes(status)}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 text-sm rounded-xl border font-medium transition-all",
              ["draft", "active"].includes(status)
                ? "border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.08)] text-[#34C759] hover:bg-[rgba(52,199,89,0.15)]"
                : "border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.25)] cursor-not-allowed"
            )}
          >
            {runTriggering ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Run Agent
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Changes
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column — main fields */}
        <div className="lg:col-span-2 space-y-6">
          {/* Status */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-heading font-semibold text-white">Status</h2>
            <div className="flex flex-wrap gap-2">
              {STATUS_FLOW.map((s) => {
                const st = statusStyles[s] || statusStyles.draft;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium capitalize border transition-all",
                      status === s
                        ? st.bg + " text-white"
                        : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.15)]"
                    )}
                  >
                    <div className={cn("w-1.5 h-1.5 rounded-full", st.dot)} />
                    {s}
                  </button>
                );
              })}
            </div>
            {deployment.status === "depleted" && (
              <p className="text-xs text-[#FF453A]">
                Depleted on {deployment.depleted_at ? formatDate(deployment.depleted_at) : "—"}
              </p>
            )}
          </div>

          {/* Client Info */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-heading font-semibold text-white flex items-center gap-2">
                <UserIcon className="w-4 h-4 text-[rgba(255,255,255,0.4)]" />
                Client Info
              </h2>
              {clientLocked && (
                <span className="text-[10px] text-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.04)] px-2 py-0.5 rounded-md">
                  Locked
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Name *</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  disabled={clientLocked}
                  className={cn("input-field text-sm", clientLocked && "opacity-60 cursor-not-allowed")}
                />
              </div>
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Company</label>
                <input
                  type="text"
                  value={clientCompany}
                  onChange={(e) => setClientCompany(e.target.value)}
                  disabled={clientLocked}
                  className={cn("input-field text-sm", clientLocked && "opacity-60 cursor-not-allowed")}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5 flex items-center gap-1">
                <Mail className="w-3 h-3" /> Email
              </label>
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                disabled={clientLocked}
                placeholder="client@example.com"
                className={cn("input-field text-sm", clientLocked && "opacity-60 cursor-not-allowed")}
              />
            </div>
          </div>

          {/* Variable Overrides */}
          {variableKeys.length > 0 && (
            <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-heading font-semibold text-white">Variable Overrides</h2>
              <p className="text-xs text-[rgba(255,255,255,0.4)] -mt-2">
                Client-specific values for blueprint variables
              </p>
              {variableKeys.map((key) => (
                <div key={key}>
                  <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5 font-mono">
                    {key}
                  </label>
                  <input
                    type="text"
                    value={variableOverrides[key] || ""}
                    onChange={(e) =>
                      setVariableOverrides({ ...variableOverrides, [key]: e.target.value })
                    }
                    className="input-field text-sm"
                  />
                </div>
              ))}
            </div>
          )}
          {/* Task for this run */}
          {["draft", "active"].includes(status) && (
            <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-heading font-semibold text-white flex items-center gap-2">
                <Play className="w-4 h-4 text-[rgba(255,255,255,0.3)]" />
                Task for this run
              </h2>
              <textarea
                value={runPrompt}
                onChange={(e) => setRunPrompt(e.target.value)}
                placeholder="What should the agent do? e.g. Research 5 HR SaaS companies that raised Series A in the last 6 months"
                className="input-field text-sm h-24 resize-none w-full"
              />
              <button
                onClick={handleTriggerRun}
                disabled={runTriggering}
                className={cn(
                  "flex items-center gap-2 px-4 py-2.5 text-sm rounded-xl border font-medium transition-all",
                  "border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.08)] text-[#34C759] hover:bg-[rgba(52,199,89,0.15)]"
                )}
              >
                {runTriggering ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Run Agent
              </button>
            </div>
          )}

          {/* Runs */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-heading font-semibold text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-[rgba(255,255,255,0.4)]" />
              Runs
              {runs.length > 0 && (
                <span className="text-[10px] text-[rgba(255,255,255,0.35)] font-normal ml-1">({runs.length})</span>
              )}
            </h2>

            {runs.length === 0 ? (
              <p className="text-xs text-[rgba(255,255,255,0.35)] text-center py-6">No runs yet</p>
            ) : (
              <div className="space-y-2">
                {runs.map((run) => {
                  const runStatusStyles: Record<string, { dot: string; text: string; bg: string }> = {
                    queued:    { dot: "bg-[rgba(255,255,255,0.35)]", text: "text-[rgba(255,255,255,0.6)]", bg: "border-[rgba(255,255,255,0.06)]" },
                    running:   { dot: "bg-[#0098F3] animate-pulse", text: "text-[#0098F3]", bg: "border-[rgba(0,152,243,0.15)] bg-[rgba(0,152,243,0.03)]" },
                    completed: { dot: "bg-[#34C759]", text: "text-[#34C759]", bg: "border-[rgba(52,199,89,0.15)] bg-[rgba(52,199,89,0.03)]" },
                    failed:    { dot: "bg-[#FF453A]", text: "text-[#FF453A]", bg: "border-[rgba(255,69,58,0.15)] bg-[rgba(255,69,58,0.03)]" },
                  };
                  const rs = runStatusStyles[run.status] || runStatusStyles.queued;
                  return (
                    <div key={run.id} className={cn("rounded-lg border p-3.5 transition-all", rs.bg)}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <div className={cn("w-2 h-2 rounded-full flex-shrink-0 mt-1", rs.dot)} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={cn("text-xs font-medium capitalize", rs.text)}>
                                {run.status}
                              </span>
                              {run.credits_used > 0 && (
                                <span className="text-[10px] text-[rgba(255,255,255,0.35)] bg-[rgba(255,255,255,0.04)] px-1.5 py-0.5 rounded">
                                  {run.credits_used} credit{run.credits_used !== 1 ? "s" : ""}
                                </span>
                              )}
                            </div>
                            {run.run_prompt && (
                              <p className="text-[11px] text-[rgba(255,255,255,0.5)] mt-1 line-clamp-2">{run.run_prompt}</p>
                            )}
                            {run.error && (
                              <p className="text-[11px] text-[#FF453A] mt-1 line-clamp-2">{run.error}</p>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] text-[rgba(255,255,255,0.3)] flex-shrink-0 whitespace-nowrap">
                          {formatDate(run.created_at)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Outputs */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-heading font-semibold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-[rgba(255,255,255,0.4)]" />
              Outputs
              {outputs.length > 0 && (
                <span className="text-[10px] text-[rgba(255,255,255,0.35)] font-normal">({outputs.length})</span>
              )}
            </h2>

            <OutputForm deploymentId={id} onCreated={() => { loadOutputs(); loadActivity(); }} />

            {outputsLoaded && outputs.length === 0 && (
              <p className="text-xs text-[rgba(255,255,255,0.35)] text-center py-4">No outputs yet</p>
            )}

            {outputs.map((output) => (
              <OutputCard
                key={output.id}
                output={output}
                onApprove={handleOutputApprove}
                onReject={handleOutputReject}
                onToggleVisibility={handleToggleVisibility}
                onDelete={handleDeleteOutput}
                approving={approving}
              />
            ))}
          </div>

          {/* Activity Log */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-heading font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[rgba(255,255,255,0.4)]" />
              Activity
            </h2>

            {activityLog.length === 0 ? (
              <p className="text-xs text-[rgba(255,255,255,0.35)] text-center py-6">No activity yet</p>
            ) : (
              <div className="space-y-1.5">
                {activityLog.map((item) => {
                  const actorStyles: Record<string, { color: string; bg: string }> = {
                    operator: { color: "text-[#0098F3]", bg: "bg-[rgba(0,152,243,0.08)]" },
                    agent:    { color: "text-[#AF52DE]", bg: "bg-[rgba(175,82,222,0.08)]" },
                    client:   { color: "text-[#34C759]", bg: "bg-[rgba(52,199,89,0.08)]" },
                    system:   { color: "text-[rgba(255,255,255,0.5)]", bg: "bg-[rgba(255,255,255,0.03)]" },
                  };
                  const as = actorStyles[item.actor_type] || actorStyles.system;
                  return (
                    <div key={item.id} className="flex items-start gap-3 py-2.5 px-3 rounded-lg hover:bg-[rgba(255,255,255,0.02)] transition-colors">
                      <div className={cn("w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 text-[9px] font-bold uppercase", as.bg, as.color)}>
                        {item.actor_type[0]}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[rgba(255,255,255,0.8)] font-medium">{item.action}</span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.25)]">{formatDate(item.created_at)}</span>
                        </div>
                        {item.detail && (
                          <p className="text-[11px] text-[rgba(255,255,255,0.4)] mt-0.5 line-clamp-2">{item.detail}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right column — sidebar info */}
        <div className="space-y-6">
          {/* Linked Blueprint */}
          {deployment.blueprint && (
            <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-heading text-[rgba(255,255,255,0.5)] uppercase">Blueprint</h3>
              <Link
                href={`/dashboard/blueprints/${deployment.blueprint.id}`}
                className="flex items-center gap-3 p-3 rounded-lg border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] transition-all group"
              >
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center border flex-shrink-0"
                  style={{
                    backgroundColor: deployment.blueprint.color ? `${deployment.blueprint.color}15` : "rgba(218,78,36,0.1)",
                    borderColor: deployment.blueprint.color ? `${deployment.blueprint.color}30` : "rgba(218,78,36,0.2)",
                  }}
                >
                  <LayoutTemplate
                    className="w-4 h-4"
                    style={{ color: deployment.blueprint.color || "#DA4E24" }}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm text-white font-medium truncate group-hover:text-[#DA4E24] transition-colors">
                    {deployment.blueprint.name}
                  </div>
                  {deployment.blueprint.mission && (
                    <div className="text-[11px] text-[rgba(255,255,255,0.35)] truncate mt-0.5">
                      {deployment.blueprint.mission}
                    </div>
                  )}
                </div>
              </Link>
            </div>
          )}

          {/* Current Status badge */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-heading text-[rgba(255,255,255,0.5)] uppercase">Current Status</h3>
            <div className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium capitalize", sty.bg)}>
              <div className={cn("w-2 h-2 rounded-full", sty.dot)} />
              {status}
            </div>
          </div>

          {/* Share Link */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-heading text-[rgba(255,255,255,0.5)] uppercase flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              Client Portal
            </h3>

            {!shareToken ? (
              <button
                onClick={handleGenerateShare}
                disabled={shareGenerating}
                className="btn-primary flex items-center gap-2 px-3 py-2 text-xs w-full justify-center"
              >
                {shareGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                Generate Share Link
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "flex-1 text-[10px] font-mono px-2.5 py-2 rounded-lg border truncate",
                      shareActive
                        ? "bg-[rgba(255,255,255,0.04)] border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.6)]"
                        : "bg-[rgba(255,255,255,0.02)] border-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.25)] line-through"
                    )}
                  >
                    {shareUrl}
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={handleCopyShare}
                    className="flex-1 flex items-center gap-1.5 justify-center px-2 py-1.5 text-[10px] rounded-lg border border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-colors"
                  >
                    {shareCopied ? <Check className="w-3 h-3 text-[#34C759]" /> : <Copy className="w-3 h-3" />}
                    {shareCopied ? "Copied" : "Copy"}
                  </button>
                  <button
                    onClick={handleGenerateShare}
                    disabled={shareGenerating}
                    className="flex-1 flex items-center gap-1.5 justify-center px-2 py-1.5 text-[10px] rounded-lg border border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-colors"
                  >
                    <RefreshCw className={cn("w-3 h-3", shareGenerating && "animate-spin")} />
                    Regenerate
                  </button>
                </div>

                <button
                  onClick={handleToggleShare}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-all",
                    shareActive
                      ? "border-[rgba(52,199,89,0.2)] bg-[rgba(52,199,89,0.06)] text-[rgba(255,255,255,0.7)]"
                      : "border-[rgba(255,69,58,0.2)] bg-[rgba(255,69,58,0.06)] text-[rgba(255,255,255,0.5)]"
                  )}
                >
                  <span>{shareActive ? "Link active" : "Link disabled"}</span>
                  <div className={cn(
                    "w-8 h-4 rounded-full relative transition-colors",
                    shareActive ? "bg-[#34C759]" : "bg-[rgba(255,255,255,0.15)]"
                  )}>
                    <div className={cn(
                      "w-3 h-3 rounded-full bg-white absolute top-0.5 transition-all",
                      shareActive ? "left-[18px]" : "left-0.5"
                    )} />
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Credits & Payment */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-4">
            <h3 className="text-xs font-heading text-[rgba(255,255,255,0.5)] uppercase flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5" />
              Credits & Payment
            </h3>

            <UsageBar
              used={deployment.credits_used}
              allocated={creditsAllocated}
              warningThreshold={warningThreshold}
              size="md"
            />

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Credits Allocated</label>
                <input
                  type="number"
                  min={0}
                  value={creditsAllocated}
                  onChange={(e) => setCreditsAllocated(parseInt(e.target.value) || 0)}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Warning Threshold (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={warningThreshold}
                  onChange={(e) => setWarningThreshold(parseInt(e.target.value) || 0)}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Payment Link URL</label>
                <input
                  type="url"
                  value={paymentLinkUrl}
                  onChange={(e) => setPaymentLinkUrl(e.target.value)}
                  placeholder="https://buy.stripe.com/..."
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Payment Button Label</label>
                <input
                  type="text"
                  value={paymentLinkLabel}
                  onChange={(e) => setPaymentLinkLabel(e.target.value)}
                  placeholder="Pay"
                  className="input-field text-sm"
                />
              </div>
            </div>

            {paymentLinkUrl && (
              <a
                href={paymentLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-[#DA4E24] hover:text-[#E8622C] transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                Preview payment link
              </a>
            )}
          </div>

          {/* Metadata */}
          <div className="border border-[rgba(255,255,255,0.06)] rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-heading text-[rgba(255,255,255,0.5)] uppercase">Info</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[rgba(255,255,255,0.4)]">Created</span>
                <span className="text-[rgba(255,255,255,0.7)]">{formatDate(deployment.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[rgba(255,255,255,0.4)]">Updated</span>
                <span className="text-[rgba(255,255,255,0.7)]">{formatDate(deployment.updated_at)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[rgba(255,255,255,0.4)]">Credits Used</span>
                <span className="text-[rgba(255,255,255,0.7)]">{deployment.credits_used}</span>
              </div>
              {deployment.client_company && (
                <div className="flex justify-between">
                  <span className="text-[rgba(255,255,255,0.4)]">Company</span>
                  <span className="text-[rgba(255,255,255,0.7)] flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    {deployment.client_company}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
