import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "edge";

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
 * all users who have deployed a given agent.
 *
 * Auth: x-webhook-secret header only (no workspace_code needed)
 *
 * Body: { agent_name: "Sentinel" }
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
    const { agent_name } = body as { agent_name?: string };

    if (!agent_name) {
      return Response.json(
        { error: "agent_name is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, supabaseAnonKey);

    // Find all agents matching this name across all users
    const { data: agents, error: agentsError } = await supabase
      .from("agents")
      .select("id, user_id, name, agent_type, status, config")
      .eq("name", agent_name);

    if (agentsError) {
      return Response.json(
        { error: agentsError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    if (!agents || agents.length === 0) {
      return Response.json({ dispatches: [] }, { headers: corsHeaders });
    }

    // Get unique user IDs
    const userIds = Array.from(new Set(agents.map((a: { user_id: string }) => a.user_id)));

    // Fetch profiles for all these users (workspace_code + business context)
    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select(
        "id, workspace_code, full_name, business_name, business_description, icp_description, platforms, voice_tone"
      )
      .in("id", userIds);

    if (profilesError) {
      return Response.json(
        { error: profilesError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    // Build a lookup map
    const profileMap = new Map(
      (profiles || []).map((p: Record<string, unknown>) => [p.id, p])
    );

    // Build dispatch list — only include users with a valid workspace_code
    const dispatches = agents
      .map((agent: Record<string, unknown>) => {
        const profile = profileMap.get(agent.user_id) as Record<string, unknown> | undefined;
        if (!profile || !profile.workspace_code) return null;

        return {
          workspace_code: profile.workspace_code,
          agent_name: agent.name,
          agent_type: agent.agent_type,
          agent_status: agent.status,
          business_context: {
            owner_name: profile.full_name || null,
            business_name: profile.business_name || null,
            business_description: profile.business_description || null,
            icp_description: profile.icp_description || null,
            platforms: profile.platforms || null,
            voice_tone: profile.voice_tone || null,
          },
        };
      })
      .filter(Boolean);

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
