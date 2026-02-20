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

    const { title, status, assignee, priority, description } = body as {
      title: string;
      status: string;
      assignee: string;
      priority: string;
      description?: string;
    };

    if (!title || !status || !assignee || !priority) {
      return Response.json(
        { error: "title, status, assignee, and priority are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const { error: insertError } = await supabase.from("mc_tasks").insert({
      user_id: userId,
      title,
      status,
      assignee,
      priority,
      description: description ?? null,
    });

    if (insertError) {
      return Response.json(
        { error: insertError.message },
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
