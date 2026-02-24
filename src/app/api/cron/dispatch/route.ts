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

export async function POST(req: Request) {
  try {
    // ── Auth ──
    const secret = req.headers.get("x-webhook-secret");
    if (secret !== webhookSecret) {
      console.log(`[dispatch] AUTH FAILED — got secret "${(secret || "").substring(0, 8)}..." expected "${webhookSecret.substring(0, 8)}..."`);
      return Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: corsHeaders }
      );
    }

    const body = await req.json();
    const { archetype } = body as { archetype?: string };
    console.log(`[dispatch] archetype requested: ${archetype}`);

    if (!archetype) {
      return Response.json(
        { error: "archetype is required (sentinel, cortex, specter, striker, pulse)" },
        { status: 400, headers: corsHeaders }
      );
    }

    // ── Service role client (bypasses RLS) ──
    console.log(`[dispatch] supabaseUrl: ${supabaseUrl}`);
    console.log(`[dispatch] serviceRoleKey: ${serviceRoleKey ? `set (${serviceRoleKey.substring(0, 20)}...)` : "MISSING"}`);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    // ── Query ALL profiles — no filters except workspace_code exists ──
    const { data: allProfiles, error: profilesError } = await supabase
      .from("profiles")
      .select("id, workspace_code, full_name, business_name, website_url, business_description, icp_description, platforms, voice_tone");

    console.log(`[dispatch] profiles query error: ${profilesError ? profilesError.message : "none"}`);
    console.log(`[dispatch] profiles query returned: ${allProfiles ? allProfiles.length : "null"} rows`);

    if (profilesError) {
      console.error("[dispatch] profiles query FAILED:", profilesError.message, profilesError.code, profilesError.details);
      return Response.json(
        { error: "Database error: " + profilesError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    if (!allProfiles || allProfiles.length === 0) {
      console.log(`[dispatch] WARNING: profiles table returned 0 rows — table may be empty or service key is wrong`);
      return Response.json({ dispatches: [], count: 0 }, { headers: corsHeaders });
    }

    // Filter to only profiles with a workspace_code (in JS, not SQL — more reliable)
    const profilesWithWs = allProfiles.filter(
      (p: Record<string, unknown>) => p.workspace_code && String(p.workspace_code).trim().length > 0
    );

    console.log(`[dispatch] profiles with workspace_code: ${profilesWithWs.length} out of ${allProfiles.length} total`);

    // Log first few profiles for debugging
    for (const p of profilesWithWs.slice(0, 5)) {
      console.log(`[dispatch]   → ws=${p.workspace_code} user=${String(p.id).substring(0, 8)}... name=${p.full_name || p.business_name || "?"}`);
    }

    if (profilesWithWs.length === 0) {
      console.log(`[dispatch] WARNING: 0 profiles have workspace_code set`);
      return Response.json({ dispatches: [], count: 0 }, { headers: corsHeaders });
    }

    // ── Also check if any agent rows exist for this archetype ──
    const { data: agents } = await supabase
      .from("agents")
      .select("id, user_id, name, agent_type, status, config")
      .eq("config->>archetype", archetype);

    const agentUserIds = new Set((agents || []).map((a: { user_id: string }) => a.user_id));
    console.log(`[dispatch] agent rows for ${archetype}: ${agents?.length || 0}`);

    // ── Build dispatch list — ALL users get served ──
    const defaultName = archetype.charAt(0).toUpperCase() + archetype.slice(1);
    const ARCHETYPE_TYPES: Record<string, string> = {
      cortex: "Research & Intelligence",
      specter: "Outreach & Lead Gen",
      striker: "Sales & Deal Tracking",
      pulse: "Content & Social Media",
      sentinel: "Infrastructure & Monitoring",
    };
    const defaultType = ARCHETYPE_TYPES[archetype] || archetype;

    const dispatches = profilesWithWs.map((profile: Record<string, unknown>) => {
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
    });

    console.log(`[dispatch] RESULT: archetype=${archetype} → ${dispatches.length} users (${agentUserIds.size} with agent rows, ${dispatches.length - agentUserIds.size} using defaults)`);

    return Response.json(
      { dispatches, count: dispatches.length },
      { headers: corsHeaders }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[dispatch] UNCAUGHT ERROR:", msg);
    return Response.json(
      { error: "Server error: " + msg },
      { status: 500, headers: corsHeaders }
    );
  }
}
