"use client";

import { useState } from "react";
import { Check, X, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Variable types ───────────────────────────────────────────────────────────

export type VariableType = "single_select" | "multi_select" | "text_input";

export interface TemplateVariable {
  key: string;           // matches [key] in template
  label: string;         // display label e.g. "What market?"
  type: VariableType;
  options?: string[];    // for single_select / multi_select
  placeholder?: string;  // for text_input
}

// ── Variable config for canvas prompts ──────────────────────────────────────
// Maps canvas prompt variable keys to their picker config

export const TEMPLATE_VARIABLES: Record<string, TemplateVariable> = {
  market: {
    key: "market",
    label: "What market?",
    type: "single_select",
    options: ["SaaS", "Fintech", "Healthcare", "E-commerce", "AI/ML", "Cybersecurity", "EdTech", "Real Estate"],
  },
  "Option A": {
    key: "Option A",
    label: "First option",
    type: "text_input",
    placeholder: "e.g. HubSpot, Your Product, etc.",
  },
  "Option B": {
    key: "Option B",
    label: "Second option",
    type: "text_input",
    placeholder: "e.g. Salesforce, Competitor A, etc.",
  },
  "Option C": {
    key: "Option C",
    label: "Third option",
    type: "text_input",
    placeholder: "e.g. Pipedrive, Competitor B, etc.",
  },
};

// ── Extract variables from template string ──────────────────────────────────

export function extractVariables(template: string): TemplateVariable[] {
  const matches = template.match(/\[([^\]]+)\]/g);
  if (!matches) return [];

  const seen = new Set<string>();
  const vars: TemplateVariable[] = [];

  for (const match of matches) {
    const key = match.slice(1, -1); // strip [ ]
    if (seen.has(key)) continue;
    seen.add(key);

    const config = TEMPLATE_VARIABLES[key];
    if (config) {
      vars.push(config);
    } else {
      // Default to text_input for unknown variables
      vars.push({
        key,
        label: key,
        type: "text_input",
        placeholder: `Enter ${key.toLowerCase()}...`,
      });
    }
  }

  return vars;
}

// ── Substitute variables in template ────────────────────────────────────────

export function substituteVariables(template: string, values: Record<string, string>): string {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`\\[${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]`, "g"), value);
  }
  return result;
}

// ── Single Select (Radio Card style) ────────────────────────────────────────

function SingleSelect({
  variable,
  value,
  onChange,
}: {
  variable: TemplateVariable;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div>
      <label className="text-[11px] font-medium text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-2 block">
        {variable.label}
      </label>
      <div className="flex flex-wrap gap-1.5">
        {variable.options?.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition-all border",
              value === option
                ? "bg-[rgba(218,78,36,0.12)] border-[rgba(218,78,36,0.4)] text-[#DA4E24]"
                : "bg-[rgba(255,255,255,0.03)] border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.6)] hover:border-[rgba(255,255,255,0.15)] hover:text-[rgba(255,255,255,0.8)]"
            )}
          >
            {value === option && <Check className="w-3 h-3 inline mr-1 -mt-0.5" />}
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Multi Select (Chip/Pill style) ──────────────────────────────────────────

function MultiSelect({
  variable,
  value,
  onChange,
}: {
  variable: TemplateVariable;
  value: string;
  onChange: (val: string) => void;
}) {
  const selected = new Set(value ? value.split(", ") : []);

  const toggle = (option: string) => {
    const next = new Set(selected);
    if (next.has(option)) next.delete(option);
    else next.add(option);
    onChange(Array.from(next).join(", "));
  };

  return (
    <div>
      <label className="text-[11px] font-medium text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-2 block">
        {variable.label}
      </label>
      <div className="flex flex-wrap gap-1.5">
        {variable.options?.map((option) => {
          const active = selected.has(option);
          return (
            <button
              key={option}
              type="button"
              onClick={() => toggle(option)}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-all border",
                active
                  ? "bg-[rgba(218,78,36,0.12)] border-[rgba(218,78,36,0.4)] text-[#DA4E24]"
                  : "bg-[rgba(255,255,255,0.03)] border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:border-[rgba(255,255,255,0.15)]"
              )}
            >
              {active && <Check className="w-3 h-3" />}
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Text Input ──────────────────────────────────────────────────────────────

function TextInput({
  variable,
  value,
  onChange,
}: {
  variable: TemplateVariable;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div>
      <label className="text-[11px] font-medium text-[rgba(255,255,255,0.5)] uppercase tracking-wider mb-1.5 block">
        {variable.label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={variable.placeholder}
        className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-1.5 text-sm text-white placeholder-[rgba(255,255,255,0.3)] outline-none focus:border-[rgba(218,78,36,0.4)] transition-colors"
      />
    </div>
  );
}

// ── Main TemplatePicker ─────────────────────────────────────────────────────

export default function TemplatePicker({
  variables,
  onSubmit,
  onCancel,
}: {
  variables: TemplateVariable[];
  onSubmit: (values: Record<string, string>) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});

  const setValue = (key: string, val: string) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };

  const allFilled = variables.every((v) => {
    const val = values[v.key];
    return val && val.trim().length > 0;
  });

  return (
    <div className="mx-4 mb-2 p-4 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.08)] space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[rgba(255,255,255,0.6)]">
          Fill in the details to customize your prompt
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)] transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Variable fields */}
      {variables.map((variable) => {
        const val = values[variable.key] || "";

        switch (variable.type) {
          case "single_select":
            return <SingleSelect key={variable.key} variable={variable} value={val} onChange={(v) => setValue(variable.key, v)} />;
          case "multi_select":
            return <MultiSelect key={variable.key} variable={variable} value={val} onChange={(v) => setValue(variable.key, v)} />;
          case "text_input":
            return <TextInput key={variable.key} variable={variable} value={val} onChange={(v) => setValue(variable.key, v)} />;
        }
      })}

      {/* Submit */}
      <button
        type="button"
        onClick={() => onSubmit(values)}
        disabled={!allFilled}
        className={cn(
          "w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
          allFilled
            ? "bg-[#DA4E24] text-white hover:bg-[#c44420]"
            : "bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.25)] cursor-not-allowed border border-[rgba(255,255,255,0.06)]"
        )}
      >
        Apply & Send
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
