import { createClient } from "@supabase/supabase-js";
import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "edge";

const getCorsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-webhook-secret",
};

/**
 * GET /api/mc/activity?agent=cortex&since=<iso>&limit=50
 * Used by AgentLivePanel to poll for new activities.
 * Authenticated via Bearer token (user session).
 */
export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");
    if (!accessToken) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: getCorsHeaders });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anonClient = createClient<any>(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(accessToken);
    if (authError || !user) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: getCorsHeaders });
    }

    const url = new URL(req.url);
    const agent = url.searchParams.get("agent") || "";
    const since = url.searchParams.get("since") || new Date(0).toISOString();
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 100);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const serviceClient = createClient<any>(supabaseUrl, supabaseServiceKey);
    let query = serviceClient
      .from("activity_feed")
      .select("id, title, description, created_at")
      .eq("user_id", user.id)
      .gt("created_at", since)
      .order("created_at", { ascending: true })
      .limit(limit);

    if (agent) {
      query = query.ilike("title", `[${agent}]%`);
    }

    const { data, error } = await query;
    if (error) {
      return Response.json({ error: error.message }, { status: 500, headers: getCorsHeaders });
    }

    const sep = " — ";
    const activities = (data || []).map((row: { id: string; title: string; description: string; created_at: string }) => {
      const titleStr = row.title;
      const descStr = row.description;
      const agentMatch = titleStr.match(/^\[([^\]]+)\]\s*(.*)/);
      const parsedAgent = agentMatch?.[1] || agent;
      const parsedAction = agentMatch?.[2] || titleStr;
      let parsedDetail: string | null = null;
      if (descStr && descStr !== titleStr) {
        const sepIdx = descStr.indexOf(sep);
        if (sepIdx >= 0) parsedDetail = descStr.slice(sepIdx + sep.length);
      }
      return { id: row.id, agent: parsedAgent, action: parsedAction, detail: parsedDetail, created_at: row.created_at };
    });

    return Response.json({ activities }, { headers: getCorsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[mc/activity GET] Error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: getCorsHeaders });
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    const { agent, action, detail } = body as {
      agent: string;
      action: string;
      detail?: string;
    };

    console.log(`[mc/activity] workspace: ${body.workspace_code}, agent: ${agent}, action: ${action}`);

    if (!agent || !action) {
      return Response.json(
        { error: "agent and action are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const title = `[${agent}] ${action}`;
    const description = detail ? `${title} — ${detail}` : title;

    const { error: insertError } = await supabase.from("activity_feed").insert({
      user_id: userId,
      title,
      activity_type: "agent",
      description,
      created_at: new Date().toISOString(),
    });

    if (insertError) {
      console.error(`[mc/activity] insert error:`, insertError.message);
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    console.log(`[mc/activity] saved: "${title}" for user ${userId.substring(0, 8)}...`);
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
