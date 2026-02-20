"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Agent } from "@/lib/supabase";
import { Plus, Trash2, Save, Loader2, Check, Users } from "lucide-react";

const EMOJI_OPTIONS = ["🎯", "💰", "✍️", "📱", "🔧", "🔍", "⚡", "🚀", "🎨", "🧠", "💡", "🔥", "⭐", "🎪", "🎭"];
const COLOR_OPTIONS = [
  "#DA4E24", "#f59e0b", "#8b5cf6", "#ec4899", "#3b82f6",
  "#14b8a6", "#f97316", "#06b6d4", "#a855f7", "#34C759",
];

const DEFAULT_AGENTS = [
  { name: "Forge", role: "Code Builder", emoji: "🔧", color: "#3b82f6" },
  { name: "Scout", role: "Research & Discovery", emoji: "🔍", color: "#14b8a6" },
  { name: "Ghost", role: "Outreach & Growth", emoji: "✍️", color: "#8b5cf6" },
  { name: "Closer", role: "Sales & Deals", emoji: "💰", color: "#f59e0b" },
  { name: "Hype", role: "Social & Content", emoji: "📱", color: "#ec4899" },
];

interface AgentForm {
  id?: string;
  name: string;
  agent_type: string;
  emoji: string;
  color: string;
}

export function AgentManager() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [forms, setForms] = useState<AgentForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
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
        // Show default squad for first-time setup
        setForms(DEFAULT_AGENTS.map((a) => ({
          name: a.name,
          agent_type: a.role,
          emoji: a.emoji,
          color: a.color,
        })));
      } else {
        setForms(existing.map((a) => ({
          id: a.id,
          name: a.name,
          agent_type: a.agent_type,
          emoji: (a.config as Record<string, string>)?.emoji || "🎯",
          color: (a.config as Record<string, string>)?.color || "#DA4E24",
        })));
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
    setForms([...forms, { name: "", agent_type: "", emoji: "🎯", color: "#DA4E24" }]);
  };

  const removeAgent = (index: number) => {
    if (deleteConfirm === `${index}`) {
      // Confirmed — remove
      setForms(forms.filter((_, i) => i !== index));
      setDeleteConfirm(null);
    } else {
      // First click — ask for confirmation
      setDeleteConfirm(`${index}`);
      setTimeout(() => setDeleteConfirm(null), 3000);
    }
  };

  const handleSave = async () => {
    if (!userId) return;

    // Validate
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
      // Delete agents that were removed
      const existingIds = forms.filter((f) => f.id).map((f) => f.id!);
      const toDelete = agents.filter((a) => !existingIds.includes(a.id));
      for (const agent of toDelete) {
        await supabase.from("agents").delete().eq("id", agent.id);
      }

      // Upsert agents
      for (const form of forms) {
        const now = new Date().toISOString();
        if (form.id) {
          // Update existing
          await supabase.from("agents").update({
            name: form.name.trim(),
            agent_type: form.agent_type.trim(),
            config: { emoji: form.emoji, color: form.color },
            updated_at: now,
          }).eq("id", form.id);
        } else {
          // Create new
          const { data } = await supabase.from("agents").insert({
            user_id: userId,
            name: form.name.trim(),
            agent_type: form.agent_type.trim(),
            status: "idle",
            config: { emoji: form.emoji, color: form.color },
            tasks_completed: 0,
            tasks_assigned: 0,
            created_at: now,
            updated_at: now,
          }).select().single();

          if (data) {
            // Update form with new id
            const idx = forms.indexOf(form);
            forms[idx] = { ...forms[idx], id: data.id };
          }
        }
      }

      // Refetch
      const { data } = await supabase
        .from("agents")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      setAgents(data || []);

      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error("Save error:", err);
      setError("Failed to save agents");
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
          <span className="text-xs text-[rgba(255,255,255,0.3)] ml-2">First-time setup — customize your squad</span>
        )}
      </div>

      <div className="space-y-4">
        {forms.map((form, index) => (
          <div key={form.id || index} className="border border-[rgba(255,255,255,0.06)] rounded-xl p-4 bg-[rgba(255,255,255,0.02)]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.4)] mb-1 font-heading uppercase tracking-wider">Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => updateForm(index, "name", e.target.value)}
                  className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[rgba(218,78,36,0.4)]"
                  placeholder="Agent name"
                />
              </div>
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.4)] mb-1 font-heading uppercase tracking-wider">Role</label>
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
                <label className="block text-xs text-[rgba(255,255,255,0.4)] mb-1 font-heading uppercase tracking-wider">Emoji</label>
                <div className="flex gap-1 flex-wrap">
                  {EMOJI_OPTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => updateForm(index, "emoji", emoji)}
                      className={`w-8 h-8 rounded flex items-center justify-center text-base transition-colors ${
                        form.emoji === emoji
                          ? "bg-[rgba(218,78,36,0.2)] border-2 border-[#DA4E24]"
                          : "bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.2)]"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs text-[rgba(255,255,255,0.4)] mb-1 font-heading uppercase tracking-wider">Color</label>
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
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-xl"
                  style={{ backgroundColor: `${form.color}20`, border: `1px solid ${form.color}40` }}
                >
                  {form.emoji}
                </div>
                <div>
                  <div className="text-sm font-medium text-white">{form.name || "Unnamed"}</div>
                  <div className="text-xs text-[rgba(255,255,255,0.4)]">{form.agent_type || "No role"}</div>
                </div>
              </div>
              <button
                onClick={() => removeAgent(index)}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                  deleteConfirm === `${index}`
                    ? "text-[#FF453A] border-[rgba(255,69,58,0.3)] bg-[rgba(255,69,58,0.1)]"
                    : "text-[rgba(255,255,255,0.3)] border-[rgba(255,255,255,0.06)] hover:text-[rgba(255,255,255,0.6)]"
                }`}
              >
                <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                {deleteConfirm === `${index}` ? "Click again to confirm" : "Remove"}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Agent Button */}
      <button
        onClick={addAgent}
        className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-[rgba(255,255,255,0.1)] text-xs text-[rgba(255,255,255,0.3)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        Add Agent
      </button>

      {/* Error */}
      {error && (
        <div className="mt-4 p-3 rounded-xl bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)]">
          <p className="text-xs text-[#FF453A]">{error}</p>
        </div>
      )}

      {/* Save */}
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
            <Save className="w-4 h-4" />
          )}
          {saved ? "Saved!" : agents.length === 0 ? "Deploy Squad" : "Save Changes"}
        </button>
        <p className="text-xs text-[rgba(255,255,255,0.25)]">
          {agents.length === 0 ? "Deploy your 5 agents to start using Mission Control" : `${forms.length} agents configured`}
        </p>
      </div>
    </section>
  );
}
