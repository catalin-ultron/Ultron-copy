"use client";

import { useState, useCallback } from "react";
import {
  CrmWorkflow,
  WorkflowTrigger,
  WorkflowAction,
} from "@/lib/supabase";
import {
  X,
  Plus,
  Save,
  Zap,
  Play,
  Pause,
  FileEdit,
  Trash2,
  ChevronDown,
} from "lucide-react";

type Props = {
  workflow?: CrmWorkflow;
  onSave: (wf: Partial<CrmWorkflow>) => Promise<void>;
  onCancel: () => void;
};

const TRIGGER_TYPES: { value: WorkflowTrigger["type"]; label: string }[] = [
  { value: "lead_created", label: "Lead Created" },
  { value: "lead_score_changed", label: "Lead Score Changed" },
  { value: "lead_status_changed", label: "Lead Status Changed" },
  { value: "deal_stage_changed", label: "Deal Stage Changed" },
  { value: "deal_created", label: "Deal Created" },
  { value: "task_due", label: "Task Due" },
  { value: "email_replied", label: "Email Replied" },
];

const ACTION_TYPES: { value: WorkflowAction["type"]; label: string }[] = [
  { value: "update_lead", label: "Update Lead" },
  { value: "update_deal", label: "Update Deal" },
  { value: "create_task", label: "Create Task" },
  { value: "send_email", label: "Send Email" },
  { value: "add_tag", label: "Add Tag" },
  { value: "enroll_sequence", label: "Enroll in Sequence" },
  { value: "notify", label: "Send Notification" },
  { value: "webhook", label: "Webhook" },
];

const LEAD_STATUSES = ["new", "contacted", "qualified", "unqualified", "nurturing", "converted", "lost"];
const DEAL_STAGES = ["discovery", "qualification", "proposal", "negotiation", "closed_won", "closed_lost"];
const LEAD_FIELDS = ["status", "score", "company", "title", "industry", "location"];
const TASK_PRIORITIES = ["low", "medium", "high", "urgent"];

const STATUS_OPTIONS: { value: CrmWorkflow["status"]; label: string; icon: typeof Play }[] = [
  { value: "draft", label: "Draft", icon: FileEdit },
  { value: "active", label: "Active", icon: Play },
  { value: "paused", label: "Paused", icon: Pause },
];

const labelClass =
  "text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold";

const inputClass =
  "w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[rgba(255,255,255,0.80)] font-body text-sm placeholder:text-[rgba(255,255,255,0.30)] focus:outline-none focus:border-[#DA4E24] focus:ring-1 focus:ring-[#DA4E24]/40 transition-colors";

const selectClass =
  "bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[rgba(255,255,255,0.80)] font-body text-sm focus:outline-none focus:border-[#DA4E24] transition-colors";

const emptyTrigger: WorkflowTrigger = { type: "lead_created", conditions: {} };

const emptyAction = (order: number): WorkflowAction => ({
  type: "update_lead",
  config: {},
  order,
});

