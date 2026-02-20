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

    const { agent, action, category, prediction, status, outcome, autoVerify } = body as {
      agent: string;
      action: string;
      category: string;
      prediction?: string;
      status?: string;
      outcome?: string;
      autoVerify?: { type: string; checkAfterMs: number };
    };

    if (!agent || !action || !category) {
      return Response.json(
        { error: "agent, action, and category are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const { data, error: insertError } = await supabase
      .from("mc_action_logs")
      .insert({
        user_id: userId,
        agent,
        action,
        category,
        prediction: prediction ?? null,
        status: status ?? "pending",
        outcome: outcome ?? null,
        auto_verify: autoVerify ?? null,
      })
      .select("id")
      .single();

    if (insertError) {
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return Response.json({ ok: true, id: data.id }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
