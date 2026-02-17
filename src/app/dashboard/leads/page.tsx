"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Lead } from "@/lib/supabase";
import LeadsTable from "@/components/LeadsTable";
import { Users, Download, ArrowRight, MessageSquare } from "lucide-react";

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchLeads() {
      const { data } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });

      if (data) setLeads(data);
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

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-32" />
          <div className="h-64 bg-surface rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-text-primary">Leads</h1>
          <p className="text-text-secondary text-sm mt-1">
            Your prospect database powered by ProspectIQ
          </p>
        </div>
        {leads.length > 0 && (
          <button onClick={exportCSV} className="btn-secondary flex items-center gap-2 text-sm">
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        )}
      </div>

      {leads.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <Users className="w-12 h-12 text-text-tertiary mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-text-primary mb-2">
            No leads yet
          </h2>
          <p className="text-text-secondary text-sm max-w-md mx-auto mb-6">
            Go to Chat and ask Ultron to find prospects. Leads will appear here automatically.
          </p>
          <Link
            href="/dashboard/chat?department=sales"
            className="btn-primary inline-flex items-center gap-2 text-sm"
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
