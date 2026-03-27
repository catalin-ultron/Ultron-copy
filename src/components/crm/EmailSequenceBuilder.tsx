"use client";

import { useState, useCallback } from "react";
import { EmailSequence, EmailSequenceStep } from "@/lib/supabase";
import {
  X,
  Plus,
  ChevronUp,
  ChevronDown,
  Mail,
  Clock,
  Save,
} from "lucide-react";

type Props = {
  sequence?: EmailSequence;
  onSave: (seq: Partial<EmailSequence>) => Promise<void>;
  onCancel: () => void;
};

const emptyEmailStep = (order: number): EmailSequenceStep => ({
  order,
  type: "email",
  subject: "",
  body: "",
  delay_days: 0,
});

const emptyWaitStep = (order: number): EmailSequenceStep => ({
  order,
  type: "wait",
  subject: "",
  body: "",
  delay_days: 1,
});

const labelClass =
  "text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold";

const inputClass =
  "w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[rgba(255,255,255,0.80)] font-body text-sm placeholder:text-[rgba(255,255,255,0.30)] focus:outline-none focus:border-[#DA4E24] focus:ring-1 focus:ring-[#DA4E24]/40 transition-colors";

export default function EmailSequenceBuilder({ sequence, onSave, onCancel }: Props) {
  const [name, setName] = useState(sequence?.name ?? "");
  const [steps, setSteps] = useState<EmailSequenceStep[]>(
    sequence?.steps?.length ? sequence.steps : [emptyEmailStep(0)],
  );
  const [saving, setSaving] = useState(false);

  const reindex = (list: EmailSequenceStep[]) =>
    list.map((s, i) => ({ ...s, order: i }));

  const updateStep = useCallback(
    (index: number, patch: Partial<EmailSequenceStep>) => {
      setSteps((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], ...patch };
        return next;
      });
    },
    [],
  );

  const removeStep = useCallback((index: number) => {
    setSteps((prev) => reindex(prev.filter((_, i) => i !== index)));
  }, []);

  const moveStep = useCallback((index: number, direction: -1 | 1) => {
    setSteps((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return reindex(next);
    });
  }, []);

  const addStep = useCallback((type: "email" | "wait") => {
    setSteps((prev) => [...prev, type === "email" ? emptyEmailStep(prev.length) : emptyWaitStep(prev.length)]);
  }, []);

  const handleSave = useCallback(async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        ...(sequence ? { id: sequence.id } : {}),
        name: name.trim(),
        steps: reindex(steps),
      });
    } finally {
      setSaving(false);
    }
  }, [name, steps, sequence, onSave]);

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A]">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(255,255,255,0.08)]">
        <h2 className="text-lg font-heading font-semibold text-[rgba(255,255,255,0.85)]">
          {sequence ? "Edit Sequence" : "New Email Sequence"}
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
        {/* Name */}
        <div className="space-y-2">
          <label className={labelClass}>Sequence Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Cold Outreach v2"
            className={inputClass}
          />
        </div>

        {/* Steps */}
        <div className="space-y-2">
          <label className={labelClass}>Steps</label>

          <div className="space-y-3">
            {steps.map((step, idx) => (
              <div
                key={idx}
                className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[rgba(255,255,255,0.02)] overflow-hidden"
              >
                {/* Step header */}
                <div className="flex items-center gap-3 px-4 py-3 border-b border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]">
                  {/* Step badge */}
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#DA4E24]/20 text-[#DA4E24] text-xs font-heading font-bold shrink-0">
                    {idx + 1}
                  </span>

                  {/* Type selector */}
                  <select
                    value={step.type}
                    onChange={(e) => {
                      const newType = e.target.value as "email" | "wait";
                      updateStep(idx, {
                        type: newType,
                        ...(newType === "wait" ? { delay_days: step.delay_days || 1 } : {}),
                      });
                    }}
                    className="bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-2 py-1 text-sm text-[rgba(255,255,255,0.80)] font-body focus:outline-none focus:border-[#DA4E24]"
                  >
                    <option value="email">Email</option>
                    <option value="wait">Wait</option>
                  </select>

                  <div className="flex-1" />

                  {/* Reorder buttons */}
                  <button
                    onClick={() => moveStep(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded hover:bg-white/5 text-[rgba(255,255,255,0.60)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronUp size={16} />
                  </button>
                  <button
                    onClick={() => moveStep(idx, 1)}
                    disabled={idx === steps.length - 1}
                    className="p-1 rounded hover:bg-white/5 text-[rgba(255,255,255,0.60)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronDown size={16} />
                  </button>

                  {/* Remove */}
                  <button
                    onClick={() => removeStep(idx)}
                    disabled={steps.length === 1}
                    className="p-1 rounded hover:bg-red-500/10 text-[rgba(255,255,255,0.60)] hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Step body */}
                <div className="px-4 py-4 space-y-3">
                  {step.type === "email" ? (
                    <>
                      <div className="space-y-1.5">
                        <label className={labelClass}>Subject</label>
                        <input
                          type="text"
                          value={step.subject}
                          onChange={(e) => updateStep(idx, { subject: e.target.value })}
                          placeholder="Email subject line"
                          className={inputClass}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className={labelClass}>Body</label>
                          <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-body">
                            {"Use {{first_name}}, {{company}} for merge fields"}
                          </span>
                        </div>
                        <textarea
                          value={step.body}
                          onChange={(e) => updateStep(idx, { body: e.target.value })}
                          placeholder="Write your email body here..."
                          rows={5}
                          className={`${inputClass} resize-y`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className={labelClass}>Delay Before Sending (days)</label>
                        <input
                          type="number"
                          min={0}
                          value={step.delay_days}
                          onChange={(e) =>
                            updateStep(idx, { delay_days: Math.max(0, parseInt(e.target.value) || 0) })
                          }
                          className={`${inputClass} w-28`}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-3">
                      <Clock size={16} className="text-[rgba(255,255,255,0.60)] shrink-0" />
                      <div className="space-y-1.5 flex-1">
                        <label className={labelClass}>Wait Duration</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            value={step.delay_days}
                            onChange={(e) =>
                              updateStep(idx, { delay_days: Math.max(1, parseInt(e.target.value) || 1) })
                            }
                            className={`${inputClass} w-24`}
                          />
                          <span className="text-sm text-[rgba(255,255,255,0.60)] font-body">days</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Add Step buttons */}
          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => addStep("email")}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[rgba(255,255,255,0.08)] hover:border-[#DA4E24]/50 hover:bg-[#DA4E24]/5 text-[rgba(255,255,255,0.60)] hover:text-[#DA4E24] text-sm font-body transition-colors"
            >
              <Mail size={14} />
              Add Email Step
            </button>
            <button
              onClick={() => addStep("wait")}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.20)] hover:bg-white/5 text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.80)] text-sm font-body transition-colors"
            >
              <Clock size={14} />
              Add Wait Step
            </button>
          </div>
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
          {saving ? "Saving..." : "Save Sequence"}
        </button>
      </div>
    </div>
  );
}
