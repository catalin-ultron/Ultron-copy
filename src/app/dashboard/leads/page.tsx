"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Lead } from "@/lib/supabase";
import LeadsTable from "@/components/LeadsTable";
import { Target, Download, ArrowRight, MessageSquare, Users, TrendingUp } from "lucide-react";

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchLeads() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      // Read via API route — uses service role key to bypass RLS
      try {
        const res = await fetch("/api/mc/leads", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.ok) {
          const json = await res.json();
          setLeads(json.leads || []);
        }
      } catch {
        // Fallback to direct Supabase read
        const { data } = await supabase
          .from("leads")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false });
        if (data) setLeads(data);
      }
      setLoading(false);
    }
    fetchLeads();
  }, []);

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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Leads</h1>
          <p className="text-[rgba(255,255,255,0.55)] text-sm mt-1">
            Prospect pipeline — sourced and scored by your agents
          </p>
        </div>
        {leads.length > 0 && (
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        )}
      </div>

      {/* Lead Stats */}
      {leads.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">Total Leads</span>
            </div>
            <div className="text-xl font-heading font-bold text-white">{leads.length}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Target className="w-3.5 h-3.5 text-[#DA4E24]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">New</span>
            </div>
            <div className="text-xl font-heading font-bold text-[#DA4E24]">{newLeads}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-3.5 h-3.5 text-[#34C759]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">Hot (80+)</span>
            </div>
            <div className="text-xl font-heading font-bold text-[#34C759]">{hotLeads}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <MessageSquare className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">Engaged</span>
            </div>
            <div className="text-xl font-heading font-bold text-white">{replied}</div>
          </div>
        </div>
      )}

      {leads.length === 0 ? (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
          <Target className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
          <h2 className="text-lg font-heading font-semibold text-white mb-2">No leads yet</h2>
          <p className="text-[rgba(255,255,255,0.55)] text-sm max-w-md mx-auto mb-6">
            Your agents will populate leads here as they prospect. You can also ask Ultron to find leads via Chat.
          </p>
          <Link
            href="/dashboard/chat?department=sales"
            className="inline-flex items-center gap-2 text-sm px-4 py-2 rounded-xl bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all"
          >
            <MessageSquare className="w-4 h-4" />
            Find leads with Ultron
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <LeadsTable leads={leads} />
      )}
    </div>
  );
}
