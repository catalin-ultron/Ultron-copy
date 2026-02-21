import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

export const runtime = "nodejs";

export async function POST() {
  try {
    const cookieStore = cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      }
    );

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
      return Response.json(
        { error: "Stripe not configured. Set STRIPE_SECRET_KEY in your environment variables." },
        { status: 400 }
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
        { error: "Failed to fetch from Stripe. Check your STRIPE_SECRET_KEY." },
        { status: 502 }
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
        product: charge.description || "Stripe Charge",
        source: "stripe",
        date: new Date(charge.created * 1000).toISOString(),
        metadata: {
          currency: charge.currency,
          status: charge.status,
          customer_id: charge.customer,
        },
      }));

      const { error: insertError } = await supabase.from("mc_revenue").insert(rows);

      if (insertError) {
        return Response.json({ error: insertError.message }, { status: 500 });
      }
    }

    // Update revenue metric
    const { data: allRevenue } = await supabase
      .from("mc_revenue")
      .select("amount")
      .eq("user_id", userId);

    const totalRevenue = (allRevenue || []).reduce(
      (sum: number, r: { amount: number }) => sum + r.amount,
      0
    ) / 100;

    await supabase.from("mc_metrics").upsert(
      { user_id: userId, key: "revenue", value: totalRevenue, updated_at: new Date().toISOString() },
      { onConflict: "user_id,key" }
    );

    return Response.json({ ok: true, synced: newCharges.length, total: totalRevenue });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Revenue sync error:", msg);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
