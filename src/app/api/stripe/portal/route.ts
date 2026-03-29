export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import Stripe from "stripe";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { User } from "@supabase/supabase-js";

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

export async function POST(req: Request) {
  const startTime = Date.now();
  console.log("[Stripe Portal] POST request received");
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    console.log("[Stripe Portal] STRIPE_SECRET_KEY present:", !!secretKey, "length:", secretKey?.length || 0);
    if (!secretKey) {
      console.error("[Stripe Portal] STRIPE_SECRET_KEY not configured");
      return Response.json({ error: "Stripe not configured" }, { status: 500 });
    }

    const stripe = new Stripe(secretKey, {
      apiVersion: "2026-01-28.clover",
    });

    const auth = await getAuth(req);
    if (!auth) {
      console.error("[Stripe Portal] Unauthorized — no user session", { elapsed: Date.now() - startTime });
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.log("[Stripe Portal] Authenticated user:", auth.user.id.slice(0, 8));

    const { data: profile, error: profileError } = await auth.db
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", auth.user.id)
      .single();

    if (profileError) {
      console.error("[Stripe Portal] Profile error:", profileError.message, { elapsed: Date.now() - startTime });
      return Response.json({ error: profileError.message }, { status: 500 });
    }

    console.log("[Stripe Portal] Profile lookup:", {
      hasCustomerId: !!profile?.stripe_customer_id,
      customerId: profile?.stripe_customer_id?.slice(0, 10) || null,
    });

    if (!profile?.stripe_customer_id) {
      console.error("[Stripe Portal] No stripe_customer_id for user:", auth.user.id.slice(0, 8));
      return Response.json(
        { error: "No subscription found. Please upgrade first." },
        { status: 400 }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
    const session = await stripe.billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${appUrl}/dashboard`,
    });

    console.log("[Stripe Portal] Session created:", { url: session.url?.slice(0, 50), elapsed: Date.now() - startTime });
    return Response.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Stripe Portal] Error:", msg, { elapsed: Date.now() - startTime });
    return Response.json({ error: msg }, { status: 500 });
  }
}
