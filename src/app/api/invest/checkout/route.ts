export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

const ALLOWED_TIERS = new Set([500, 1000, 5000, 10000, 25000]);
const MIN_AMOUNT = 500;
const MAX_AMOUNT = 1_000_000;

function getAdmin() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY not configured");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey);
}

export async function POST(req: Request) {
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
      apiVersion: "2026-01-28.clover",
    });

    const body = await req.json().catch(() => ({}));
    const full_name = typeof body.full_name === "string" ? body.full_name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const tier = Number(body.tier);

    if (!full_name) return Response.json({ error: "Full name is required" }, { status: 400 });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: "Valid email is required" }, { status: 400 });
    }
    if (!Number.isFinite(tier) || tier < MIN_AMOUNT || tier > MAX_AMOUNT) {
      return Response.json({ error: `Amount must be between $${MIN_AMOUNT} and $${MAX_AMOUNT.toLocaleString()}` }, { status: 400 });
    }
    const isStandardTier = ALLOWED_TIERS.has(tier);

    const pmcId = process.env.STRIPE_PAYMENT_METHOD_CONFIG_ID;
    if (!pmcId) {
      return Response.json({ error: "Stripe payment method configuration not set" }, { status: 503 });
    }

    const admin = getAdmin();

    const { data: commitment, error: insertError } = await admin
      .from("investor_commitments")
      .insert({
        full_name,
        email,
        amount_usd: tier,
        is_standard_tier: isStandardTier,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertError || !commitment) {
      console.error("[Invest Checkout] insert failed:", insertError?.message);
      return Response.json({ error: "Failed to record commitment" }, { status: 500 });
    }

    const origin = new URL(req.url).origin;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_configuration: pmcId,
      customer_email: email,
      billing_address_collection: "required",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Ultron SAFE — Pre-Seed Commitment",
              description: `Standard SAFE (YC 2024) · $7M pre-money cap · ${full_name}`,
            },
            unit_amount: Math.round(tier * 100),
          },
          quantity: 1,
        },
      ],
      success_url: `${origin}/deal/thank-you?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/deal#commit`,
      metadata: {
        source: "investor_commitment",
        commitment_id: commitment.id,
        full_name,
        email,
        amount_usd: String(tier),
      },
      payment_intent_data: {
        metadata: {
          source: "investor_commitment",
          commitment_id: commitment.id,
        },
      },
    });

    await admin
      .from("investor_commitments")
      .update({ stripe_session_id: session.id })
      .eq("id", commitment.id);

    return Response.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Invest Checkout] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
