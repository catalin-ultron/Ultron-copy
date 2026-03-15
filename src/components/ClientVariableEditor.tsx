"use client";

import { Plus, Trash2 } from "lucide-react";
import type { BlueprintClientVariable } from "@/lib/supabase";
import { cn } from "@/lib/utils";

interface ClientVariableEditorProps {
  variables: BlueprintClientVariable[];
  onChange: (variables: BlueprintClientVariable[]) => void;
}

const emptyVariable: BlueprintClientVariable = {
  key: "",
  label: "",
  type: "text",
  default_value: "",
  required: false,
};

export default function ClientVariableEditor({
  variables,
  onChange,
}: ClientVariableEditorProps) {
  const add = () => {
    onChange([...variables, { ...emptyVariable, key: `var_${Date.now()}` }]);
  };

  const remove = (index: number) => {
    onChange(variables.filter((_, i) => i !== index));
  };

  const update = (index: number, field: keyof BlueprintClientVariable, value: unknown) => {
    const updated = variables.map((v, i) =>
      i === index ? { ...v, [field]: value } : v
    );
    onChange(updated);
  };

  return (
    <div className="space-y-3">
      {variables.map((variable, i) => (
        <div
          key={i}
          className="border border-[rgba(255,255,255,0.08)] rounded-lg p-3 space-y-2"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Variable key"
              value={variable.key}
              onChange={(e) => update(i, "key", e.target.value)}
              className="input-field text-xs flex-1"
            />
            <input
              type="text"
              placeholder="Display label"
              value={variable.label}
              onChange={(e) => update(i, "label", e.target.value)}
              className="input-field text-xs flex-1"
            />
            <select
              value={variable.type}
              onChange={(e) => update(i, "type", e.target.value)}
              className="input-field text-xs w-28"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="boolean">Boolean</option>
              <option value="select">Select</option>
            </select>
            <button
              type="button"
              onClick={() => remove(i)}
              className="p-1.5 rounded hover:bg-[rgba(255,69,58,0.1)] text-[rgba(255,255,255,0.3)] hover:text-[#FF453A] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Default value"
              value={variable.default_value}
              onChange={(e) => update(i, "default_value", e.target.value)}
              className="input-field text-xs flex-1"
            />
            <label className={cn(
              "flex items-center gap-1.5 text-xs cursor-pointer select-none",
              variable.required ? "text-white" : "text-[rgba(255,255,255,0.4)]"
            )}>
              <input
                type="checkbox"
                checked={variable.required}
                onChange={(e) => update(i, "required", e.target.checked)}
                className="accent-[#DA4E24]"
              />
              Required
            </label>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={add}
        className="flex items-center gap-1.5 text-xs text-[rgba(255,255,255,0.5)] hover:text-white transition-colors py-1"
      >
        <Plus className="w-3.5 h-3.5" />
        Add variable
      </button>
    </div>
  );
}
