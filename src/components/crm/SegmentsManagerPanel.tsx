"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import {
  Users,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Pencil,
  Filter as FilterIcon,
} from "lucide-react";

interface Filter {
  field: string;
  operator: string;
  value: string;
}

interface Segment {
  id: string;
  name: string;
  description: string | null;
  filters: Filter[];
  match_type: "all" | "any";
  lead_count: number | null;
  created_at: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

const FIELD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "name", label: "Name" },
  { value: "email", label: "Email" },
  { value: "company", label: "Company" },
  { value: "title", label: "Title" },
  { value: "industry", label: "Industry" },
  { value: "location", label: "Location" },
  { value: "company_size", label: "Company size" },
  { value: "status", label: "Status" },
  { value: "score", label: "Score" },
  { value: "source", label: "Source" },
  { value: "tags", label: "Tags" },
];

const OPERATOR_OPTIONS: Array<{ value: string; label: string; needsValue: boolean }> = [
  { value: "equals", label: "equals", needsValue: true },
  { value: "not_equals", label: "not equals", needsValue: true },
  { value: "contains", label: "contains", needsValue: true },
  { value: "not_contains", label: "not contains", needsValue: true },
  { value: "starts_with", label: "starts with", needsValue: true },
  { value: "ends_with", label: "ends with", needsValue: true },
  { value: "greater_than", label: "greater than", needsValue: true },
  { value: "less_than", label: "less than", needsValue: true },
  { value: "is_empty", label: "is empty", needsValue: false },
  { value: "is_not_empty", label: "is not empty", needsValue: false },
];

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return {
    "Content-Type": "application/json",
    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
  };
}

function emptyFilter(): Filter {
  return { field: "name", operator: "contains", value: "" };
}

