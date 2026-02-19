import Stripe from "stripe";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

async function getAuthClient(req: Request): Promise<{ client: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { client, user };
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return { client, user };
  return null;
}

export async function POST(req: Request) {
  try {
    const auth = await getAuthClient(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { client: db, user } = auth;
    const meta = user.user_metadata || {};

    let customerId = meta.stripe_customer_id;

    // Create Stripe customer if needed
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: meta.full_name || undefined,
        metadata: { user_id: user.id },
      });
      customerId = customer.id;

      // Save stripe_customer_id to user_metadata
      await db.auth.updateUser({ data: { stripe_customer_id: customerId } });
    }

    const priceId = process.env.STRIPE_MAX_PRICE_ID;
    if (!priceId) {
      return Response.json({ error: "Stripe price not configured" }, { status: 503 });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: "https://app.51ultron.com/dashboard/settings?upgraded=true",
      cancel_url: "https://app.51ultron.com/dashboard/settings",
      metadata: { user_id: user.id },
    });

    return Response.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Stripe Checkout] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
