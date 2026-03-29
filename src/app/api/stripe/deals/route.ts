import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import {
  getOrCreateCustomer,
  createPaymentLink,
  createInvoice,
  sendInvoice,
  createSubscription,
  cancelSubscription,
  getRevenueMetrics,
  getStripeWithKey,
} from "@/lib/stripe-deals";
import { decrypt } from "@/lib/encryption";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch { /* may fail */ }
        },
      },
    },
  );
}

// ─── Amount validation ─────────────────────────────────────────────────────
const MAX_AMOUNT = 50000; // $50,000 per transaction
const MIN_AMOUNT = 0.5;   // $0.50 minimum (Stripe minimum)

function validateAmount(amount: unknown): { valid: boolean; value?: number; error?: string } {
  if (amount === undefined || amount === null) return { valid: false, error: "amount is required" };
  const n = Number(amount);
  if (isNaN(n) || !isFinite(n)) return { valid: false, error: "amount must be a valid number" };
  if (n < MIN_AMOUNT) return { valid: false, error: `amount must be at least $${MIN_AMOUNT}` };
  if (n > MAX_AMOUNT) return { valid: false, error: `amount cannot exceed $${MAX_AMOUNT}. Contact support for larger amounts.` };
  return { valid: true, value: n };
}

// ─── Simple in-memory rate limiter (per user, per action) ──────────────────
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW = 60_000; // 1 minute
const RATE_LIMIT_MAX = 10; // 10 requests per minute per user

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const key = `stripe:${userId}`;
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_LIMIT_MAX;
}

/**
 * POST /api/stripe/deals — Perform Stripe operations on deals
 * Actions: payment_link, invoice, send_invoice, subscribe, cancel_subscription
 */
