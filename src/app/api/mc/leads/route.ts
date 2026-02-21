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

    const { name, source } = body as { name: string; source: string };

    if (!name || !source) {
      return Response.json(
        { error: "name and source are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { workspace_code, ...rest } = body;

    const { error: insertError } = await supabase.from("leads").insert({
      ...rest,
      user_id: userId,
      name,
      source,
      // Provide defaults for NOT NULL columns the agent may omit
      score: rest.score ?? 0,
      status: rest.status ?? "new",
      outreach_history: rest.outreach_history ?? [],
      enrichment_data: rest.enrichment_data ?? {},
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
