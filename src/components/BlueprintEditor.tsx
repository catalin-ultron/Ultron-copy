"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import ToolToggleList from "./ToolToggleList";
import KnowledgeEditor from "./KnowledgeEditor";
import ClientVariableEditor from "./ClientVariableEditor";
import type {
  Blueprint,
  BlueprintKnowledgeItem,
  BlueprintClientVariable,
} from "@/lib/supabase";

const COLORS = [
  "#DA4E24", "#E8622C", "#FF8918", "#FFD60A",
  "#34C759", "#0098F3", "#AF52DE", "#FF2D55",
];

interface BlueprintEditorProps {
  initial?: Blueprint;
  mode: "create" | "edit";
}

type SectionKey = "identity" | "behavior" | "tools" | "knowledge" | "output" | "variables";

function CollapsibleSection({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: SectionKey;
  title: string;
  open: boolean;
  onToggle: (key: SectionKey) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => onToggle(id)}
        className="w-full flex items-center justify-between px-5 py-3.5 text-sm font-heading font-medium text-white hover:bg-[rgba(255,255,255,0.02)] transition-colors"
      >
        {title}
        {open ? (
          <ChevronUp className="w-4 h-4 text-[rgba(255,255,255,0.3)]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[rgba(255,255,255,0.3)]" />
        )}
      </button>
      {open && <div className="px-5 pb-5 space-y-4">{children}</div>}
    </div>
  );
}

export default function BlueprintEditor({ initial, mode }: BlueprintEditorProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Form state
  const [name, setName] = useState(initial?.name || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [icon, setIcon] = useState(initial?.icon || "");
  const [color, setColor] = useState(initial?.color || "#DA4E24");
  const [mission, setMission] = useState(initial?.mission || "");
  const [roleBehavior, setRoleBehavior] = useState(initial?.role_behavior || "");
  const [enabledTools, setEnabledTools] = useState<string[]>(initial?.enabled_tools || []);
  const [knowledge, setKnowledge] = useState<BlueprintKnowledgeItem[]>(initial?.knowledge || []);
  const [outputRules, setOutputRules] = useState(initial?.output_rules || "");
  const [approvalDefaults, setApprovalDefaults] = useState(initial?.approval_defaults || "none");
  const [clientVariables, setClientVariables] = useState<BlueprintClientVariable[]>(
    initial?.client_variables || []
  );

  // Collapsible sections
  const [openSections, setOpenSections] = useState<Set<SectionKey>>(
    new Set<SectionKey>(["identity", "behavior", "tools"])
  );

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Blueprint name is required");
      return;
    }
    if (!mission.trim()) {
      setError("Mission is required");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        icon: icon.trim() || null,
        color,
        mission: mission.trim(),
        role_behavior: roleBehavior.trim(),
        enabled_tools: enabledTools,
        knowledge,
        schedule_defaults: {},
        output_rules: outputRules.trim(),
        approval_defaults: approvalDefaults,
        client_variables: clientVariables,
      };

      const url =
        mode === "create"
          ? "/api/blueprints"
          : `/api/blueprints/${initial!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save blueprint");

      if (mode === "create") {
        router.push(`/dashboard/blueprints/${data.blueprint.id}`);
      } else {
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      {error && (
        <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
          {error}
        </div>
      )}

      <CollapsibleSection id="identity" title="Identity" open={openSections.has("identity")} onToggle={toggleSection}>
        <div>
          <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
            Name *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Lead Research Agent"
            className="input-field text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
            Description
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description of what this blueprint does"
            className="input-field text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
              Icon name
            </label>
            <input
              type="text"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="e.g. search, mail, brain"
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
              Color
            </label>
            <div className="flex items-center gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "w-7 h-7 rounded-lg border-2 transition-all",
                    color === c
                      ? "border-white scale-110"
                      : "border-transparent hover:border-[rgba(255,255,255,0.3)]"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection id="behavior" title="Mission & Behavior" open={openSections.has("behavior")} onToggle={toggleSection}>
        <div>
          <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
            Mission *
          </label>
          <textarea
            value={mission}
            onChange={(e) => setMission(e.target.value)}
            placeholder="What is this agent's core purpose? What does it do for the client?"
            className="input-field text-sm h-24 resize-none"
          />
        </div>
        <div>
          <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
            Role & Behavior
          </label>
          <textarea
            value={roleBehavior}
            onChange={(e) => setRoleBehavior(e.target.value)}
            placeholder="Personality, tone, constraints, communication style..."
            className="input-field text-sm h-20 resize-none"
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection id="tools" title="Enabled Tools" open={openSections.has("tools")} onToggle={toggleSection}>
        <ToolToggleList selected={enabledTools} onChange={setEnabledTools} />
      </CollapsibleSection>

      <CollapsibleSection id="knowledge" title="Knowledge Base" open={openSections.has("knowledge")} onToggle={toggleSection}>
        <KnowledgeEditor items={knowledge} onChange={setKnowledge} />
      </CollapsibleSection>

      <CollapsibleSection id="output" title="Output & Approval" open={openSections.has("output")} onToggle={toggleSection}>
        <div>
          <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
            Output Rules
          </label>
          <textarea
            value={outputRules}
            onChange={(e) => setOutputRules(e.target.value)}
            placeholder="Define output format, structure, delivery constraints..."
            className="input-field text-sm h-20 resize-none"
          />
        </div>
        <div>
          <label className="block text-xs text-[rgba(255,255,255,0.5)] mb-1.5">
            Approval Sensitivity
          </label>
          <div className="flex gap-2">
            {(["none", "low", "high", "all"] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setApprovalDefaults(level)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium capitalize border transition-all",
                  approvalDefaults === level
                    ? "border-[rgba(218,78,36,0.4)] bg-[rgba(218,78,36,0.12)] text-white"
                    : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.15)]"
                )}
              >
                {level}
              </button>
            ))}
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection id="variables" title="Client Variables" open={openSections.has("variables")} onToggle={toggleSection}>
        <p className="text-xs text-[rgba(255,255,255,0.4)] -mt-1 mb-2">
          Define variables that differ per deployment. Operators fill these when creating a deployment.
        </p>
        <ClientVariableEditor variables={clientVariables} onChange={setClientVariables} />
      </CollapsibleSection>

      {/* Save button */}
      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-primary flex items-center gap-2 px-5 py-2.5 text-sm"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          {mode === "create" ? "Create Blueprint" : "Save Changes"}
        </button>
        <button
          onClick={() => router.back()}
          className="btn-secondary px-4 py-2.5 text-sm"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
