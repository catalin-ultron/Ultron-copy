"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { LeadSegment, SegmentFilter } from "@/lib/supabase";
import {
  X,
  Plus,
  Save,
  Loader2,
  Users,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";

type Props = {
  segment?: LeadSegment;
  onSave: (segment: Partial<LeadSegment>) => Promise<void>;
  onCancel: () => void;
};

const labelClass =
  "text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold";

const inputClass =
  "w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[rgba(255,255,255,0.80)] font-body text-sm placeholder:text-[rgba(255,255,255,0.30)] focus:outline-none focus:border-[#DA4E24] focus:ring-1 focus:ring-[#DA4E24]/40 transition-colors";

const selectClass =
  "bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[rgba(255,255,255,0.80)] font-body text-sm focus:outline-none focus:border-[#DA4E24] focus:ring-1 focus:ring-[#DA4E24]/40 transition-colors [color-scheme:dark]";

type FieldType = "string" | "number" | "date";

const fieldOptions: { value: string; label: string; type: FieldType }[] = [
  { value: "name", label: "Name", type: "string" },
  { value: "email", label: "Email", type: "string" },
  { value: "company", label: "Company", type: "string" },
  { value: "industry", label: "Industry", type: "string" },
  { value: "location", label: "Location", type: "string" },
  { value: "score", label: "Score", type: "number" },
  { value: "status", label: "Status", type: "string" },
  { value: "company_size", label: "Company Size", type: "string" },
  { value: "created_at", label: "Created At", type: "date" },
];

const operatorsByType: Record<FieldType, { value: SegmentFilter["operator"]; label: string }[]> = {
  string: [
    { value: "eq", label: "equals" },
    { value: "neq", label: "not equals" },
    { value: "contains", label: "contains" },
    { value: "not_contains", label: "does not contain" },
    { value: "starts_with", label: "starts with" },
    { value: "is_null", label: "is empty" },
    { value: "is_not_null", label: "is not empty" },
  ],
  number: [
    { value: "eq", label: "equals" },
    { value: "neq", label: "not equals" },
    { value: "gt", label: "greater than" },
    { value: "gte", label: "greater or equal" },
    { value: "lt", label: "less than" },
    { value: "lte", label: "less or equal" },
  ],
  date: [
    { value: "gt", label: "after" },
    { value: "lt", label: "before" },
    { value: "eq", label: "on" },
  ],
};

function getFieldType(field: string): FieldType {
  return fieldOptions.find((f) => f.value === field)?.type ?? "string";
}

function needsValue(operator: string): boolean {
  return operator !== "is_null" && operator !== "is_not_null";
}

const emptyFilter = (): SegmentFilter => ({
  field: "name",
  operator: "contains",
  value: "",
});

export default function SegmentBuilder({ segment, onSave, onCancel }: Props) {
  const [name, setName] = useState(segment?.name ?? "");
  const [matchType, setMatchType] = useState<"all" | "any">(segment?.match_type ?? "all");
  const [filters, setFilters] = useState<SegmentFilter[]>(
    segment?.filters?.length ? segment.filters : [emptyFilter()],
  );
  const [saving, setSaving] = useState(false);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced preview count fetch
  const fetchPreview = useCallback(async (currentFilters: SegmentFilter[], currentMatchType: "all" | "any") => {
    // Only fetch if we have at least one filter with a value (or is_null/is_not_null)
    const hasValidFilter = currentFilters.some(
      (f) => !needsValue(f.operator) || (typeof f.value === "string" ? f.value.trim() : String(f.value) !== ""),
    );
    if (!hasValidFilter) {
      setPreviewCount(null);
      return;
    }

    setPreviewLoading(true);
    try {
      const res = await fetch("/api/crm/segments/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filters: currentFilters, match_type: currentMatchType }),
      });
      if (res.ok) {
        const data = await res.json();
        setPreviewCount(data.count ?? null);
      }
    } catch {
      // Silently ignore preview errors
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchPreview(filters, matchType);
    }, 500);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [filters, matchType, fetchPreview]);

  function updateFilter(index: number, patch: Partial<SegmentFilter>) {
    setFilters((prev) => {
      const next = [...prev];
      const updated = { ...next[index], ...patch };

      // When field changes, reset operator and value to match new field type
      if (patch.field) {
        const newType = getFieldType(patch.field);
        const validOps = operatorsByType[newType];
        if (!validOps.find((o) => o.value === updated.operator)) {
          updated.operator = validOps[0].value;
        }
        updated.value = "";
      }

      // When operator changes to is_null/is_not_null, clear value
      if (patch.operator && !needsValue(patch.operator)) {
        updated.value = "";
      }

      next[index] = updated;
      return next;
    });
  }

  function addFilter() {
    setFilters((prev) => [...prev, emptyFilter()]);
  }

  function removeFilter(index: number) {
    setFilters((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }

  async function handleSave() {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        ...(segment ? { id: segment.id } : {}),
        name: name.trim(),
        match_type: matchType,
        filters,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A]">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(255,255,255,0.08)]">
        <h2 className="text-lg font-heading font-semibold text-[rgba(255,255,255,0.85)]">
          {segment ? "Edit Segment" : "New Segment"}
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
          <label className={labelClass}>Segment Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. High-value SaaS leads"
            className={inputClass}
          />
        </div>

        {/* Match type toggle */}
        <div className="space-y-2">
          <label className={labelClass}>Match Type</label>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMatchType("all")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-heading font-semibold transition-colors ${
                matchType === "all"
                  ? "border-[#DA4E24] bg-[#DA4E24]/10 text-[#DA4E24]"
                  : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.85)] hover:bg-white/5"
              }`}
            >
              {matchType === "all" ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
              All conditions
            </button>
            <button
              onClick={() => setMatchType("any")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-heading font-semibold transition-colors ${
                matchType === "any"
                  ? "border-[#DA4E24] bg-[#DA4E24]/10 text-[#DA4E24]"
                  : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.85)] hover:bg-white/5"
              }`}
            >
              {matchType === "any" ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
              Any condition
            </button>
          </div>
        </div>

        {/* Filter rows */}
        <div className="space-y-2">
          <label className={labelClass}>Conditions</label>

          <div className="space-y-3">
            {filters.map((filter, idx) => {
              const fieldType = getFieldType(filter.field);
              const operators = operatorsByType[fieldType];
              const showValue = needsValue(filter.operator);

              return (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-3"
                >
                  {/* Field dropdown */}
                  <select
                    value={filter.field}
                    onChange={(e) => updateFilter(idx, { field: e.target.value })}
                    className={`${selectClass} min-w-[130px]`}
                  >
                    {fieldOptions.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>

                  {/* Operator dropdown */}
                  <select
                    value={filter.operator}
                    onChange={(e) =>
                      updateFilter(idx, { operator: e.target.value as SegmentFilter["operator"] })
                    }
                    className={`${selectClass} min-w-[140px]`}
                  >
                    {operators.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  {/* Value input */}
                  {showValue && (
                    <input
                      type={fieldType === "number" ? "number" : fieldType === "date" ? "date" : "text"}
                      value={typeof filter.value === "object" ? "" : filter.value}
                      onChange={(e) =>
                        updateFilter(idx, {
                          value: fieldType === "number" ? Number(e.target.value) : e.target.value,
                        })
                      }
                      placeholder={
                        fieldType === "number"
                          ? "0"
                          : fieldType === "date"
                            ? ""
                            : "Value..."
                      }
                      className={`${inputClass} flex-1 min-w-[120px] ${fieldType === "date" ? "[color-scheme:dark]" : ""}`}
                    />
                  )}

                  {/* Spacer when no value input */}
                  {!showValue && <div className="flex-1" />}

                  {/* Remove button */}
                  <button
                    onClick={() => removeFilter(idx)}
                    disabled={filters.length <= 1}
                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-[rgba(255,255,255,0.60)] hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Add filter button */}
          <button
            onClick={addFilter}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[rgba(255,255,255,0.08)] hover:border-[#DA4E24]/50 hover:bg-[#DA4E24]/5 text-[rgba(255,255,255,0.60)] hover:text-[#DA4E24] text-sm font-body transition-colors"
          >
            <Plus size={14} />
            Add condition
          </button>
        </div>

        {/* Preview count */}
        <div className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#DA4E24]/15">
              {previewLoading ? (
                <Loader2 size={16} className="animate-spin text-[#DA4E24]" />
              ) : (
                <Users size={16} className="text-[#DA4E24]" />
              )}
            </div>
            <div>
              <p className="text-[10px] text-[rgba(255,255,255,0.60)] uppercase tracking-wider font-heading font-semibold">
                Matching Leads
              </p>
              <p className="text-lg font-heading font-semibold text-[rgba(255,255,255,0.85)]">
                {previewLoading
                  ? "Counting..."
                  : previewCount !== null
                    ? previewCount.toLocaleString()
                    : "--"}
              </p>
            </div>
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
          {saving ? "Saving..." : "Save Segment"}
        </button>
      </div>
    </div>
  );
}