export default function WorkflowBuilder({ workflow, onSave, onCancel }: Props) {
  const [name, setName] = useState(workflow?.name ?? "");
  const [status, setStatus] = useState<CrmWorkflow["status"]>(workflow?.status ?? "draft");
  const [trigger, setTrigger] = useState<WorkflowTrigger>(workflow?.trigger ?? emptyTrigger);
  const [actions, setActions] = useState<WorkflowAction[]>(
    workflow?.actions?.length ? workflow.actions : [emptyAction(0)],
  );
  const [saving, setSaving] = useState(false);

  const reindex = (list: WorkflowAction[]) =>
    list.map((a, i) => ({ ...a, order: i }));

  const updateTriggerType = useCallback((type: WorkflowTrigger["type"]) => {
    setTrigger({ type, conditions: {} });
  }, []);

  const updateTriggerCondition = useCallback((key: string, value: unknown) => {
    setTrigger((prev) => ({
      ...prev,
      conditions: { ...prev.conditions, [key]: value },
    }));
  }, []);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const updateAction = useCallback((index: number, patch: Partial<WorkflowAction>) => {
    setActions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }, []);

  const updateActionType = useCallback((index: number, type: WorkflowAction["type"]) => {
    setActions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], type, config: {} };
      return next;
    });
  }, []);

  const updateActionConfig = useCallback((index: number, key: string, value: unknown) => {
    setActions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], config: { ...next[index].config, [key]: value } };
      return next;
    });
  }, []);

  const addAction = useCallback(() => {
    setActions((prev) => [...prev, emptyAction(prev.length)]);
  }, []);

  const removeAction = useCallback((index: number) => {
    setActions((prev) => reindex(prev.filter((_, i) => i !== index)));
  }, []);

  const handleSave = useCallback(async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        ...(workflow ? { id: workflow.id } : {}),
        name: name.trim(),
        status,
        trigger,
        actions: reindex(actions),
      });
    } finally {
      setSaving(false);
    }
  }, [name, status, trigger, actions, workflow, onSave]);

  const renderTriggerConditions = () => {
    const conditions = trigger.conditions as Record<string, string | number>;

    switch (trigger.type) {
      case "lead_score_changed":
        return (
          <div className="space-y-1.5">
            <label className={labelClass}>Minimum Score</label>
            <input
              type="number"
              min={0}
              max={100}
              value={(conditions.min_score as number) ?? ""}
              onChange={(e) => updateTriggerCondition("min_score", parseInt(e.target.value) || 0)}
              placeholder="e.g. 50"
              className={`${inputClass} w-32`}
            />
          </div>
        );

      case "lead_status_changed":
        return (
          <div className="flex items-end gap-3">
            <div className="space-y-1.5 flex-1">
              <label className={labelClass}>From Status</label>
              <select
                value={(conditions.from_status as string) ?? ""}
                onChange={(e) => updateTriggerCondition("from_status", e.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="">Any</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <ChevronDown size={16} className="text-[rgba(255,255,255,0.60)] mb-3 rotate-[-90deg]" />
            <div className="space-y-1.5 flex-1">
              <label className={labelClass}>To Status</label>
              <select
                value={(conditions.to_status as string) ?? ""}
                onChange={(e) => updateTriggerCondition("to_status", e.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="">Any</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        );

      case "deal_stage_changed":
        return (
          <div className="flex items-end gap-3">
            <div className="space-y-1.5 flex-1">
              <label className={labelClass}>From Stage</label>
              <select
                value={(conditions.from_stage as string) ?? ""}
                onChange={(e) => updateTriggerCondition("from_stage", e.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="">Any</option>
                {DEAL_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                  </option>
                ))}
              </select>
            </div>
            <ChevronDown size={16} className="text-[rgba(255,255,255,0.60)] mb-3 rotate-[-90deg]" />
            <div className="space-y-1.5 flex-1">
              <label className={labelClass}>To Stage</label>
              <select
                value={(conditions.to_stage as string) ?? ""}
                onChange={(e) => updateTriggerCondition("to_stage", e.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="">Any</option>
                {DEAL_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                  </option>
                ))}
              </select>
            </div>
          </div>
        );

      default:
        return (
          <p className="text-sm text-[rgba(255,255,255,0.60)] font-body">
            No additional conditions for this trigger type.
          </p>
        );
    }
  };

  const renderActionConfig = (action: WorkflowAction, index: number) => {
    const config = action.config as Record<string, string | number>;

    switch (action.type) {
      case "update_lead":
        return (
          <div className="flex items-end gap-3">
            <div className="space-y-1.5 flex-1">
              <label className={labelClass}>Field</label>
              <select
                value={(config.field as string) ?? ""}
                onChange={(e) => updateActionConfig(index, "field", e.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="">Select field</option>
                {LEAD_FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 flex-1">
              <label className={labelClass}>Value</label>
              <input
                type="text"
                value={(config.value as string) ?? ""}
                onChange={(e) => updateActionConfig(index, "value", e.target.value)}
                placeholder="New value"
                className={inputClass}
              />
            </div>
          </div>
        );

      case "create_task":
        return (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className={labelClass}>Task Title</label>
              <input
                type="text"
                value={(config.title as string) ?? ""}
                onChange={(e) => updateActionConfig(index, "title", e.target.value)}
                placeholder="e.g. Follow up with lead"
                className={inputClass}
              />
            </div>
            <div className="flex items-end gap-3">
              <div className="space-y-1.5 flex-1">
                <label className={labelClass}>Due In (days)</label>
                <input
                  type="number"
                  min={0}
                  value={(config.due_in_days as number) ?? ""}
                  onChange={(e) => updateActionConfig(index, "due_in_days", parseInt(e.target.value) || 0)}
                  placeholder="3"
                  className={`${inputClass} w-28`}
                />
              </div>
              <div className="space-y-1.5 flex-1">
                <label className={labelClass}>Priority</label>
                <select
                  value={(config.priority as string) ?? "medium"}
                  onChange={(e) => updateActionConfig(index, "priority", e.target.value)}
                  className={`${selectClass} w-full`}
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        );

      case "send_email":
        return (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className={labelClass}>Subject</label>
              <input
                type="text"
                value={(config.subject as string) ?? ""}
                onChange={(e) => updateActionConfig(index, "subject", e.target.value)}
                placeholder="Email subject"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className={labelClass}>Body</label>
              <textarea
                value={(config.body as string) ?? ""}
                onChange={(e) => updateActionConfig(index, "body", e.target.value)}
                placeholder="Email body..."
                rows={4}
                className={`${inputClass} resize-y`}
              />
            </div>
          </div>
        );

      case "add_tag":
        return (
          <div className="space-y-1.5">
            <label className={labelClass}>Tag Name</label>
            <input
              type="text"
              value={(config.tag as string) ?? ""}
              onChange={(e) => updateActionConfig(index, "tag", e.target.value)}
              placeholder="e.g. high-value"
              className={inputClass}
            />
          </div>
        );

      case "notify":
        return (
          <div className="space-y-1.5">
            <label className={labelClass}>Notification Message</label>
            <input
              type="text"
              value={(config.message as string) ?? ""}
              onChange={(e) => updateActionConfig(index, "message", e.target.value)}
              placeholder="e.g. New lead requires attention"
              className={inputClass}
            />
          </div>
        );

      case "webhook":
        return (
          <div className="space-y-1.5">
            <label className={labelClass}>Webhook URL</label>
            <input
              type="url"
              value={(config.url as string) ?? ""}
              onChange={(e) => updateActionConfig(index, "url", e.target.value)}
              placeholder="https://example.com/webhook"
              className={inputClass}
            />
          </div>
        );

      default:
        return (
          <p className="text-sm text-[rgba(255,255,255,0.60)] font-body">
            No configuration needed for this action.
          </p>
        );
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A]">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(255,255,255,0.08)]">
        <h2 className="text-lg font-heading font-semibold text-[rgba(255,255,255,0.85)]">
          {workflow ? "Edit Workflow" : "New Workflow"}
        </h2>
        <button
          onClick={onCancel}
          className="p-1.5 rounded-lg hover:bg-white/5 text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.85)] transition-colors"
        >
          <X size={18} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
        {/* Name + Status */}
        <div className="flex items-end gap-4">
          <div className="flex-1 space-y-2">
            <label className={labelClass}>Workflow Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Auto-qualify hot leads"
              className={inputClass}
            />
          </div>
          <div className="space-y-2">
            <label className={labelClass}>Status</label>
            <div className="flex items-center rounded-lg border border-[rgba(255,255,255,0.08)] overflow-hidden">
              {STATUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setStatus(opt.value)}
                    className={`flex items-center gap-1.5 px-3 py-2 text-sm font-body transition-colors ${
                      active
                        ? "bg-[#DA4E24]/15 text-[#DA4E24]"
                        : "text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.80)] hover:bg-white/5"
                    }`}
                  >
                    <Icon size={14} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* TRIGGER */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Zap size={14} className="text-[#DA4E24]" />
            <label className={labelClass}>Trigger</label>
          </div>

          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[rgba(255,255,255,0.02)] p-4 space-y-4">
            <div className="space-y-1.5">
              <label className={labelClass}>When</label>
              <select
                value={trigger.type}
                onChange={(e) => updateTriggerType(e.target.value as WorkflowTrigger["type"])}
                className={`${selectClass} w-full`}
              >
                {TRIGGER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {renderTriggerConditions()}
          </div>
        </div>

        {/* Connector line */}
        <div className="flex justify-center">
          <div className="w-px h-6 bg-[rgba(255,255,255,0.08)]" />
        </div>

        {/* ACTIONS */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Play size={14} className="text-[#DA4E24]" />
            <label className={labelClass}>Actions</label>
          </div>

          <div className="space-y-3">
            {actions.map((action, idx) => (
              <div
                key={idx}
                className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[rgba(255,255,255,0.02)] overflow-hidden"
              >
                {/* Action header */}
                <div className="flex items-center gap-3 px-4 py-3 border-b border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.80)] text-xs font-heading font-bold shrink-0">
                    {idx + 1}
                  </span>

                  <select
                    value={action.type}
                    onChange={(e) => updateActionType(idx, e.target.value as WorkflowAction["type"])}
                    className={`${selectClass} flex-1`}
                  >
                    {ACTION_TYPES.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => removeAction(idx)}
                    disabled={actions.length === 1}
                    className="p-1 rounded hover:bg-red-500/10 text-[rgba(255,255,255,0.60)] hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Action config */}
                <div className="px-4 py-4">{renderActionConfig(action, idx)}</div>
              </div>
            ))}
          </div>

          <button
            onClick={addAction}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[rgba(255,255,255,0.08)] hover:border-[#DA4E24]/50 hover:bg-[#DA4E24]/5 text-[rgba(255,255,255,0.60)] hover:text-[#DA4E24] text-sm font-body transition-colors"
          >
            <Plus size={14} />
            Add Action
          </button>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[rgba(255,255,255,0.08)]">
        <button
          onClick={onCancel}
          className="px-4 py-2 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.85)] hover:bg-white/5 text-sm font-body transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !name.trim()}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#DA4E24] hover:bg-[#DA4E24]/90 text-white text-sm font-heading font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Save size={14} />
          {saving ? "Saving..." : "Save Workflow"}
        </button>
      </div>
    </div>
  );
}