export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!checkRateLimit(user.id)) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const body = await req.json();
  const { action, deal_id } = body;

  if (!action) {
    return NextResponse.json({ error: "action is required" }, { status: 400 });
  }

  // Validate deal ownership if deal_id provided
  if (deal_id) {
    const { data: deal } = await supabase.from("deals").select("id").eq("id", deal_id).eq("user_id", user.id).single();
    if (!deal) return NextResponse.json({ error: "Deal not found or access denied" }, { status: 403 });
  }

  try {
    switch (action) {
      case "payment_link": {
        const { amount, company, description } = body;
        const amountCheck = validateAmount(amount);
        if (!amountCheck.valid) return NextResponse.json({ error: amountCheck.error }, { status: 400 });
        if (!company) {
          return NextResponse.json({ error: "company is required" }, { status: 400 });
        }
        const result = await createPaymentLink({
          amount: amountCheck.value!,
          dealId: deal_id || "manual",
          company,
          description,
        });

        // Update deal with payment link if deal_id provided
        if (deal_id) {
          await supabase.from("deals").update({
            metadata: { stripe_payment_link: result.url, stripe_payment_link_id: result.id },
          }).eq("id", deal_id).eq("user_id", user.id);
        }

        return NextResponse.json({ url: result.url, id: result.id });
      }

      case "invoice": {
        const { email, name, items, days_until_due } = body;
        if (!email || !items?.length) {
          return NextResponse.json({ error: "email and items[] required" }, { status: 400 });
        }
        // Validate each line item amount
        for (const item of items) {
          const itemCheck = validateAmount(item.amount || item.unit_amount);
          if (!itemCheck.valid) return NextResponse.json({ error: `Invoice item: ${itemCheck.error}` }, { status: 400 });
        }

        const customer = await getOrCreateCustomer(email, name, {
          deal_id: deal_id || "",
          source: "ultron_deals",
        });

        const invoice = await createInvoice({
          customerId: customer.id,
          dealId: deal_id || "manual",
          items,
          daysUntilDue: days_until_due || 30,
        });

        // Update deal with invoice info
        if (deal_id) {
          await supabase.from("deals").update({
            metadata: {
              stripe_customer_id: customer.id,
              stripe_invoice_id: invoice.id,
              stripe_invoice_url: invoice.hosted_invoice_url,
              stripe_invoice_status: invoice.status,
            },
          }).eq("id", deal_id).eq("user_id", user.id);
        }

        return NextResponse.json({
          invoice_id: invoice.id,
          invoice_url: invoice.hosted_invoice_url,
          invoice_pdf: invoice.invoice_pdf,
          status: invoice.status,
          amount_due: (invoice.amount_due || 0) / 100,
          customer_id: customer.id,
        });
      }

      case "send_invoice": {
        const { invoice_id } = body;
        if (!invoice_id) {
          return NextResponse.json({ error: "invoice_id required" }, { status: 400 });
        }
        const sent = await sendInvoice(invoice_id);
        return NextResponse.json({
          status: sent.status,
          invoice_url: sent.hosted_invoice_url,
        });
      }

      case "subscribe": {
        const { email, name, amount, interval, product_name, trial_days } = body;
        const subAmountCheck = validateAmount(amount);
        if (!subAmountCheck.valid) return NextResponse.json({ error: subAmountCheck.error }, { status: 400 });
        if (!email || !interval) {
          return NextResponse.json({ error: "email and interval required" }, { status: 400 });
        }
        if (!["month", "year", "week", "day"].includes(interval)) {
          return NextResponse.json({ error: "interval must be one of: month, year, week, day" }, { status: 400 });
        }

        const customer = await getOrCreateCustomer(email, name, {
          deal_id: deal_id || "",
          source: "ultron_deals",
        });

        const subscription = await createSubscription({
          customerId: customer.id,
          dealId: deal_id || "manual",
          amount: subAmountCheck.value!,
          interval,
          productName: product_name,
          trialDays: trial_days,
        });

        // Update deal with subscription info
        if (deal_id) {
          await supabase.from("deals").update({
            stage: "won",
            probability: 100,
            metadata: {
              stripe_customer_id: customer.id,
              stripe_subscription_id: subscription.id,
              stripe_subscription_status: subscription.status,
              billing_type: "recurring",
              recurring_interval: interval,
            },
          }).eq("id", deal_id).eq("user_id", user.id);
        }

        return NextResponse.json({
          subscription_id: subscription.id,
          status: subscription.status,
          customer_id: customer.id,
          current_period_end: new Date((subscription as unknown as { current_period_end: number }).current_period_end * 1000).toISOString(),
        });
      }

      case "cancel_subscription": {
        const { subscription_id } = body;
        if (!subscription_id) {
          return NextResponse.json({ error: "subscription_id required" }, { status: 400 });
        }
        const canceled = await cancelSubscription(subscription_id);
        return NextResponse.json({ status: canceled.status });
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Stripe operation failed";
    console.error("[Stripe Deals]", action, msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * GET /api/stripe/deals — Revenue metrics from Stripe
 * Uses user's stored Stripe API key from integrations table.
 */
export async function GET() {
  const startTime = Date.now();
  console.log("[Stripe Deals] GET request received");
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    console.log("[Stripe Deals] Unauthorized — no user session");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Stripe Deals] Authenticated user:", user.id.slice(0, 8));

  try {
    // Try to get user's stored Stripe key from integrations table
    let stripeInstance: ReturnType<typeof getStripeWithKey> | undefined = undefined;
    try {
      const adminDb = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
      );
      const { data: integ, error: integErr } = await adminDb
        .from("integrations")
        .select("api_key_encrypted")
        .eq("user_id", user.id)
        .eq("provider", "stripe")
        .eq("status", "active")
        .single();

      console.log("[Stripe Deals] Integration lookup", {
        userId: user.id.slice(0, 8),
        found: !!integ,
        hasEncryptedKey: !!integ?.api_key_encrypted,
        error: integErr?.message || null,
      });

      if (integ?.api_key_encrypted) {
        const decryptedKey = decrypt(integ.api_key_encrypted);
        console.log("[Stripe Deals] Decrypted key", {
          prefix: decryptedKey.slice(0, 10) + "...",
          length: decryptedKey.length,
        });
        stripeInstance = getStripeWithKey(decryptedKey);
      }
    } catch (e) {
      console.error("[Stripe Deals] Key lookup failed:", e instanceof Error ? e.message : e);
    }

    // If user has no Stripe connected, return zeroed metrics
    if (!stripeInstance) {
      console.log("[Stripe Deals] No Stripe instance — returning zeros", {
        elapsed: Date.now() - startTime,
      });
      return NextResponse.json({
        mrr: 0, arr: 0, totalCollected: 0, outstanding: 0,
        activeSubscriptions: 0, pastDueSubscriptions: 0,
        avgDealValue: 0, recentPayments: [],
      });
    }

    const metrics = await getRevenueMetrics(stripeInstance);
    console.log("[Stripe Deals] Metrics fetched", {
      mrr: metrics.mrr,
      arr: metrics.arr,
      totalCollected: metrics.totalCollected,
      outstanding: metrics.outstanding,
      activeSubscriptions: metrics.activeSubscriptions,
      elapsed: Date.now() - startTime,
    });
    return NextResponse.json(metrics);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to fetch metrics";
    console.error("[Stripe Deals] metrics error:", msg, { elapsed: Date.now() - startTime });
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
