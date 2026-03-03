"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Agent } from "@/lib/supabase";
import {
  Plus, Trash2, Loader2, Check, Users,
  Shield, Brain, Eye, Target, Activity,
  Cpu, Zap, Flame, Crosshair, Radio, Rocket,
  type LucideIcon,
} from "lucide-react";

// Icon registry — clean Lucide icons instead of emojis
const ICON_OPTIONS: { name: string; icon: LucideIcon }[] = [
  { name: "Shield", icon: Shield },
  { name: "Brain", icon: Brain },
  { name: "Eye", icon: Eye },
  { name: "Target", icon: Target },
  { name: "Activity", icon: Activity },
  { name: "Cpu", icon: Cpu },
  { name: "Zap", icon: Zap },
  { name: "Flame", icon: Flame },
  { name: "Crosshair", icon: Crosshair },
  { name: "Radio", icon: Radio },
];

export function getAgentIcon(iconName: string): LucideIcon {
  return ICON_OPTIONS.find((i) => i.name === iconName)?.icon || Shield;
}

const COLOR_OPTIONS = [
  "#DA4E24", "#f59e0b", "#8b5cf6", "#ec4899", "#3b82f6",
  "#14b8a6", "#f97316", "#06b6d4", "#a855f7", "#34C759",
];

const DEFAULT_AGENTS = [
  { name: "Sentinel", role: "Code & Infrastructure", icon: "Shield", color: "#3b82f6", archetype: "sentinel" },
  { name: "Cortex", role: "Research & Intelligence", icon: "Brain", color: "#14b8a6", archetype: "cortex" },
  { name: "Specter", role: "Outreach & Growth", icon: "Eye", color: "#8b5cf6", archetype: "specter" },
  { name: "Striker", role: "Sales & Deals", icon: "Target", color: "#f59e0b", archetype: "striker" },
  { name: "Pulse", role: "Social & Content", icon: "Activity", color: "#ec4899", archetype: "pulse" },
];

interface AgentForm {
  id?: string;
  name: string;
  agent_type: string;
  icon: string;
  color: string;
  archetype?: string; // immutable cron identifier — set once, never changes
  /** Preserve server-side config fields so Save doesn't wipe them */
  _existingConfig?: Record<string, unknown>;
}

