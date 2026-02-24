import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "edge";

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
