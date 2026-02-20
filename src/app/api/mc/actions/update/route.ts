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

    const { id, status, outcome, lessonsLearned } = body as {
      id: string;
      status: string;
      outcome?: string;
      lessonsLearned?: string;
    };

    if (!id || !status) {
      return Response.json(
        { error: "id and status are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const updatePayload: Record<string, unknown> = { status };
    if (outcome !== undefined) {
      updatePayload.outcome = outcome;
    }
    if (lessonsLearned !== undefined) {
      updatePayload.lessons_learned = lessonsLearned;
    }

    const { error: updateError } = await supabase
      .from("mc_action_logs")
      .update(updatePayload)
      .eq("id", id)
      .eq("user_id", userId);

    if (updateError) {
      return Response.json(
        { error: updateError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
