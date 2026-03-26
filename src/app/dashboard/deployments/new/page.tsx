"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Rocket, LayoutTemplate } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Blueprint, BlueprintClientVariable } from "@/lib/supabase";

export default function NewDeploymentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedBlueprintId = searchParams.get("blueprint");

  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [loadingBlueprints, setLoadingBlueprints] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Form
  const [blueprintId, setBlueprintId] = useState(preselectedBlueprintId || "");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [creditsAllocated, setCreditsAllocated] = useState(0);
  const [paymentLinkUrl, setPaymentLinkUrl] = useState("");
  const [variableOverrides, setVariableOverrides] = useState<Record<string, string>>({});

  const selectedBlueprint = blueprints.find((b) => b.id === blueprintId);

  useEffect(() => {
    fetch("/api/blueprints")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setBlueprints(data.blueprints);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingBlueprints(false));
  }, []);

  // Initialize variable overrides when blueprint changes
  useEffect(() => {
    if (selectedBlueprint?.client_variables) {
      const defaults: Record<string, string> = {};
      selectedBlueprint.client_variables.forEach((v: BlueprintClientVariable) => {
        defaults[v.key] = v.default_value || "";
      });
      setVariableOverrides(defaults);
    } else {
      setVariableOverrides({});
    }
  }, [blueprintId, selectedBlueprint]);

  const handleCreate = async () => {
    if (!clientName.trim()) {
      setError("Client name is required");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const res = await fetch("/api/deployments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blueprint_id: blueprintId || null,
          client_name: clientName.trim(),
          client_email: clientEmail.trim() || null,
          client_company: clientCompany.trim() || null,
          credits_allocated: creditsAllocated,
          payment_link_url: paymentLinkUrl.trim() || null,
          variable_overrides: variableOverrides,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create deployment");

      router.push(`/dashboard/deployments/${data.deployment.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/agents"
          className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xl font-heading font-bold text-white">New Deployment</h1>
          <p className="text-sm text-[rgba(255,255,255,0.45)] mt-0.5">
            Deploy a blueprint for a specific client
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
          {error}
        </div>
      )}

      <div className="max-w-2xl space-y-6">
        {/* Blueprint selector */}
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-heading font-semibold text-white">Select Blueprint</h2>

          {loadingBlueprints ? (
            <Loader2 className="w-5 h-5 animate-spin text-[rgba(255,255,255,0.3)]" />
          ) : blueprints.length === 0 ? (
            <div className="text-sm text-[rgba(255,255,255,0.45)]">
              No blueprints available.{" "}
              <Link href="/dashboard/blueprints/new" className="text-[#DA4E24] hover:underline">
                Create one first
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {blueprints.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => setBlueprintId(bp.id)}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg border text-left transition-all",
                    blueprintId === bp.id
                      ? "border-[rgba(218,78,36,0.4)] bg-[rgba(218,78,36,0.08)]"
                      : "border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)]"
                  )}
                >
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center border flex-shrink-0"
                    style={{
                      backgroundColor: bp.color ? `${bp.color}15` : "rgba(218,78,36,0.1)",
                      borderColor: bp.color ? `${bp.color}30` : "rgba(218,78,36,0.2)",
                    }}
                  >
                    <LayoutTemplate
                      className="w-4 h-4"
                      style={{ color: bp.color || "#DA4E24" }}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm text-white font-medium truncate">{bp.name}</div>
                    {bp.description && (
                      <div className="text-xs text-[rgba(255,255,255,0.35)] truncate">
                        {bp.description}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Client identity */}
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-heading font-semibold text-white">Client Identity</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
                Client Name *
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Acme Corp"
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
                Company
              </label>
              <input
                type="text"
                value={clientCompany}
                onChange={(e) => setClientCompany(e.target.value)}
                placeholder="Company name"
                className="input-field text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
              Contact Email
            </label>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="client@example.com"
              className="input-field text-sm"
            />
          </div>
        </div>

        {/* Variable overrides */}
        {selectedBlueprint?.client_variables && selectedBlueprint.client_variables.length > 0 && (
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-heading font-semibold text-white">
              Client Variables
            </h2>
            <p className="text-xs text-[rgba(255,255,255,0.4)] -mt-2">
              Customize blueprint variables for this client
            </p>
            {selectedBlueprint.client_variables.map((v: BlueprintClientVariable) => (
              <div key={v.key}>
                <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
                  {v.label || v.key}
                  {v.required && <span className="text-[#DA4E24] ml-0.5">*</span>}
                </label>
                {v.type === "boolean" ? (
                  <label className="flex items-center gap-2 text-sm text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={variableOverrides[v.key] === "true"}
                      onChange={(e) =>
                        setVariableOverrides({
                          ...variableOverrides,
                          [v.key]: e.target.checked ? "true" : "false",
                        })
                      }
                      className="accent-[#DA4E24]"
                    />
                    Enabled
                  </label>
                ) : v.type === "select" && v.options ? (
                  <select
                    value={variableOverrides[v.key] || ""}
                    onChange={(e) =>
                      setVariableOverrides({ ...variableOverrides, [v.key]: e.target.value })
                    }
                    className="input-field text-sm"
                  >
                    <option value="">Select...</option>
                    {v.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={v.type === "number" ? "number" : "text"}
                    value={variableOverrides[v.key] || ""}
                    onChange={(e) =>
                      setVariableOverrides({ ...variableOverrides, [v.key]: e.target.value })
                    }
                    placeholder={v.default_value || ""}
                    className="input-field text-sm"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Credits & payment */}
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-heading font-semibold text-white">Credits & Payment</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
                Credits to Allocate
              </label>
              <input
                type="number"
                min={0}
                value={creditsAllocated}
                onChange={(e) => setCreditsAllocated(parseInt(e.target.value) || 0)}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
                Payment Link URL
              </label>
              <input
                type="url"
                value={paymentLinkUrl}
                onChange={(e) => setPaymentLinkUrl(e.target.value)}
                placeholder="https://buy.stripe.com/..."
                className="input-field text-sm"
              />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleCreate}
            disabled={saving}
            className="btn-primary flex items-center gap-2 px-5 py-2.5 text-sm"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Rocket className="w-4 h-4" />
            )}
            Create Deployment
          </button>
          <button
            onClick={() => router.back()}
            className="btn-secondary px-4 py-2.5 text-sm"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
