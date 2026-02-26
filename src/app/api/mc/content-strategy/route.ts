export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { authenticateMcRequest } from "@/lib/mc-auth";

/**
 * POST /api/mc/content-strategy
 *
 * Returns full business context for Pulse so it can create targeted, specific content
 * without asking the user for anything.
 *
 * Auth: x-webhook-secret header + workspace_code in body
 */
export async function POST(req: Request) {
  const auth = await authenticateMcRequest(req);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { userId, supabase } = auth;

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [profileResult, recentContentResult, weekCountResult, memoriesResult, leadsResult] =
    await Promise.all([
      // Business context from profile
      supabase
        .from("profiles")
        .select("full_name, business_name, business_description, website_url, icp_description, platforms, voice_tone")
        .eq("id", userId)
        .single(),

      // Last 10 content pieces (to avoid repeating topics)
      supabase
        .from("content")
        .select("title, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10),

      // Count of content created this week (for run-type rotation)
      supabase
        .from("content")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", weekAgo),

      // Last 10 memory entries (so Pulse can reference real research)
      supabase
        .from("agent_memories")
        .select("text, tags, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10),

      // Last 10 leads (so Pulse can reference real companies and industries)
      supabase
        .from("leads")
        .select("name, company, industry")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

  const profile = profileResult.data;

  return NextResponse.json({
    owner_name: profile?.full_name || null,
    business_name: profile?.business_name || null,
    business_description: profile?.business_description || null,
    website_url: profile?.website_url || null,
    icp_description: profile?.icp_description || null,
    platforms: profile?.platforms || [],
    voice_tone: profile?.voice_tone || null,
    content_this_week_count: weekCountResult.count ?? 0,
    recent_content: (recentContentResult.data || []).map((c: { title: string }) => c.title),
    recent_memory: (memoriesResult.data || []).map((m: { text: string }) => m.text),
    recent_leads: (leadsResult.data || []).map(
      (l: { name: string; company?: string | null; industry?: string | null }) =>
        `${l.name}${l.company ? ` (${l.company})` : ""}${l.industry ? ` — ${l.industry}` : ""}`
    ),
  });
}
