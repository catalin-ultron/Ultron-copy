"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Lead, LeadSegment, EmailSequence, CrmWorkflow } from "@/lib/supabase";
import LeadsTable from "@/components/LeadsTable";
import SegmentBuilder from "@/components/crm/SegmentBuilder";
import EmailSequenceBuilder from "@/components/crm/EmailSequenceBuilder";
import WorkflowBuilder from "@/components/crm/WorkflowBuilder";
import DomainManager from "@/components/crm/DomainManager";
import DeduplicatePanel from "@/components/crm/DeduplicatePanel";
import { DEMO_LEADS, DEMO_SEGMENTS, DEMO_SEQUENCES, DEMO_WORKFLOWS, isDemoDismissed, dismissDemo } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import {
  Target,
  Download,
  Upload,
  Users,
  TrendingUp,
  Filter,
  Mail,
  Zap,
  Copy,
  Plus,
  Loader2,
  Pencil,
  Play,
  Pause,
  Globe,
} from "lucide-react";

type Tab = "leads" | "segments" | "sequences" | "workflows" | "domains";

const TABS: { key: Tab; label: string; icon: typeof Users }[] = [
  { key: "leads", label: "Leads", icon: Users },
  { key: "segments", label: "Segments", icon: Filter },
  { key: "sequences", label: "Sequences", icon: Mail },
  { key: "workflows", label: "Workflows", icon: Zap },
  { key: "domains", label: "Domains", icon: Globe },
];

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("leads");
  const [showDedup, setShowDedup] = useState(false);
  const [usingDemo, setUsingDemo] = useState(false);
  const [importing, setImporting] = useState(false);

  // Segments
  const [segments, setSegments] = useState<LeadSegment[]>([]);
  const [segmentsLoading, setSegmentsLoading] = useState(false);
  const [editingSegment, setEditingSegment] = useState<LeadSegment | undefined>(undefined);
  const [showSegmentBuilder, setShowSegmentBuilder] = useState(false);

  // Sequences
  const [sequences, setSequences] = useState<EmailSequence[]>([]);
  const [sequencesLoading, setSequencesLoading] = useState(false);
  const [editingSequence, setEditingSequence] = useState<EmailSequence | undefined>(undefined);
  const [showSequenceBuilder, setShowSequenceBuilder] = useState(false);

  // Workflows
  const [workflows, setWorkflows] = useState<CrmWorkflow[]>([]);
  const [workflowsLoading, setWorkflowsLoading] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState<CrmWorkflow | undefined>(undefined);
  const [showWorkflowBuilder, setShowWorkflowBuilder] = useState(false);

  // Fetch leads
  useEffect(() => {
    async function fetchLeads() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      let fetchedLeads: Lead[] = [];
      try {
        const res = await fetch("/api/mc/leads", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.ok) {
          const json = await res.json();
          fetchedLeads = json.leads || [];
        }
      } catch {
        const { data } = await supabase
          .from("leads")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false });
        if (data) fetchedLeads = data;
      }

      if (fetchedLeads.length > 0) {
        setLeads(fetchedLeads);
        setUsingDemo(false);
      } else if (!isDemoDismissed("leads")) {
        setLeads(DEMO_LEADS);
        setUsingDemo(true);
      } else {
        setLeads([]);
        setUsingDemo(false);
      }
      setLoading(false);
    }
    fetchLeads();
  }, []);

  // Fetch segments
  const fetchSegments = useCallback(async () => {
    setSegmentsLoading(true);
    try {
      const res = await fetch("/api/crm/segments");
      if (res.ok) {
        const json = await res.json();
        const fetched = json.segments || [];
        setSegments(fetched.length > 0 ? fetched : DEMO_SEGMENTS);
      }
    } catch {
      setSegments(DEMO_SEGMENTS);
    }
    setSegmentsLoading(false);
  }, []);

  // Fetch sequences
  const fetchSequences = useCallback(async () => {
    setSequencesLoading(true);
    try {
      const res = await fetch("/api/crm/sequences");
      if (res.ok) {
        const json = await res.json();
        const fetched = json.sequences || [];
        setSequences(fetched.length > 0 ? fetched : DEMO_SEQUENCES);
      }
    } catch {
      setSequences(DEMO_SEQUENCES);
    }
    setSequencesLoading(false);
  }, []);

  // Fetch workflows
  const fetchWorkflows = useCallback(async () => {
    setWorkflowsLoading(true);
    try {
      const res = await fetch("/api/crm/workflows");
      if (res.ok) {
        const json = await res.json();
        const fetched = json.workflows || [];
        setWorkflows(fetched.length > 0 ? fetched : DEMO_WORKFLOWS);
      }
    } catch {
      setWorkflows(DEMO_WORKFLOWS);
    }
    setWorkflowsLoading(false);
  }, []);

  // Load tab data on switch
  useEffect(() => {
    if (tab === "segments" && segments.length === 0) fetchSegments();
    if (tab === "sequences" && sequences.length === 0) fetchSequences();
    if (tab === "workflows" && workflows.length === 0) fetchWorkflows();
  }, [tab, segments.length, sequences.length, workflows.length, fetchSegments, fetchSequences, fetchWorkflows]);

  // Segment save
  async function handleSaveSegment(data: Partial<LeadSegment>) {
    const res = await fetch("/api/crm/segments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      setShowSegmentBuilder(false);
      setEditingSegment(undefined);
      fetchSegments();
    }
  }

  // Sequence save
  async function handleSaveSequence(data: Partial<EmailSequence>) {
    const res = await fetch("/api/crm/sequences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      setShowSequenceBuilder(false);
      setEditingSequence(undefined);
      fetchSequences();
    }
  }

  // Workflow save
  async function handleSaveWorkflow(data: Partial<CrmWorkflow>) {
    const res = await fetch("/api/crm/workflows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      setShowWorkflowBuilder(false);
      setEditingWorkflow(undefined);
      fetchWorkflows();
    }
  }

  // Deduplicate merge
  async function handleMerge(keepId: string, mergeIds: string[]) {
    const res = await fetch("/api/crm/deduplicate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keep_id: keepId, merge_ids: mergeIds }),
    });
    if (res.ok) {
      // Refresh leads
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        try {
          const lr = await fetch("/api/mc/leads", {
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (lr.ok) {
            const json = await lr.json();
            setLeads(json.leads || []);
          }
        } catch { /* ignore */ }
      }
    }
  }

  function exportCSV() {
    const headers = ["Name", "Email", "Title", "Company", "Score", "Status", "Location", "Industry"];
    const rows = leads.map((l) => [
      l.name || "",
      l.email || "",
      l.title || "",
      l.company || "",
      l.score.toString(),
      l.status,
      l.location || "",
      l.industry || "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ultron-leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importCSV(file: File) {
    setImporting(true);
    try {
      const text = await file.text();
      const lines = text.split("\n").filter((l) => l.trim());
      if (lines.length < 2) { setImporting(false); return; }

      const headers = lines[0].split(",").map((h) => h.replace(/"/g, "").trim().toLowerCase());
      const rows: Partial<Lead>[] = [];

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].match(/(".*?"|[^,]+)/g)?.map((v) => v.replace(/^"|"$/g, "").trim()) || [];
        const row: Record<string, string> = {};
        headers.forEach((h, idx) => { row[h] = values[idx] || ""; });

        rows.push({
          name: row.name || row.full_name || row["full name"] || "",
          email: row.email || row.email_address || "",
          title: row.title || row.job_title || row["job title"] || "",
          company: row.company || row.organization || "",
          phone: row.phone || row.phone_number || "",
          location: row.location || row.city || "",
          industry: row.industry || row.sector || "",
          score: parseInt(row.score || "50") || 50,
          status: (row.status as Lead["status"]) || "new",
          source: row.source || "csv_import",
        });
      }

      if (rows.length === 0) { setImporting(false); return; }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setImporting(false); return; }

      const leadsToInsert = rows
        .filter((r) => r.name || r.email)
        .map((r) => ({ ...r, user_id: session.user.id }));

      const { error } = await supabase.from("leads").insert(leadsToInsert);
      if (error) {
        console.error("CSV import error:", error.message);
      } else {
        // Refresh leads
        const { data } = await supabase
          .from("leads")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false });
        if (data && data.length > 0) {
          setLeads(data);
          setUsingDemo(false);
        }
      }
    } catch (err) {
      console.error("CSV import failed:", err);
    }
    setImporting(false);
  }

  // Computed stats
  const newLeads = leads.filter((l) => l.status === "new").length;
  const hotLeads = leads.filter((l) => l.score >= 80).length;
  const replied = leads.filter((l) => l.status === "replied" || l.status === "meeting").length;

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-32" />
          <div className="h-64 bg-[rgba(255,255,255,0.04)] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Leads</h1>
          <p className="text-[rgba(255,255,255,0.60)] text-sm mt-1">
            Prospect pipeline — sourced and scored by your agents
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowDedup(true)}
            className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.80)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Deduplicate
          </button>
          <label className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.80)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors cursor-pointer">
            {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Import CSV
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) importCSV(file);
                e.target.value = "";
              }}
            />
          </label>
          {leads.length > 0 && (
            <button
              onClick={exportCSV}
              className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.80)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Lead Stats */}
      {leads.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.60)]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading uppercase tracking-wider">Total Leads</span>
            </div>
            <div className="text-xl font-heading font-bold text-white">{leads.length}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Target className="w-3.5 h-3.5 text-[#DA4E24]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading uppercase tracking-wider">New</span>
            </div>
            <div className="text-xl font-heading font-bold text-[#DA4E24]">{newLeads}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-3.5 h-3.5 text-[#34C759]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading uppercase tracking-wider">Hot (80+)</span>
            </div>
            <div className="text-xl font-heading font-bold text-[#34C759]">{hotLeads}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Mail className="w-3.5 h-3.5 text-[rgba(255,255,255,0.60)]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading uppercase tracking-wider">Engaged</span>
            </div>
            <div className="text-xl font-heading font-bold text-white">{replied}</div>
          </div>
        </div>
      )}

      {/* Tab navigation */}
      <div className="flex items-center gap-1 border-b border-[rgba(255,255,255,0.06)] overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all duration-200 border-b-2 -mb-px whitespace-nowrap",
                active
                  ? "text-white border-[#DA4E24]"
                  : "text-[rgba(255,255,255,0.85)] border-transparent hover:text-white",
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Demo banner */}
      {usingDemo && (
        <div className="flex items-center justify-between rounded-xl border border-[#DA4E24]/30 bg-[#DA4E24]/5 px-4 py-3">
          <p className="text-sm text-[rgba(255,255,255,0.80)]">
            <span className="font-heading font-semibold text-[#DA4E24]">Sample data</span> — explore the CRM with demo leads. Your real data will replace this automatically.
          </p>
          <div className="flex items-center gap-2 shrink-0 ml-4">
            <Link
              href="/dashboard/chat?department=sales"
              className="text-xs text-[#DA4E24] hover:text-white border border-[#DA4E24]/30 rounded-lg px-3 py-1.5 hover:bg-[#DA4E24]/10 transition-colors font-medium"
            >
              Start finding leads
            </Link>
            <button
              onClick={() => { dismissDemo("leads"); setUsingDemo(false); setLeads([]); }}
              className="text-xs text-[rgba(255,255,255,0.5)] hover:text-white border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-1.5 hover:bg-[rgba(255,255,255,0.04)] transition-colors font-medium"
            >
              Switch to live
            </button>
          </div>
        </div>
      )}

      {/* ═══ LEADS TAB ═══ */}
      {tab === "leads" && (
        <LeadsTable leads={leads} />
      )}

      {/* ═══ SEGMENTS TAB ═══ */}
      {tab === "segments" && (
        <>
          {showSegmentBuilder ? (
            <SegmentBuilder
              segment={editingSegment}
              onSave={handleSaveSegment}
              onCancel={() => { setShowSegmentBuilder(false); setEditingSegment(undefined); }}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[rgba(255,255,255,0.60)]">
                  Create dynamic lead segments with filters to target specific audiences.
                </p>
                <button
                  onClick={() => { setEditingSegment(undefined); setShowSegmentBuilder(true); }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Segment
                </button>
              </div>

              {segmentsLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-5 h-5 animate-spin text-[rgba(255,255,255,0.60)]" />
                </div>
              ) : segments.length === 0 ? (
                <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
                  <Filter className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
                  <h2 className="text-lg font-heading font-semibold text-white mb-2">No segments yet</h2>
                  <p className="text-[rgba(255,255,255,0.60)] text-sm max-w-md mx-auto">
                    Create segments to group leads by score, status, industry, or any combination of filters.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {segments.map((seg) => (
                    <div
                      key={seg.id}
                      className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-heading font-semibold text-[rgba(255,255,255,0.85)]">{seg.name}</h3>
                          {seg.description && (
                            <p className="text-xs text-[rgba(255,255,255,0.60)] mt-0.5">{seg.description}</p>
                          )}
                          <div className="flex items-center gap-3 mt-2">
                            <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                              {seg.filters?.length || 0} filter{(seg.filters?.length || 0) !== 1 ? "s" : ""}
                            </span>
                            <span className="text-[10px] text-[rgba(255,255,255,0.60)]">|</span>
                            <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                              Match: {seg.match_type}
                            </span>
                            <span className="text-[10px] text-[rgba(255,255,255,0.60)]">|</span>
                            <span className="text-[10px] text-[#DA4E24] font-heading font-semibold uppercase tracking-wider">
                              {seg.lead_count || 0} leads
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => { setEditingSegment(seg); setShowSegmentBuilder(true); }}
                          className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.60)] hover:text-white transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ═══ SEQUENCES TAB ═══ */}
      {tab === "sequences" && (
        <>
          {showSequenceBuilder ? (
            <EmailSequenceBuilder
              sequence={editingSequence}
              onSave={handleSaveSequence}
              onCancel={() => { setShowSequenceBuilder(false); setEditingSequence(undefined); }}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[rgba(255,255,255,0.60)]">
                  Build multi-step email sequences to automate outreach.
                </p>
                <button
                  onClick={() => { setEditingSequence(undefined); setShowSequenceBuilder(true); }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Sequence
                </button>
              </div>

              {sequencesLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-5 h-5 animate-spin text-[rgba(255,255,255,0.60)]" />
                </div>
              ) : sequences.length === 0 ? (
                <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
                  <Mail className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
                  <h2 className="text-lg font-heading font-semibold text-white mb-2">No sequences yet</h2>
                  <p className="text-[rgba(255,255,255,0.60)] text-sm max-w-md mx-auto">
                    Create email sequences with timed follow-ups to nurture leads automatically.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {sequences.map((seq) => {
                    const steps = seq.steps || [];
                    const statusColor =
                      seq.status === "active" ? "text-emerald-400 bg-emerald-500/10" :
                      seq.status === "paused" ? "text-amber-400 bg-amber-500/10" :
                      seq.status === "completed" ? "text-blue-400 bg-blue-500/10" :
                      "text-[rgba(255,255,255,0.60)] bg-white/5";
                    return (
                      <div
                        key={seq.id}
                        className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-heading font-semibold text-[rgba(255,255,255,0.85)]">{seq.name}</h3>
                              <span className={cn("text-[10px] font-heading font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full", statusColor)}>
                                {seq.status}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 mt-2">
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                                {steps.length} step{steps.length !== 1 ? "s" : ""}
                              </span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)]">|</span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                                {seq.enrolled_count || 0} enrolled
                              </span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)]">|</span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                                {seq.reply_count || 0} replies
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => { setEditingSequence(seq); setShowSequenceBuilder(true); }}
                            className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.60)] hover:text-white transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ═══ WORKFLOWS TAB ═══ */}
      {tab === "workflows" && (
        <>
          {showWorkflowBuilder ? (
            <WorkflowBuilder
              workflow={editingWorkflow}
              onSave={handleSaveWorkflow}
              onCancel={() => { setShowWorkflowBuilder(false); setEditingWorkflow(undefined); }}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[rgba(255,255,255,0.60)]">
                  Automate CRM actions with trigger-based workflows.
                </p>
                <button
                  onClick={() => { setEditingWorkflow(undefined); setShowWorkflowBuilder(true); }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Workflow
                </button>
              </div>

              {workflowsLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-5 h-5 animate-spin text-[rgba(255,255,255,0.60)]" />
                </div>
              ) : workflows.length === 0 ? (
                <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
                  <Zap className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
                  <h2 className="text-lg font-heading font-semibold text-white mb-2">No workflows yet</h2>
                  <p className="text-[rgba(255,255,255,0.60)] text-sm max-w-md mx-auto">
                    Create workflows to automatically update leads, create tasks, or send notifications when triggers fire.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {workflows.map((wf) => {
                    const actions = wf.actions || [];
                    const trigger = wf.trigger;
                    const statusColor =
                      wf.status === "active" ? "text-emerald-400 bg-emerald-500/10" :
                      wf.status === "paused" ? "text-amber-400 bg-amber-500/10" :
                      "text-[rgba(255,255,255,0.60)] bg-white/5";
                    const StatusIcon = wf.status === "active" ? Play : wf.status === "paused" ? Pause : Zap;
                    return (
                      <div
                        key={wf.id}
                        className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.15)] transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <StatusIcon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.60)]" />
                              <h3 className="text-sm font-heading font-semibold text-[rgba(255,255,255,0.85)]">{wf.name}</h3>
                              <span className={cn("text-[10px] font-heading font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full", statusColor)}>
                                {wf.status}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 mt-2">
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                                Trigger: {trigger?.type?.replace(/_/g, " ") || "none"}
                              </span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)]">|</span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                                {actions.length} action{actions.length !== 1 ? "s" : ""}
                              </span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)]">|</span>
                              <span className="text-[10px] text-[rgba(255,255,255,0.60)] font-heading uppercase tracking-wider">
                                {wf.run_count || 0} runs
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => { setEditingWorkflow(wf); setShowWorkflowBuilder(true); }}
                            className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.60)] hover:text-white transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ═══ DOMAINS TAB ═══ */}
      {tab === "domains" && <DomainManager open={true} onClose={() => setTab("leads")} />}

      {/* Deduplicate slide-over */}
      {showDedup && (
        <DeduplicatePanel
          onClose={() => setShowDedup(false)}
          onMerge={handleMerge}
        />
      )}
    </div>
  );
}