export default function SegmentsManagerPanel({ open, onClose }: Props) {
  const [segments, setSegments] = useState<Segment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [matchType, setMatchType] = useState<"all" | "any">("all");
  const [filters, setFilters] = useState<Filter[]>([emptyFilter()]);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchSegments = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/crm/segments", { headers, cache: "no-store" });
      const json = await res.json();
      if (res.ok) setSegments(json.segments || []);
      else setError(json.error || "Failed to load segments");
    } catch {
      setError("Network error loading segments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) fetchSegments();
  }, [open, fetchSegments]);

  const showError = (msg: string) => {
    setError(msg);
    setTimeout(() => setError(null), 5000);
  };
  const showSuccess = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 4000);
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setMatchType("all");
    setFilters([emptyFilter()]);
    setPreviewCount(null);
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (s: Segment) => {
    setEditingId(s.id);
    setName(s.name);
    setDescription(s.description || "");
    setMatchType(s.match_type);
    setFilters(s.filters?.length ? s.filters : [emptyFilter()]);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    resetForm();
  };

  const validFilters = useCallback((): Filter[] => {
    return filters.filter((f) => {
      if (!f.field || !f.operator) return false;
      const op = OPERATOR_OPTIONS.find((o) => o.value === f.operator);
      if (op?.needsValue && !String(f.value).trim()) return false;
      return true;
    });
  }, [filters]);

  const runPreview = useCallback(async () => {
    const vf = validFilters();
    if (!formOpen || vf.length === 0) {
      setPreviewCount(null);
      return;
    }
    setPreviewing(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/crm/segments/preview", {
        method: "POST",
        headers,
        body: JSON.stringify({ filters: vf, match_type: matchType }),
      });
      const json = await res.json();
      if (res.ok) setPreviewCount(json.count ?? 0);
    } catch {
      // silent
    } finally {
      setPreviewing(false);
    }
  }, [validFilters, matchType, formOpen]);

  useEffect(() => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(runPreview, 400);
    return () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
    };
  }, [filters, matchType, runPreview]);

  const addFilterRow = () =>
    setFilters((prev) => [...prev, emptyFilter()]);

  const updateFilter = (i: number, patch: Partial<Filter>) =>
    setFilters((prev) => prev.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));

  const removeFilter = (i: number) =>
    setFilters((prev) => (prev.length === 1 ? prev : prev.filter((_, idx) => idx !== i)));

  const handleSave = async () => {
    if (!name.trim()) {
      showError("Segment name is required");
      return;
    }
    const vf = validFilters();
    if (vf.length === 0) {
      showError("Add at least one valid filter");
      return;
    }
    setSaving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/crm/segments", {
        method: "POST",
        headers,
        body: JSON.stringify({
          id: editingId || undefined,
          name: name.trim(),
          description: description.trim() || null,
          filters: vf,
          match_type: matchType,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        showSuccess(editingId ? "Segment updated" : "Segment created");
        closeForm();
        fetchSegments();
      } else {
        showError(json.error || "Failed to save segment");
      }
    } catch {
      showError("Network error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, segName: string) => {
    if (!confirm(`Delete segment "${segName}"? This does not delete any leads.`)) return;
    setDeletingId(id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/crm/segments?id=${id}`, {
        method: "DELETE",
        headers,
      });
      if (res.ok) {
        showSuccess("Segment deleted");
        setSegments((prev) => prev.filter((s) => s.id !== id));
      } else {
        const json = await res.json().catch(() => ({}));
        showError(json.error || "Failed to delete");
      }
    } catch {
      showError("Network error");
    } finally {
      setDeletingId(null);
    }
  };

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40"
        style={{ right: 366 }}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-white/[0.10] bg-[#1a1a1a] shadow-2xl"
        style={{ right: 374, width: 380, top: 68, bottom: 200 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07] shrink-0">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-white/50" />
            <p className="text-[13px] font-heading font-semibold text-white">Lead Segments</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-white/40 hover:text-white hover:bg-white/[0.07] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          <div className="space-y-3 px-3 py-3">

            {/* Error / success banners */}
            {error && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-body">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {error}
              </div>
            )}
            {success && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-body">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {success}
              </div>
            )}

            {/* Create button or editor */}
            {!formOpen ? (
              <button
                onClick={openCreateForm}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/10 text-white text-xs font-heading font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New Segment
              </button>
            ) : (
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-heading font-semibold text-white/50 uppercase tracking-wider">
                    {editingId ? "Edit Segment" : "New Segment"}
                  </p>
                  <button
                    onClick={closeForm}
                    className="p-0.5 rounded text-white/30 hover:text-white/70 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Segment name"
                  className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm font-body text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 transition-colors"
                />

                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description (optional)"
                  className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-xs font-body text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 transition-colors"
                />

                {/* Match type */}
                <div>
                  <p className="text-[9px] font-heading font-semibold text-white/40 uppercase tracking-wider mb-1.5">
                    Match
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setMatchType("all")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-body border transition-colors ${
                        matchType === "all"
                          ? "bg-white/10 border-white/20 text-white"
                          : "border-white/[0.07] text-white/50 hover:text-white/80 hover:border-white/15"
                      }`}
                    >
                      All filters
                    </button>
                    <button
                      onClick={() => setMatchType("any")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-body border transition-colors ${
                        matchType === "any"
                          ? "bg-white/10 border-white/20 text-white"
                          : "border-white/[0.07] text-white/50 hover:text-white/80 hover:border-white/15"
                      }`}
                    >
                      Any filter
                    </button>
                  </div>
                </div>

                {/* Filters */}
                <div>
                  <p className="text-[9px] font-heading font-semibold text-white/40 uppercase tracking-wider mb-1.5">
                    Filters
                  </p>
                  <div className="space-y-1.5">
                    {filters.map((f, i) => {
                      const op = OPERATOR_OPTIONS.find((o) => o.value === f.operator);
                      return (
                        <div key={i} className="flex items-center gap-1">
                          <select
                            value={f.field}
                            onChange={(e) => updateFilter(i, { field: e.target.value })}
                            className="bg-white/[0.04] border border-white/[0.08] rounded-md px-1.5 py-1.5 text-[11px] font-body text-white focus:outline-none focus:border-white/25 w-[90px] shrink-0"
                          >
                            {FIELD_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-[#1a1a1a]">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <select
                            value={f.operator}
                            onChange={(e) => updateFilter(i, { operator: e.target.value })}
                            className="bg-white/[0.04] border border-white/[0.08] rounded-md px-1.5 py-1.5 text-[11px] font-body text-white focus:outline-none focus:border-white/25 w-[90px] shrink-0"
                          >
                            {OPERATOR_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-[#1a1a1a]">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={f.value}
                            onChange={(e) => updateFilter(i, { value: e.target.value })}
                            disabled={!op?.needsValue}
                            placeholder={op?.needsValue ? "value" : "—"}
                            className="flex-1 min-w-0 bg-white/[0.04] border border-white/[0.08] rounded-md px-2 py-1.5 text-[11px] font-body text-white placeholder:text-white/25 focus:outline-none focus:border-white/25 disabled:opacity-40"
                          />
                          <button
                            onClick={() => removeFilter(i)}
                            disabled={filters.length === 1}
                            className="p-1 rounded text-white/25 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    onClick={addFilterRow}
                    className="mt-1.5 flex items-center gap-1 text-[11px] font-heading font-semibold text-white/50 hover:text-white transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    Add filter
                  </button>
                </div>

                {/* Preview count */}
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-white/[0.03] border border-white/[0.05]">
                  <span className="text-[10px] font-heading font-semibold text-white/40 uppercase tracking-wider">
                    Preview
                  </span>
                  <span className="text-[12px] font-heading font-semibold text-white">
                    {previewing ? (
                      <Loader2 className="w-3 h-3 animate-spin inline" />
                    ) : previewCount !== null ? (
                      `${previewCount} lead${previewCount === 1 ? "" : "s"}`
                    ) : (
                      "—"
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={handleSave}
                    disabled={saving || !name.trim()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/10 text-white text-xs font-heading font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                    {editingId ? "Update" : "Create"}
                  </button>
                  <button
                    onClick={closeForm}
                    className="px-3 py-1.5 rounded-lg text-white/40 hover:text-white text-xs font-heading font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Segment list */}
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-5 h-5 animate-spin text-white/40" />
              </div>
            ) : segments.length === 0 ? (
              <div className="rounded-xl border border-white/[0.07] p-8 text-center">
                <Users className="w-7 h-7 text-white/[0.12] mx-auto mb-3" />
                <p className="text-[13px] font-heading font-semibold text-white mb-1">No segments yet</p>
                <p className="text-xs font-body text-white/50">Group leads dynamically by filter.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {segments.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-[13px] font-heading font-semibold text-white truncate">{s.name}</p>
                          <span className={`text-[9px] font-heading font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0 ${
                            s.match_type === "all"
                              ? "text-emerald-400 bg-emerald-500/10"
                              : "text-amber-400 bg-amber-500/10"
                          }`}>
                            {s.match_type}
                          </span>
                        </div>
                        {s.description && (
                          <p className="text-[11px] font-body text-white/50 mt-0.5 truncate">{s.description}</p>
                        )}
                        <div className="flex items-center gap-3 mt-1.5">
                          <span className="flex items-center gap-1 text-[10px] font-body text-white/50">
                            <Users className="w-3 h-3" />
                            {s.lead_count ?? 0} leads
                          </span>
                          <span className="flex items-center gap-1 text-[10px] font-body text-white/50">
                            <FilterIcon className="w-3 h-3" />
                            {(s.filters || []).length} filter{(s.filters || []).length === 1 ? "" : "s"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={() => openEditForm(s)}
                          className="p-1.5 rounded-md hover:bg-white/[0.07] text-white/40 hover:text-white transition-colors"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(s.id, s.name)}
                          disabled={deletingId === s.id}
                          className="p-1.5 rounded-md hover:bg-red-500/10 text-white/25 hover:text-red-400 transition-colors disabled:opacity-40"
                          title="Delete"
                        >
                          {deletingId === s.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="h-2" />
          </div>
        </div>
      </div>
    </>
  );
}
