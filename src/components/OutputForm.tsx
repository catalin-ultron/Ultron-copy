"use client";

import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

const OUTPUT_TYPES = [
  "text", "report", "email_draft", "spreadsheet", "file", "other",
] as const;

interface OutputFormProps {
  deploymentId: string;
  onCreated: () => void;
}

export default function OutputForm({ deploymentId, onCreated }: OutputFormProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [outputType, setOutputType] = useState<string>("text");
  const [body, setBody] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [clientVisible, setClientVisible] = useState(true);

  const reset = () => {
    setTitle("");
    setOutputType("text");
    setBody("");
    setRequiresApproval(false);
    setClientVisible(true);
    setError("");
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const res = await fetch(`/api/deployments/${deploymentId}/outputs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          output_type: outputType,
          body: body.trim() || null,
          requires_approval: requiresApproval,
          client_visible: clientVisible,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create output");

      reset();
      setOpen(false);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-dashed border-[rgba(255,255,255,0.12)] text-[rgba(255,255,255,0.45)] hover:border-[rgba(255,255,255,0.25)] hover:text-white transition-all w-full justify-center"
      >
        <Plus className="w-3.5 h-3.5" />
        Add Output
      </button>
    );
  }

  return (
    <div className="border border-[rgba(255,255,255,0.1)] rounded-xl p-5 space-y-4 bg-[rgba(255,255,255,0.02)]">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-heading font-semibold text-white">New Output</h3>
        <button
          onClick={() => { setOpen(false); reset(); }}
          className="p-1 text-[rgba(255,255,255,0.3)] hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {error && (
        <div className="text-xs text-[#FF453A] bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      <div>
        <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Title *</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Weekly Lead Report"
          className="input-field text-sm"
        />
      </div>

      <div>
        <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Type</label>
        <div className="flex flex-wrap gap-1.5">
          {OUTPUT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOutputType(t)}
              className={cn(
                "px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize border transition-all",
                outputType === t
                  ? "border-[rgba(218,78,36,0.4)] bg-[rgba(218,78,36,0.12)] text-white"
                  : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.15)]"
              )}
            >
              {t.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">Body</label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Output content..."
          className="input-field text-sm h-24 resize-none"
        />
      </div>

      <div className="flex items-center gap-6">
        <label className="flex items-center gap-2 text-xs text-[rgba(255,255,255,0.6)] cursor-pointer">
          <input
            type="checkbox"
            checked={requiresApproval}
            onChange={(e) => setRequiresApproval(e.target.checked)}
            className="accent-[#DA4E24]"
          />
          Requires approval
        </label>
        <label className="flex items-center gap-2 text-xs text-[rgba(255,255,255,0.6)] cursor-pointer">
          <input
            type="checkbox"
            checked={clientVisible}
            onChange={(e) => setClientVisible(e.target.checked)}
            className="accent-[#DA4E24]"
          />
          Visible to client
        </label>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={handleSubmit}
          disabled={saving}
          className="btn-primary flex items-center gap-2 px-4 py-2 text-xs"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Create Output
        </button>
        <button
          onClick={() => { setOpen(false); reset(); }}
          className="btn-secondary px-3 py-2 text-xs"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
