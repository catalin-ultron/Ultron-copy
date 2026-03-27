"use client";

import { useState, useCallback } from "react";
import { AutomationRule } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { PlatformBadge } from "./PlatformIcon";
import {
  Zap,
  Plus,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Pencil,
  X,
  Save,
  MessageCircle,
  Repeat,
  Bell,
  Webhook,
  FileText,
  Heart,
  UserPlus,
  Clock,
  Search,
} from "lucide-react";

type Props = {
  rules: AutomationRule[];
  onSave: (rule: Partial<AutomationRule>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onToggle: (id: string, active: boolean) => Promise<void>;
};

const TRIGGER_TYPES = [
  { value: "post_published", label: "Post Published", icon: FileText, desc: "When a post is published" },
  { value: "engagement_threshold", label: "Engagement Threshold", icon: Heart, desc: "When engagement hits a target" },
  { value: "new_follower", label: "New Follower", icon: UserPlus, desc: "When someone follows you" },
  { value: "keyword_mention", label: "Keyword Mention", icon: Search, desc: "When a keyword is mentioned" },
  { value: "schedule", label: "Scheduled", icon: Clock, desc: "On a recurring schedule" },
];

const ACTION_TYPES = [
  { value: "auto_reply", label: "Auto Reply", icon: MessageCircle, desc: "Send an automatic response" },
  { value: "repost", label: "Repost", icon: Repeat, desc: "Repost to another platform" },
  { value: "notify", label: "Notify", icon: Bell, desc: "Send a notification" },
  { value: "webhook", label: "Webhook", icon: Webhook, desc: "Call a webhook URL" },
  { value: "create_post", label: "Create Post", icon: FileText, desc: "Auto-create a new post" },
];

export default function AutomationRules({ rules, onSave, onDelete, onToggle }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    trigger_type: "post_published",
    trigger_config: {} as Record<string, unknown>,
    action_type: "notify",
    action_config: {} as Record<string, unknown>,
    platforms: [] as string[],
  });
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setForm({
      name: "",
      description: "",
      trigger_type: "post_published",
      trigger_config: {},
      action_type: "notify",
      action_config: {},
      platforms: [],
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleSave = useCallback(async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        ...(editingId ? { id: editingId } : {}),
        name: form.name,
        description: form.description || null,
        trigger_type: form.trigger_type,
        trigger_config: form.trigger_config,
        action_type: form.action_type,
        action_config: form.action_config,
        platforms: form.platforms,
      });
      resetForm();
    } finally {
      setSaving(false);
    }
  }, [form, editingId, onSave]);

  const editRule = (rule: AutomationRule) => {
    setForm({
      name: rule.name,
      description: rule.description || "",
      trigger_type: rule.trigger_type,
      trigger_config: rule.trigger_config,
      action_type: rule.action_type,
      action_config: rule.action_config,
      platforms: rule.platforms,
    });
    setEditingId(rule.id);
    setShowForm(true);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-[rgba(255,255,255,0.85)]">
            {rules.length} rule{rules.length !== 1 ? "s" : ""} configured
            {" - "}
            {rules.filter((r) => r.is_active).length} active
          </p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            New Rule
          </button>
        )}
      </div>

      {/* Add/Edit form */}
      {showForm && (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-heading font-semibold text-white">
              {editingId ? "Edit Rule" : "New Automation Rule"}
            </h3>
            <button onClick={resetForm} className="p-1 rounded hover:bg-white/5 text-white/40">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                Name
              </label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Auto-reply on high engagement"
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-[rgba(255,255,255,0.08)] text-sm text-white placeholder:text-white/20 outline-none focus:border-[#DA4E24]/50"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                Description
              </label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional description"
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-[rgba(255,255,255,0.08)] text-sm text-white placeholder:text-white/20 outline-none focus:border-[#DA4E24]/50"
              />
            </div>
          </div>

          {/* Trigger */}
          <div>
            <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-2">
              When this happens (Trigger)
            </label>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {TRIGGER_TYPES.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.value}
                    onClick={() => setForm({ ...form, trigger_type: t.value })}
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-3 rounded-lg border transition-all text-center",
                      form.trigger_type === t.value
                        ? "border-[#DA4E24]/50 bg-[#DA4E24]/10 text-white"
                        : "border-[rgba(255,255,255,0.06)] bg-white/[0.02] text-white/60 hover:text-white/80",
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[10px] font-medium">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action */}
          <div>
            <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-2">
              Do this (Action)
            </label>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {ACTION_TYPES.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.value}
                    onClick={() => setForm({ ...form, action_type: a.value })}
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-3 rounded-lg border transition-all text-center",
                      form.action_type === a.value
                        ? "border-[#DA4E24]/50 bg-[#DA4E24]/10 text-white"
                        : "border-[rgba(255,255,255,0.06)] bg-white/[0.02] text-white/60 hover:text-white/80",
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[10px] font-medium">{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trigger config based on type */}
          {form.trigger_type === "engagement_threshold" && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                  Metric
                </label>
                <select
                  value={(form.trigger_config.metric as string) || "likes"}
                  onChange={(e) =>
                    setForm({ ...form, trigger_config: { ...form.trigger_config, metric: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-[rgba(255,255,255,0.08)] text-sm text-white outline-none [color-scheme:dark]"
                >
                  <option value="likes">Likes</option>
                  <option value="comments">Comments</option>
                  <option value="shares">Shares</option>
                  <option value="impressions">Impressions</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                  Threshold
                </label>
                <input
                  type="number"
                  value={(form.trigger_config.threshold as number) || 50}
                  onChange={(e) =>
                    setForm({ ...form, trigger_config: { ...form.trigger_config, threshold: parseInt(e.target.value) } })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-[rgba(255,255,255,0.08)] text-sm text-white outline-none"
                />
              </div>
            </div>
          )}

          {form.trigger_type === "keyword_mention" && (
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                Keywords (comma-separated)
              </label>
              <input
                value={(form.trigger_config.keywords as string) || ""}
                onChange={(e) =>
                  setForm({ ...form, trigger_config: { ...form.trigger_config, keywords: e.target.value } })
                }
                placeholder="pricing, demo, trial"
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-[rgba(255,255,255,0.08)] text-sm text-white placeholder:text-white/20 outline-none"
              />
            </div>
          )}

          {form.action_type === "auto_reply" && (
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                Reply Message
              </label>
              <textarea
                value={(form.action_config.message as string) || ""}
                onChange={(e) =>
                  setForm({ ...form, action_config: { ...form.action_config, message: e.target.value } })
                }
                placeholder="Thanks for engaging! Check out..."
                rows={2}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-[rgba(255,255,255,0.08)] text-sm text-white placeholder:text-white/20 outline-none resize-none"
              />
            </div>
          )}

          {form.action_type === "webhook" && (
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                Webhook URL
              </label>
              <input
                value={(form.action_config.webhook_url as string) || ""}
                onChange={(e) =>
                  setForm({ ...form, action_config: { ...form.action_config, webhook_url: e.target.value } })
                }
                placeholder="https://hooks.zapier.com/..."
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-[rgba(255,255,255,0.08)] text-sm text-white placeholder:text-white/20 outline-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={resetForm}
              className="px-3 py-1.5 rounded-lg text-xs text-white/60 hover:text-white/80 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !form.name.trim()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-all disabled:opacity-30"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : editingId ? "Update" : "Create Rule"}
            </button>
          </div>
        </div>
      )}

      {/* Rules list */}
      {rules.length === 0 && !showForm ? (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
          <Zap className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
          <h3 className="text-sm font-heading font-semibold text-white mb-1">No automations yet</h3>
          <p className="text-[rgba(255,255,255,0.85)] text-xs mb-4">Create rules to automate actions based on triggers</p>
        </div>
      ) : (
        <div className="space-y-2">
          {rules.map((rule) => {
            const trigger = TRIGGER_TYPES.find((t) => t.value === rule.trigger_type);
            const action = ACTION_TYPES.find((a) => a.value === rule.action_type);
            const TriggerIcon = trigger?.icon || Zap;
            const ActionIcon = action?.icon || Zap;

            return (
              <div
                key={rule.id}
                className={cn(
                  "border rounded-xl p-4 transition-all",
                  rule.is_active
                    ? "border-[rgba(255,255,255,0.08)] bg-[#0A0A0A]"
                    : "border-[rgba(255,255,255,0.04)] bg-[rgba(255,255,255,0.01)] opacity-50",
                )}
              >
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => onToggle(rule.id, !rule.is_active)}
                    className="shrink-0"
                  >
                    {rule.is_active ? (
                      <ToggleRight className="w-6 h-6 text-emerald-400" />
                    ) : (
                      <ToggleLeft className="w-6 h-6 text-white/20" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-medium text-white">{rule.name}</h4>
                      {rule.trigger_count > 0 && (
                        <span className="text-[10px] text-white/60 bg-white/5 px-1.5 py-0.5 rounded">
                          Triggered {rule.trigger_count}x
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-white/70">
                      <TriggerIcon className="w-3 h-3" />
                      <span>{trigger?.label || rule.trigger_type}</span>
                      <span className="text-white/50">then</span>
                      <ActionIcon className="w-3 h-3" />
                      <span>{action?.label || rule.action_type}</span>
                    </div>
                    {rule.platforms.length > 0 && (
                      <div className="flex items-center gap-1 mt-1.5">
                        {rule.platforms.map((p) => (
                          <PlatformBadge key={p} provider={p} />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => editRule(rule)}
                      className="p-1.5 rounded-lg text-white/20 hover:text-white/60 hover:bg-white/5 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(rule.id)}
                      className="p-1.5 rounded-lg text-white/20 hover:text-red-400 hover:bg-white/5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
