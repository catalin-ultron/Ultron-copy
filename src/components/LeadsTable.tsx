"use client";

import { useState } from "react";
import { Lead } from "@/lib/supabase";
import { cn, formatDate, getStatusColor } from "@/lib/utils";
import ActivityTimeline from "@/components/crm/ActivityTimeline";
import {
  ChevronUp,
  ChevronDown,
  ExternalLink,
  X,
  Mail,
  Building2,
  MapPin,
  Users,
  Globe,
} from "lucide-react";

type SortKey = "name" | "company" | "score" | "status" | "created_at";
type SortDir = "asc" | "desc";

type LeadsTableProps = {
  leads: Lead[];
};

export default function LeadsTable({ leads }: LeadsTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [scoreRange] = useState<[number, number]>([0, 100]);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const filtered = leads
    .filter((l) => statusFilter === "all" || l.status === statusFilter)
    .filter((l) => l.score >= scoreRange[0] && l.score <= scoreRange[1]);

  const sorted = [...filtered].sort((a, b) => {
    const aVal = a[sortKey];
    const bVal = b[sortKey];
    if (aVal == null && bVal == null) return 0;
    if (aVal == null) return 1;
    if (bVal == null) return -1;
    if (typeof aVal === "number" && typeof bVal === "number") {
      return sortDir === "asc" ? aVal - bVal : bVal - aVal;
    }
    return sortDir === "asc"
      ? String(aVal).localeCompare(String(bVal))
      : String(bVal).localeCompare(String(aVal));
  });

  const statuses = ["all", "new", "enriched", "emailed", "replied", "meeting", "closed", "lost"];

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return <ChevronUp className="w-3 h-3 opacity-20" />;
    return sortDir === "asc" ? (
      <ChevronUp className="w-3 h-3 text-primary" />
    ) : (
      <ChevronDown className="w-3 h-3 text-primary" />
    );
  };

  function getScoreColor(score: number) {
    if (score >= 80) return "text-success bg-success/10 border-success/20";
    if (score >= 50) return "text-warning bg-warning/10 border-warning/20";
    return "text-text-tertiary bg-surface border-border";
  }

  return (
    <>
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 bg-surface rounded-lg border border-border">
          {statuses.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                "px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors capitalize",
                statusFilter === s
                  ? "bg-primary/10 text-primary border border-primary/20"
                  : "text-text-tertiary hover:text-text-secondary border border-transparent"
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <span className="text-xs text-text-tertiary">
          {sorted.length} lead{sorted.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {[
                  { key: "name" as SortKey, label: "Name" },
                  { key: "company" as SortKey, label: "Company" },
                  { key: "score" as SortKey, label: "Score" },
                  { key: "status" as SortKey, label: "Status" },
                  { key: "created_at" as SortKey, label: "Added" },
                ].map((col) => (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    className="text-left px-4 py-3 text-xs font-medium text-text-tertiary uppercase tracking-wider cursor-pointer hover:text-text-secondary select-none"
                  >
                    <div className="flex items-center gap-1">
                      {col.label}
                      <SortIcon column={col.key} />
                    </div>
                  </th>
                ))}
                <th className="px-4 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {sorted.map((lead) => {
                const statusColor = getStatusColor(lead.status);
                return (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedLead(lead)}
                    className="hover:bg-surface-hover cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-text-primary">
                          {lead.name || "--"}
                        </p>
                        <p className="text-xs text-text-tertiary">{lead.title || ""}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-text-secondary">{lead.company || "--"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-bold border",
                          getScoreColor(lead.score)
                        )}
                      >
                        {lead.score}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge-${statusColor}`}>{lead.status}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-text-tertiary">
                      {formatDate(lead.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      {lead.linkedin_url && (
                        <a
                          href={lead.linkedin_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-text-tertiary hover:text-primary transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over panel */}
      {selectedLead && (
        <>
          <div
            className="fixed inset-0 bg-black/40 z-40"
            onClick={() => setSelectedLead(null)}
          />
          <div className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-surface border-l border-border z-50 overflow-y-auto">
            <div className="p-6">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h2 className="text-lg font-heading font-semibold text-text-primary">
                    {selectedLead.name || "Unknown"}
                  </h2>
                  <p className="text-sm text-text-secondary">{selectedLead.title}</p>
                </div>
                <button
                  onClick={() => setSelectedLead(null)}
                  className="p-1 text-text-tertiary hover:text-text-primary"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                {selectedLead.company && (
                  <div className="flex items-center gap-3 text-sm">
                    <Building2 className="w-4 h-4 text-text-tertiary" />
                    <span className="text-text-secondary">{selectedLead.company}</span>
                  </div>
                )}
                {selectedLead.email && (
                  <div className="flex items-center gap-3 text-sm">
                    <Mail className="w-4 h-4 text-text-tertiary" />
                    <span className="text-text-secondary">{selectedLead.email}</span>
                  </div>
                )}
                {selectedLead.location && (
                  <div className="flex items-center gap-3 text-sm">
                    <MapPin className="w-4 h-4 text-text-tertiary" />
                    <span className="text-text-secondary">{selectedLead.location}</span>
                  </div>
                )}
                {selectedLead.company_size && (
                  <div className="flex items-center gap-3 text-sm">
                    <Users className="w-4 h-4 text-text-tertiary" />
                    <span className="text-text-secondary">{selectedLead.company_size} employees</span>
                  </div>
                )}
                {selectedLead.industry && (
                  <div className="flex items-center gap-3 text-sm">
                    <Globe className="w-4 h-4 text-text-tertiary" />
                    <span className="text-text-secondary">{selectedLead.industry}</span>
                  </div>
                )}

                <div className="pt-4 border-t border-border">
                  <h3 className="text-sm font-medium text-text-primary mb-2">Score</h3>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-surface rounded-full overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          selectedLead.score >= 80
                            ? "bg-success"
                            : selectedLead.score >= 50
                            ? "bg-warning"
                            : "bg-text-tertiary"
                        )}
                        style={{ width: `${selectedLead.score}%` }}
                      />
                    </div>
                    <span className="text-sm font-mono font-bold text-text-primary">
                      {selectedLead.score}
                    </span>
                  </div>
                </div>

                {selectedLead.research_summary && (
                  <div className="pt-4 border-t border-border">
                    <h3 className="text-sm font-medium text-text-primary mb-2">Research Summary</h3>
                    <p className="text-sm text-text-secondary leading-relaxed">
                      {selectedLead.research_summary}
                    </p>
                  </div>
                )}

                {/* Activity Timeline */}
                <div className="pt-4 border-t border-border">
                  <ActivityTimeline leadId={selectedLead.id} />
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
