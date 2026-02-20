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
    const { userId, supabase } = auth;

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
      return Response.json(
        { error: "Stripe not configured" },
        { status: 500, headers: corsHeaders }
      );
    }

    // Fetch charges from last 30 days
    const thirtyDaysAgo = Math.floor((Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000);

    const stripeRes = await fetch(
      `https://api.stripe.com/v1/charges?created[gte]=${thirtyDaysAgo}&limit=100`,
      {
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
        },
      }
    );

    if (!stripeRes.ok) {
      const stripeError = await stripeRes.text();
      console.error("Stripe API error:", stripeError);
      return Response.json(
        { error: "Failed to fetch from Stripe" },
        { status: 502, headers: corsHeaders }
      );
    }

    const stripeData = await stripeRes.json();
    const charges = stripeData.data as Array<{
      id: string;
      amount: number;
      currency: string;
      status: string;
      created: number;
      customer: string | null;
      description: string | null;
    }>;

    // Get existing stripe_payment_ids to deduplicate
    const { data: existingRecords } = await supabase
      .from("mc_revenue")
      .select("stripe_payment_id")
      .eq("user_id", userId);

    const existingIds = new Set(
      (existingRecords ?? []).map((r: { stripe_payment_id: string }) => r.stripe_payment_id)
    );

    const newCharges = charges.filter((c) => !existingIds.has(c.id));

    if (newCharges.length > 0) {
      const rows = newCharges.map((charge) => ({
        user_id: userId,
        stripe_payment_id: charge.id,
        amount: charge.amount,
        currency: charge.currency,
        status: charge.status,
        customer_id: charge.customer,
        description: charge.description,
        charge_date: new Date(charge.created * 1000).toISOString(),
      }));

      const { error: insertError } = await supabase.from("mc_revenue").insert(rows);

      if (insertError) {
        return Response.json(
          { error: insertError.message },
          { status: 500, headers: corsHeaders }
        );
      }
    }

    return Response.json(
      { ok: true, synced: newCharges.length },
      { headers: corsHeaders }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
