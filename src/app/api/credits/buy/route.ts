export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient, User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function getAuth(req: Request): Promise<{ db: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return { db: client, user };
  return null;
}

const PRICE_MAP: Record<number, string | undefined> = {
  10: process.env.STRIPE_CREDITS_10_PRICE_ID,
  25: process.env.STRIPE_CREDITS_25_PRICE_ID,
  50: process.env.STRIPE_CREDITS_50_PRICE_ID,
};

export async function POST(req: Request) {
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
      apiVersion: "2026-01-28.clover",
    });

    const auth = await getAuth(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { db, user } = auth;
    const body = await req.json();
    const amount = body.amount as number;

    if (![10, 25, 50].includes(amount)) {
      return Response.json({ error: "Invalid amount. Choose 10, 25, or 50." }, { status: 400 });
    }

    const priceId = PRICE_MAP[amount];
    if (!priceId) {
      return Response.json({ error: "Price not configured for this amount" }, { status: 503 });
    }

    // Get or create Stripe customer
    const { data: profile } = await db
      .from("profiles")
      .select("stripe_customer_id, full_name")
      .eq("id", user.id)
      .single();

    let customerId = profile?.stripe_customer_id;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: profile?.full_name || undefined,
        metadata: { user_id: user.id },
      });
      customerId = customer.id;

      await db
        .from("profiles")
        .update({ stripe_customer_id: customerId })
        .eq("id", user.id);
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer: customerId,
      billing_address_collection: "required",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: "https://app.51ultron.com/dashboard/settings?credits=added",
      cancel_url: "https://app.51ultron.com/dashboard/settings",
      metadata: {
        user_id: user.id,
        credit_amount: String(amount),
      },
    });

    return Response.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Credits Buy] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