export function AgentManager() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [forms, setForms] = useState<AgentForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deployStatus, setDeployStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      setUserId(session.user.id);

      const { data } = await supabase
        .from("agents")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: true });

      const existing = data || [];
      setAgents(existing);

      if (existing.length === 0) {
        setForms(DEFAULT_AGENTS.map((a) => ({
          name: a.name,
          agent_type: a.role,
          icon: a.icon,
          color: a.color,
          archetype: a.archetype,
        })));
      } else {
        setForms(existing.map((a) => {
          const cfg = (a.config || {}) as Record<string, unknown>;
          return {
            id: a.id,
            name: a.name,
            agent_type: a.agent_type,
            icon: (cfg.icon as string) || (cfg.emoji as string) || "Shield",
            color: (cfg.color as string) || "#DA4E24",
            archetype: cfg.archetype as string | undefined,
            _existingConfig: cfg,
          };
        }));
      }
      setLoading(false);
    }
    load();
  }, []);

  const updateForm = (index: number, field: keyof AgentForm, value: string) => {
    const newForms = [...forms];
    newForms[index] = { ...newForms[index], [field]: value };
    setForms(newForms);
    setSaved(false);
  };

  const addAgent = () => {
    setForms([...forms, { name: "", agent_type: "", icon: "Shield", color: "#DA4E24" }]);
  };

  const removeAgent = (index: number) => {
    if (deleteConfirm === `${index}`) {
      setForms(forms.filter((_, i) => i !== index));
      setDeleteConfirm(null);
    } else {
      setDeleteConfirm(`${index}`);
      setTimeout(() => setDeleteConfirm(null), 3000);
    }
  };

  const handleSave = async () => {
    if (!userId) return;

    const names = forms.map((f) => f.name.trim());
    if (names.some((n) => !n)) {
      setError("All agents must have a name");
      return;
    }
    if (new Set(names).size !== names.length) {
      setError("Agent names must be unique");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const existingIds = forms.filter((f) => f.id).map((f) => f.id!);
      const toDelete = agents.filter((a) => !existingIds.includes(a.id));

      // Delete removed agents (global cron jobs are unaffected — dispatch
      // automatically stops returning agents that no longer exist)
      if (toDelete.length > 0) {
        for (const agent of toDelete) {
          await supabase.from("agents").delete().eq("id", agent.id).eq("user_id", userId);
        }
      }

      for (const form of forms) {
        const now = new Date().toISOString();
        // Merge UI fields into existing config so server-side fields are preserved
        const mergedConfig = {
          ...(form._existingConfig || {}),
          icon: form.icon,
          color: form.color,
          archetype: form.archetype,
        };

        if (form.id) {
          await supabase.from("agents").update({
            name: form.name.trim(),
            agent_type: form.agent_type.trim(),
            config: mergedConfig,
            updated_at: now,
          }).eq("id", form.id).eq("user_id", userId);
        } else {
          const { data } = await supabase.from("agents").insert({
            user_id: userId,
            name: form.name.trim(),
            agent_type: form.agent_type.trim(),
            status: "idle",
            config: mergedConfig,
            tasks_completed: 0,
            tasks_assigned: 0,
            created_at: now,
            updated_at: now,
          }).select().single();

          if (data) {
            const idx = forms.indexOf(form);
            forms[idx] = { ...forms[idx], id: data.id };
          }
        }
      }

      // ── Check if all 5 global cron jobs already exist ──────────────
      setDeployStatus("Checking cron jobs...");
      let cronSuccess = false;
      let cronErrors: string[] = [];

      try {
        const checkRes = await fetch("/api/ops/cron-sync");
        const checkData = await checkRes.json();
        console.log("[AgentManager] cron-sync check:", checkData);

        if (checkData.ok && checkData.allExist) {
          // All 5 global jobs present — skip creation, go straight to trigger
          console.log("[AgentManager] All 5 cron jobs exist — skipping sync");
          cronSuccess = true;
        } else {
          // Some jobs missing — create only the missing ones
          setDeployStatus("Creating missing cron jobs...");
          const syncRes = await fetch("/api/ops/cron-sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          });
          const syncData = await syncRes.json();
          console.log("[AgentManager] cron-sync response:", syncData);

          if (syncData.ok && Array.isArray(syncData.results)) {
            const created = syncData.results.filter((r: { action: string }) => r.action === "created").length;
            const existing = syncData.results.filter((r: { action: string }) => r.action === "exists").length;
            const errors = syncData.results.filter((r: { action: string }) => r.action === "error");
            cronErrors = errors.map((e: { archetype?: string; error?: string }) => `${e.archetype}: ${e.error}`);

            if (errors.length > 0) {
              console.error("[AgentManager] Cron errors:", cronErrors);
            }
            if (created > 0 || existing > 0) {
              cronSuccess = true;
            }
          } else if (syncData.error) {
            cronErrors = [syncData.error];
          }
        }
      } catch (cronErr) {
        console.error("[AgentManager] cron check/sync failed:", cronErr);
        cronErrors = [cronErr instanceof Error ? cronErr.message : "Network error"];
      }

      // Trigger all 5 global cron jobs to run NOW so users see agents activate instantly
      if (cronSuccess && cronErrors.length === 0) {
        setDeployStatus("Activating agents...");
        try {
          const triggerRes = await fetch("/api/ops/cron-trigger", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          });
          const triggerData = await triggerRes.json();
          console.log("[AgentManager] cron-trigger response:", triggerData);
          if (!triggerData.ok) {
            console.warn("[AgentManager] Trigger warning:", triggerData.error);
          }
        } catch (triggerErr) {
          // Non-fatal — cron jobs are synced, they'll run on schedule
          console.warn("[AgentManager] cron-trigger failed (non-fatal):", triggerErr);
        }
      }

      const { data } = await supabase
        .from("agents")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      setAgents(data || []);

      if (cronErrors.length > 0) {
        setDeployStatus(null);
        setError(`Agents saved but cron deployment failed: ${cronErrors.join(", ")}`);
      } else if (cronSuccess) {
        setDeployStatus("Agents activated!");
        setSaved(true);
        setTimeout(() => { setSaved(false); setDeployStatus(null); }, 4000);
      } else {
        setSaved(true);
        setDeployStatus(null);
        setTimeout(() => setSaved(false), 2000);
      }
    } catch (err) {
      console.error("Save error:", err);
      setError("Failed to save agents");
      setDeployStatus(null);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-6 bg-[rgba(255,255,255,0.04)] rounded w-40" />
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-24 bg-[rgba(255,255,255,0.04)] rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
      <div className="flex items-center gap-3 mb-6">
        <Users className="w-5 h-5 text-[#DA4E24]" />
        <h2 className="text-base font-heading font-semibold text-white">Agent Squad</h2>
        {agents.length === 0 && (
          <span className="text-xs text-[rgba(255,255,255,0.5)] ml-2">First-time setup — customize your squad</span>
        )}
      </div>

      <div className="space-y-4">
        {forms.map((form, index) => {
          const IconComponent = getAgentIcon(form.icon);
          return (
            <div key={form.id || index} className="border border-[rgba(255,255,255,0.06)] rounded-xl p-4 bg-[rgba(255,255,255,0.02)]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-xs text-[rgba(255,255,255,0.55)] mb-1 font-heading uppercase tracking-wider">Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => updateForm(index, "name", e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[rgba(218,78,36,0.4)]"
                    placeholder="Agent name"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[rgba(255,255,255,0.55)] mb-1 font-heading uppercase tracking-wider">Role</label>
                  <input
                    type="text"
                    value={form.agent_type}
                    onChange={(e) => updateForm(index, "agent_type", e.target.value)}
                    className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[rgba(218,78,36,0.4)]"
                    placeholder="Role / department"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-xs text-[rgba(255,255,255,0.55)] mb-1 font-heading uppercase tracking-wider">Icon</label>
                  <div className="flex gap-1 flex-wrap">
                    {ICON_OPTIONS.map((opt) => {
                      const OptIcon = opt.icon;
                      return (
                        <button
                          key={opt.name}
                          onClick={() => updateForm(index, "icon", opt.name)}
                          className={`w-8 h-8 rounded flex items-center justify-center transition-colors ${
                            form.icon === opt.name
                              ? "bg-[rgba(218,78,36,0.2)] border-2 border-[#DA4E24]"
                              : "bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.2)]"
                          }`}
                        >
                          <OptIcon className="w-4 h-4 text-white" />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[rgba(255,255,255,0.55)] mb-1 font-heading uppercase tracking-wider">Color</label>
                  <div className="flex gap-1 flex-wrap">
                    {COLOR_OPTIONS.map((color) => (
                      <button
                        key={color}
                        onClick={() => updateForm(index, "color", color)}
                        className={`w-8 h-8 rounded transition-all ${
                          form.color === color
                            ? "ring-2 ring-white ring-offset-2 ring-offset-[#0A0A0A] scale-110"
                            : "hover:scale-105"
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Preview + Delete */}
              <div className="flex items-center justify-between pt-3 border-t border-[rgba(255,255,255,0.04)]">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center"
                    style={{ backgroundColor: `${form.color}20`, border: `1px solid ${form.color}40` }}
                  >
                    <IconComponent className="w-5 h-5" style={{ color: form.color }} />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-white">{form.name || "Unnamed"}</div>
                    <div className="text-xs text-[rgba(255,255,255,0.55)]">{form.agent_type || "No role"}</div>
                  </div>
                </div>
                <button
                  onClick={() => removeAgent(index)}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                    deleteConfirm === `${index}`
                      ? "text-[#FF453A] border-[rgba(255,69,58,0.3)] bg-[rgba(255,69,58,0.1)]"
                      : "text-[rgba(255,255,255,0.5)] border-[rgba(255,255,255,0.06)] hover:text-[rgba(255,255,255,0.6)]"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                  {deleteConfirm === `${index}` ? "Click again to confirm" : "Remove"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        onClick={addAgent}
        className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-[rgba(255,255,255,0.1)] text-xs text-[rgba(255,255,255,0.5)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        Add Agent
      </button>

      {error && (
        <div className="mt-4 p-3 rounded-xl bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)]">
          <p className="text-xs text-[#FF453A]">{error}</p>
        </div>
      )}

      <div className="flex items-center gap-3 mt-6 pt-6 border-t border-[rgba(255,255,255,0.06)]">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#DA4E24] text-white text-sm font-medium hover:bg-[#E8622C] transition-all disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : saved ? (
            <Check className="w-4 h-4" />
          ) : (
            <Rocket className="w-4 h-4" />
          )}
          {saving && deployStatus ? deployStatus : saved ? "Agents activated!" : "Deploy Squad"}
        </button>
        <p className="text-xs text-[rgba(255,255,255,0.5)]">
          {saving && deployStatus
            ? deployStatus
            : saved
              ? "All agents are running now"
              : agents.length === 0
                ? "Deploy your agents to start using Command Center"
                : `${forms.length} agents configured — deploy to activate`}
        </p>
      </div>
    </section>
  );
}
