import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * Cron Dispatch endpoint — called by OpenClaw cron agents to discover
 * all users who have deployed a given agent archetype.
 *
 * Auth: x-webhook-secret header only (no workspace_code needed)
 *
 * Body: { archetype: "sentinel" }
 *
 * The archetype is an immutable identifier stored in config.archetype
 * when users deploy their squad. Users can freely rename agents —
 * the archetype never changes.
 *
 * Valid archetypes: sentinel, cortex, specter, striker, pulse
 *
 * Returns: { dispatches: [{ workspace_code, agent_name, agent_type, business_context }] }
 */
export async function POST(req: Request) {
  try {
    if (req.headers.get("x-webhook-secret") !== webhookSecret) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: corsHeaders }
      );
    }

    const body = await req.json();
    const { archetype } = body as { archetype?: string };

    if (!archetype) {
      return Response.json(
        { error: "archetype is required (sentinel, cortex, specter, striker, pulse)" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Service role key bypasses RLS — safe here because we authenticate via webhook secret
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    // ── Strategy 1: Find users who have an agent row for this archetype ──
    const { data: agents } = await supabase
      .from("agents")
      .select("id, user_id, name, agent_type, status, config")
      .eq("config->>archetype", archetype);

    const agentUserIds = new Set((agents || []).map((a: { user_id: string }) => a.user_id));

    // ── Strategy 2: Find ALL users with a workspace_code (global crons serve everyone) ──
    const { data: allProfiles, error: profilesError } = await supabase
      .from("profiles")
      .select(
        "id, workspace_code, full_name, business_name, website_url, business_description, icp_description, platforms, voice_tone"
      )
      .not("workspace_code", "is", null);

    if (profilesError) {
      console.error("[dispatch] profiles query error:", profilesError.message);
      return Response.json(
        { error: profilesError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    if (!allProfiles || allProfiles.length === 0) {
      console.log(`[dispatch] No profiles with workspace_code found`);
      return Response.json({ dispatches: [], count: 0 }, { headers: corsHeaders });
    }

    // Default agent name for this archetype (capitalized)
    const defaultName = archetype.charAt(0).toUpperCase() + archetype.slice(1);
    const ARCHETYPE_TYPES: Record<string, string> = {
      cortex: "Research & Intelligence",
      specter: "Outreach & Lead Gen",
      striker: "Sales & Deal Tracking",
      pulse: "Content & Social Media",
      sentinel: "Infrastructure & Monitoring",
    };
    const defaultType = ARCHETYPE_TYPES[archetype] || archetype;

    // Build dispatch list — ALL users get served
    const dispatches = allProfiles
      .map((profile: Record<string, unknown>) => {
        if (!profile.workspace_code) return null;

        // Use custom agent name if user has one, otherwise default
        const agentRow = (agents || []).find(
          (a: { user_id: string }) => a.user_id === profile.id
        );

        return {
          workspace_code: profile.workspace_code,
          agent_name: (agentRow as Record<string, unknown>)?.name || defaultName,
          agent_type: (agentRow as Record<string, unknown>)?.agent_type || defaultType,
          agent_status: (agentRow as Record<string, unknown>)?.status || "sleeping",
          business_context: {
            owner_name: profile.full_name || null,
            business_name: profile.business_name || null,
            website_url: profile.website_url || null,
            business_description: profile.business_description || null,
            icp_description: profile.icp_description || null,
            platforms: profile.platforms || null,
            voice_tone: profile.voice_tone || null,
          },
        };
      })
      .filter(Boolean);

    console.log(`[dispatch] archetype=${archetype} → ${dispatches.length} users (${agentUserIds.size} with agent rows, ${dispatches.length - agentUserIds.size} using defaults)`);

    return Response.json(
      { dispatches, count: dispatches.length },
      { headers: corsHeaders }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Cron dispatch error:", msg);
    return Response.json(
      { error: "Server error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
