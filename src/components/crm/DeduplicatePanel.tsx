"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import type { Lead } from "@/lib/supabase";
import { formatDate } from "@/lib/utils";
import {
  X,
  CheckCircle2,
  Loader2,
  Merge,
  Users,
} from "lucide-react";

type Props = {
  onClose: () => void;
  onMerge: (keepId: string, mergeIds: string[]) => Promise<void>;
};

type DuplicateCluster = {
  key: string;
  reason: string;
  leads: Lead[];
};

const labelClass =
  "text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold";

const STATUS_COLORS: Record<string, string> = {
  new: "text-blue-400 bg-blue-500/10",
  contacted: "text-amber-400 bg-amber-500/10",
  qualified: "text-emerald-400 bg-emerald-500/10",
  unqualified: "text-red-400 bg-red-500/10",
  nurturing: "text-purple-400 bg-purple-500/10",
  converted: "text-green-400 bg-green-500/10",
  lost: "text-[rgba(255,255,255,0.60)] bg-white/5",
};

function normalizeName(name: string | null): string {
  if (!name) return "";
  return name.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
}

function findDuplicates(leads: Lead[]): DuplicateCluster[] {
  const clusters: DuplicateCluster[] = [];
  const assigned = new Set<string>();

  // Pass 1: Exact email match (case-insensitive)
  const emailMap = new Map<string, Lead[]>();
  for (const lead of leads) {
    if (!lead.email) continue;
    const key = lead.email.toLowerCase().trim();
    if (!emailMap.has(key)) emailMap.set(key, []);
    emailMap.get(key)!.push(lead);
  }
  Array.from(emailMap.entries()).forEach(([email, group]) => {
    if (group.length < 2) return;
    group.forEach((l) => assigned.add(l.id));
    clusters.push({
      key: `email:${email}`,
      reason: `Same email: ${email}`,
      leads: group,
    });
  });

  // Pass 2: Same company + same name (fuzzy) — only for leads not already clustered
  const companyNameMap = new Map<string, Lead[]>();
  for (const lead of leads) {
    if (assigned.has(lead.id)) continue;
    if (!lead.company || !lead.name) continue;
    const companyKey = lead.company.toLowerCase().trim();
    const nameKey = normalizeName(lead.name);
    if (!nameKey) continue;
    const compositeKey = `${companyKey}::${nameKey}`;
    if (!companyNameMap.has(compositeKey)) companyNameMap.set(compositeKey, []);
    companyNameMap.get(compositeKey)!.push(lead);
  }
  Array.from(companyNameMap.entries()).forEach(([, group]) => {
    if (group.length < 2) return;
    group.forEach((l) => assigned.add(l.id));
    clusters.push({
      key: `company-name:${group[0].company}:${group[0].name}`,
      reason: `Same company & name: ${group[0].company} / ${group[0].name}`,
      leads: group,
    });
  });

  return clusters;
}

