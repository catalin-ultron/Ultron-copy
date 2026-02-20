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

    const { id } = body as { id: string };

    if (!id) {
      return Response.json(
        { error: "id is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { workspace_code, id: leadId, ...updateFields } = body;

    const { error: updateError } = await supabase
      .from("leads")
      .update(updateFields)
      .eq("id", leadId)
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
