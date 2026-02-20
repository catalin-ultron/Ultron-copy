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

    const { key, value, increment } = body as {
      key: string;
      value?: number;
      increment?: number;
    };

    if (!key) {
      return Response.json(
        { error: "key is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (value === undefined && increment === undefined) {
      return Response.json(
        { error: "Either value or increment is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    let finalValue: number;

    if (value !== undefined) {
      finalValue = value;
    } else {
      // Fetch current value and add increment
      const { data: existing } = await supabase
        .from("mc_metrics")
        .select("value")
        .eq("user_id", userId)
        .eq("key", key)
        .single();

      const current = existing?.value ?? 0;
      finalValue = current + (increment as number);
    }

    const { error: upsertError } = await supabase
      .from("mc_metrics")
      .upsert(
        {
          user_id: userId,
          key,
          value: finalValue,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,key" }
      );

    if (upsertError) {
      return Response.json(
        { error: upsertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return Response.json({ ok: true, value: finalValue }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