export default function DeduplicatePanel({ onClose, onMerge }: Props) {
  const [loading, setLoading] = useState(true);
  const [clusters, setClusters] = useState<DuplicateCluster[]>([]);
  const [selectedKeep, setSelectedKeep] = useState<Record<string, string>>({});
  const [merging, setMerging] = useState<string | null>(null);

  const scan = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });

      if (data) {
        const found = findDuplicates(data as Lead[]);
        setClusters(found);

        // Pre-select the first lead (highest score or most recent) in each cluster
        const defaults: Record<string, string> = {};
        for (const cluster of found) {
          const sorted = [...cluster.leads].sort((a, b) => b.score - a.score);
          defaults[cluster.key] = sorted[0].id;
        }
        setSelectedKeep(defaults);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    scan();
  }, [scan]);

  const handleMerge = useCallback(
    async (cluster: DuplicateCluster) => {
      const keepId = selectedKeep[cluster.key];
      if (!keepId) return;
      const mergeIds = cluster.leads.filter((l) => l.id !== keepId).map((l) => l.id);
      setMerging(cluster.key);
      try {
        await onMerge(keepId, mergeIds);
        setClusters((prev) => prev.filter((c) => c.key !== cluster.key));
      } finally {
        setMerging(null);
      }
    },
    [selectedKeep, onMerge],
  );

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-[720px] z-50 flex">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />

      {/* Panel */}
      <div className="relative ml-auto w-full max-w-[720px] bg-[#0A0A0A] border-l border-[rgba(255,255,255,0.08)] flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(255,255,255,0.08)]">
          <div className="flex items-center gap-3">
            <Users size={18} className="text-[#DA4E24]" />
            <h2 className="text-lg font-heading font-semibold text-[rgba(255,255,255,0.85)]">
              Deduplicate Leads
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/5 text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.85)] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <Loader2 size={28} className="text-[#DA4E24] animate-spin" />
              <p className="text-sm text-[rgba(255,255,255,0.80)] font-body">
                Scanning leads for duplicates...
              </p>
            </div>
          ) : clusters.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <CheckCircle2 size={40} className="text-emerald-400" />
              <p className="text-base text-[rgba(255,255,255,0.85)] font-heading font-semibold">
                No duplicates detected
              </p>
              <p className="text-sm text-[rgba(255,255,255,0.60)] font-body">
                All your leads appear to be unique.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm text-[rgba(255,255,255,0.80)] font-body">
                Found {clusters.length} duplicate {clusters.length === 1 ? "group" : "groups"}.
                Select which lead to keep, then merge.
              </p>

              {clusters.map((cluster) => (
                <div
                  key={cluster.key}
                  className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[rgba(255,255,255,0.02)] overflow-hidden"
                >
                  {/* Cluster header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]">
                    <div className="flex items-center gap-2">
                      <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#DA4E24]/20 text-[#DA4E24] text-xs font-heading font-bold shrink-0">
                        {cluster.leads.length}
                      </span>
                      <span className="text-sm text-[rgba(255,255,255,0.85)] font-heading font-semibold">
                        {cluster.leads.length} duplicates found
                      </span>
                    </div>
                    <span className="text-[11px] text-[rgba(255,255,255,0.60)] font-body">
                      {cluster.reason}
                    </span>
                  </div>

                  {/* Lead cards */}
                  <div className="divide-y divide-[rgba(255,255,255,0.08)]">
                    {cluster.leads.map((lead) => {
                      const isSelected = selectedKeep[cluster.key] === lead.id;
                      return (
                        <label
                          key={lead.id}
                          className={`flex items-start gap-4 px-4 py-4 cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-[#DA4E24]/5 border-l-2 border-l-[#DA4E24]"
                              : "hover:bg-white/[0.02] border-l-2 border-l-transparent"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`keep-${cluster.key}`}
                            value={lead.id}
                            checked={isSelected}
                            onChange={() =>
                              setSelectedKeep((prev) => ({ ...prev, [cluster.key]: lead.id }))
                            }
                            className="mt-1 accent-[#DA4E24]"
                          />
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-heading font-semibold text-[rgba(255,255,255,0.85)] truncate">
                                {lead.name || "Unnamed"}
                              </span>
                              {isSelected && (
                                <span className="text-[10px] text-[#DA4E24] font-heading font-bold uppercase tracking-wider">
                                  Keep
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-sm text-[rgba(255,255,255,0.80)] font-body">
                              {lead.email && <span>{lead.email}</span>}
                              {lead.company && (
                                <span className="text-[rgba(255,255,255,0.60)]">
                                  {lead.company}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-xs font-body">
                              <span className="text-[rgba(255,255,255,0.80)]">
                                Score: {lead.score}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                  STATUS_COLORS[lead.status] || "text-[rgba(255,255,255,0.60)] bg-white/5"
                                }`}
                              >
                                {lead.status}
                              </span>
                              <span className="text-[rgba(255,255,255,0.60)]">
                                Created {formatDate(lead.created_at)}
                              </span>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Merge button */}
                  <div className="px-4 py-3 border-t border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]">
                    <button
                      onClick={() => handleMerge(cluster)}
                      disabled={merging === cluster.key || !selectedKeep[cluster.key]}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#DA4E24] hover:bg-[#DA4E24]/90 text-white text-sm font-heading font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <Merge size={14} />
                      {merging === cluster.key
                        ? "Merging..."
                        : `Merge (keep ${
                            cluster.leads.find((l) => l.id === selectedKeep[cluster.key])?.name || "selected"
                          })`}
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
