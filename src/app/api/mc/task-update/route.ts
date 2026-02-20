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

    const { title, status, assignee } = body as {
      title: string;
      status: string;
      assignee?: string;
    };

    if (!title || !status) {
      return Response.json(
        { error: "title and status are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const updatePayload: Record<string, unknown> = { status };
    if (assignee !== undefined) {
      updatePayload.assignee = assignee;
    }

    const { error: updateError } = await supabase
      .from("mc_tasks")
      .update(updatePayload)
      .eq("user_id", userId)
      .eq("title", title);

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
