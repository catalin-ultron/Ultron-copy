"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Database } from "lucide-react";

interface SeedButtonProps {
  userId: string;
  onSeeded?: () => void;
}

export function SeedButton({ userId, onSeeded }: SeedButtonProps) {
  const [seeding, setSeeding] = useState(false);
  const [seeded, setSeeded] = useState(false);

  const handleSeed = async () => {
    if (seeding || seeded) return;
    setSeeding(true);

    try {
      const now = new Date().toISOString();

      await supabase.from("mc_tasks").insert([
        { user_id: userId, title: "Build landing page v2", description: "", status: "in_progress", priority: "P0", assignee: "Sentinel", created_at: now, updated_at: now },
        { user_id: userId, title: "Research competitor pricing", description: "", status: "inbox", priority: "P1", assignee: "Cortex", created_at: now, updated_at: now },
        { user_id: userId, title: "Draft outreach emails batch 3", description: "", status: "review", priority: "P1", assignee: "Specter", created_at: now, updated_at: now },
        { user_id: userId, title: "Update social media calendar", description: "", status: "inbox", priority: "P2", assignee: "Pulse", created_at: now, updated_at: now },
        { user_id: userId, title: "Close deal with Acme Corp", description: "", status: "in_progress", priority: "P0", assignee: "Striker", created_at: now, updated_at: now },
        { user_id: userId, title: "Optimize API response times", description: "", status: "done", priority: "P1", assignee: "Sentinel", created_at: now, updated_at: now },
      ]);

      await supabase.from("mc_action_logs").insert([
        { user_id: userId, agent: "Specter", action: "Sent 15 personalized outreach emails", category: "outreach", status: "success", prediction: "60% open rate expected", created_at: now },
        { user_id: userId, agent: "Sentinel", action: "Deployed PR #42 — landing page hero section", category: "code", status: "success", created_at: now },
        { user_id: userId, agent: "Cortex", action: "Researched 5 competitor pricing models", category: "research", status: "pending", prediction: "Will find 2 pricing gaps", created_at: now },
        { user_id: userId, agent: "Pulse", action: "Published 3 tweets about product launch", category: "content", status: "partial", outcome: "2/3 gained traction", created_at: now },
        { user_id: userId, agent: "Striker", action: "Scheduled demo with Acme Corp CTO", category: "outreach", status: "pending", created_at: now },
      ]);

      await supabase.from("mc_build_queue").insert([
        { user_id: userId, source_id: "bq-1", title: "Landing page v2", description: "", priority: "P0", status: "in_progress", sort_order: 1, priority_overridden: false, status_overridden: false, created_at: now, updated_at: now },
        { user_id: userId, source_id: "bq-2", title: "API rate limiting", description: "", priority: "P1", status: "queued", sort_order: 2, priority_overridden: false, status_overridden: false, created_at: now, updated_at: now },
        { user_id: userId, source_id: "bq-3", title: "Email template system", description: "", priority: "P1", status: "queued", sort_order: 3, priority_overridden: false, status_overridden: false, created_at: now, updated_at: now },
        { user_id: userId, source_id: "bq-4", title: "Dashboard analytics", description: "", priority: "P2", status: "queued", sort_order: 4, priority_overridden: false, status_overridden: false, created_at: now, updated_at: now },
      ]);

      await supabase.from("mc_metrics").upsert([
        { user_id: userId, key: "emails_sent", value: 147, updated_at: now },
        { user_id: userId, key: "tweets_posted", value: 23, updated_at: now },
        { user_id: userId, key: "products_shipped", value: 3, updated_at: now },
        { user_id: userId, key: "revenue", value: 12500, updated_at: now },
        { user_id: userId, key: "active_tasks", value: 2, updated_at: now },
      ], { onConflict: "user_id,key" });

      await supabase.from("activity_feed").insert([
        { user_id: userId, description: "Sentinel deployed PR #42 to production", created_at: now },
        { user_id: userId, description: "Specter sent outreach batch to 15 leads", created_at: new Date(Date.now() - 60000).toISOString() },
        { user_id: userId, description: "Cortex completed competitor analysis report", created_at: new Date(Date.now() - 120000).toISOString() },
        { user_id: userId, description: "Pulse scheduled 5 tweets for next week", created_at: new Date(Date.now() - 180000).toISOString() },
        { user_id: userId, description: "Striker booked demo with Acme Corp", created_at: new Date(Date.now() - 240000).toISOString() },
      ]);

      setSeeded(true);
      onSeeded?.();
      setTimeout(() => setSeeded(false), 2000);
    } catch (err) {
      console.error("Seed error:", err);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <button
      onClick={handleSeed}
      disabled={seeding}
      className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors disabled:opacity-50"
    >
      <Database className={`w-3.5 h-3.5 ${seeding ? "animate-spin" : ""}`} />
      {seeded ? "Seeded!" : seeding ? "Seeding..." : "Seed Demo Data"}
    </button>
  );
}
