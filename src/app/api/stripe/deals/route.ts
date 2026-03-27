import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
  getOrCreateCustomer,
  createPaymentLink,
  createInvoice,
  sendInvoice,
  createSubscription,
  cancelSubscription,
  getRevenueMetrics,
} from "@/lib/stripe-deals";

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

/**
 * POST /api/stripe/deals — Perform Stripe operations on deals
 * Actions: payment_link, invoice, send_invoice, subscribe, cancel_subscription
 */
export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { action, deal_id } = body;

  if (!action) {
    return NextResponse.json({ error: "action is required" }, { status: 400 });
  }

  try {
    switch (action) {
      case "payment_link": {
        const { amount, company, description } = body;
        if (!amount || !company) {
          return NextResponse.json({ error: "amount and company required" }, { status: 400 });
        }
        const result = await createPaymentLink({
          amount,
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
        if (!email || !amount || !interval) {
          return NextResponse.json({ error: "email, amount, and interval required" }, { status: 400 });
        }

        const customer = await getOrCreateCustomer(email, name, {
          deal_id: deal_id || "",
          source: "ultron_deals",
        });

        const subscription = await createSubscription({
          customerId: customer.id,
          dealId: deal_id || "manual",
          amount,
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
          current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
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
 */
export async function GET() {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const metrics = await getRevenueMetrics();
    return NextResponse.json(metrics);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to fetch metrics";
    console.error("[Stripe Deals] metrics error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
