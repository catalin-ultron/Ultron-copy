export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import Stripe from "stripe";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { renderTemplate } from "@/emails/render";
import { sendViaBrevo } from "@/lib/email/provider";
import { trackServer, setPersonPropertiesServer } from "@/lib/analytics/server";
import { Events } from "@/lib/analytics/events";

function getSupabaseClient() {
  // Webhooks run without a user session — use service role key to bypass RLS
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for webhook processing");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceKey
  );
}

async function logBillingEvent(
  admin: SupabaseClient,
  event: Stripe.Event,
  userId: string | null,
  amount: number | null,
  status: string
) {
  await admin.from("billing_events").insert({
    stripe_event_id: event.id,
    event_type: event.type,
    user_id: userId,
    amount,
    status,
  }).then(({ error }) => {
    if (error) console.error("[Stripe Webhook] billing_events insert error:", error.message);
  });
}

// ─── Idempotency: check if we already processed this Stripe event ──────────

async function isEventAlreadyProcessed(
  admin: SupabaseClient,
  eventId: string
): Promise<boolean> {
  const { count } = await admin
    .from("billing_events")
    .select("id", { count: "exact", head: true })
    .eq("stripe_event_id", eventId);
  return (count ?? 0) > 0;
}

// ─── Helper to update OpenRouter key limit after balance changes ───────────

async function updateOpenRouterKeyLimit(openrouterKeyId: string, newBalance: number) {
  const provisioningKey = process.env.OPENROUTER_PROVISIONING_KEY;
  if (!provisioningKey) return;
  try {
    await fetch(`https://openrouter.ai/api/v1/keys/${openrouterKeyId}`, {
      method: "PUT",
      headers: {
        "Authorization": `Bearer ${provisioningKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ limit: newBalance }),
    });
  } catch (orErr) {
    console.error("[Stripe Webhook] OpenRouter key update error:", orErr);
  }
}

export async function POST(req: Request) {
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
      apiVersion: "2026-01-28.clover",
    });

    const body = await req.text();
    const signature = req.headers.get("stripe-signature");

    if (!signature) {
      return Response.json({ error: "Missing stripe-signature" }, { status: 400 });
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error("[Stripe Webhook] STRIPE_WEBHOOK_SECRET not set");
      return Response.json({ error: "Webhook secret not configured" }, { status: 503 });
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[Stripe Webhook] Signature verification failed:", msg);
      return Response.json({ error: "Invalid signature" }, { status: 400 });
    }

    const admin = getSupabaseClient();

    // ── Idempotency guard — skip if Stripe retried and we already handled it ──
    if (await isEventAlreadyProcessed(admin, event.id)) {
      console.log("[Stripe Webhook] Duplicate event skipped:", event.id);
      return Response.json({ received: true, duplicate: true });
    }

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;

        // ── Investor commitment (from /deal) ─────────────────────────────
        if (session.metadata?.source === "investor_commitment") {
          const commitmentId = session.metadata.commitment_id;
          const investorName = session.metadata.full_name || "";
          const investorEmail = session.metadata.email || session.customer_email || "";
          const amountUsd = Number(session.metadata.amount_usd) || (session.amount_total ? session.amount_total / 100 : 0);

          if (commitmentId) {
            const paymentIntentId = typeof session.payment_intent === "string"
              ? session.payment_intent
              : session.payment_intent?.id ?? null;

            await admin
              .from("investor_commitments")
              .update({
                status: "paid",
                stripe_session_id: session.id,
                stripe_payment_intent_id: paymentIntentId,
                paid_at: new Date().toISOString(),
              })
              .eq("id", commitmentId);

            let receiptUrl: string | undefined;
            if (paymentIntentId) {
              try {
                const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
                  expand: ["latest_charge"],
                });
                const charge = typeof pi.latest_charge === "object" ? pi.latest_charge : null;
                if (charge?.receipt_url) receiptUrl = charge.receipt_url;
              } catch (piErr) {
                console.error("[Stripe Webhook] retrieve payment intent failed:", piErr);
              }
            }

            if (investorEmail) {
              try {
                const origin = new URL(req.url).origin;
                const amountFormatted = new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: "USD",
                  maximumFractionDigits: 0,
                }).format(amountUsd);

                const rendered = await renderTemplate("invoice-paid", {
                  firstName: investorName.split(" ")[0] || undefined,
                  customerName: investorName || "Investor",
                  amount: amountFormatted,
                  invoiceNumber: commitmentId.toString().slice(0, 8).toUpperCase(),
                  paidAt: new Date().toISOString(),
                  receiptUrl,
                  dashboardUrl: `${origin}/deal/thank-you`,
                });

                await sendViaBrevo({
                  to: investorEmail,
                  subject: rendered.subject,
                  html: rendered.html,
                  text: rendered.text,
                  replyTo: "catalin@nexitynetwork.org",
                  tags: ["investor_commitment", "safe_confirmation"],
                });
              } catch (emailErr) {
                console.error("[Stripe Webhook] commitment email failed:", emailErr);
              }
            }
          }

          await logBillingEvent(admin, event, null, session.amount_total, "commitment_paid");

          // PostHog — deal investment completed. Use email as distinct_id since
          // investors may not be Ultron users yet. PostHog will merge later if
          // they sign up with the same email.
          if (investorEmail) {
            try {
              await trackServer(investorEmail, Events.DEAL_INVESTMENT_COMPLETED, {
                amount_usd: amountUsd,
                commitment_id: commitmentId || undefined,
                stripe_session_id: session.id,
              });
            } catch (e) {
              console.error("[analytics] deal_investment_completed failed:", e);
            }
          }
          break;
        }

        const userId = session.metadata?.user_id;
        const creditAmount = session.metadata?.credit_amount
          ? parseFloat(session.metadata.credit_amount)
          : null;

        if (userId && creditAmount) {
          // --- Credit purchase (atomic increment) ---
          const { data: newBalData } = await admin.rpc("increment_credits", {
            p_user_id: userId,
            p_amount: creditAmount,
          });
          const newBalance = typeof newBalData === "number" ? newBalData : creditAmount;

          console.log("[Stripe Webhook] Credits added:", creditAmount, "for user:", userId, "new balance:", newBalance);

          // Log credit transaction
          await admin.from("credit_transactions").insert({
            user_id: userId,
            amount: creditAmount,
            type: "purchase",
            description: `Purchased $${creditAmount} credits`,
            stripe_payment_id: session.payment_intent as string || session.id,
          });

          // Update OpenRouter key limit if provisioned
          const { data: creditProfile } = await admin
            .from("profiles")
            .select("openrouter_key_id")
            .eq("id", userId)
            .single();

          if (creditProfile?.openrouter_key_id) {
            await updateOpenRouterKeyLimit(creditProfile.openrouter_key_id, newBalance);
          }

          // PostHog — credits purchased
          try {
            await trackServer(userId, Events.CREDITS_PURCHASED, {
              amount_usd: creditAmount,
              new_balance: newBalance,
              stripe_session_id: session.id,
            });
            await setPersonPropertiesServer(userId, { credit_balance: newBalance });
          } catch (e) {
            console.error("[analytics] credits_purchased failed:", e);
          }
        } else {
          // --- Subscription purchase ---
          const subscriptionId = typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id;

          if (userId && subscriptionId) {
            // Step A: Update plan + subscription
            const { error: planError } = await admin
              .from("profiles")
              .update({
                plan: "max",
                stripe_subscription_id: subscriptionId,
              })
              .eq("id", userId);

            if (planError) {
              console.error("[Stripe Webhook] plan update error:", planError.message);
            } else {
              console.log("[Stripe Webhook] User upgraded to max:", userId);
            }

            // Step B: Grant $5 welcome credits (atomic increment — no read-then-write race)
            const welcomeCredits = 5.0;
            const { data: newBalData } = await admin.rpc("increment_credits", {
              p_user_id: userId,
              p_amount: welcomeCredits,
            });
            const newBal = typeof newBalData === "number" ? newBalData : welcomeCredits;
            console.log("[Stripe Webhook] Welcome credits granted, new balance:", newBal);

            // Step C: Log the welcome credit transaction
            await admin.from("credit_transactions").insert({
              user_id: userId,
              amount: welcomeCredits,
              type: "purchase",
              description: "Welcome credits — plan upgrade",
              stripe_payment_id: session.id,
            });

            // Step D: Update OpenRouter key limit if provisioned
            const { data: orProfile } = await admin
              .from("profiles")
              .select("openrouter_key_id")
              .eq("id", userId)
              .single();

            if (orProfile?.openrouter_key_id) {
              await updateOpenRouterKeyLimit(orProfile.openrouter_key_id, newBal);
            }

            // PostHog — subscription upgraded to max
            try {
              await trackServer(userId, Events.SUBSCRIPTION_UPGRADED, {
                plan: "max",
                stripe_session_id: session.id,
              });
              await setPersonPropertiesServer(userId, { plan: "max", credit_balance: newBal });
            } catch (e) {
              console.error("[analytics] subscription_upgraded failed:", e);
            }
          }
        }

        await logBillingEvent(admin, event, userId || null, session.amount_total, "completed");
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer?.id;

        // Find user by stripe_customer_id
        const { data: subUpdProfile } = await admin
          .from("profiles")
          .select("id, plan, credit_balance")
          .eq("stripe_customer_id", customerId)
          .single();

        if (subUpdProfile) {
          if (subscription.status === "active") {
            await admin
              .from("profiles")
              .update({ plan: "max" })
              .eq("id", subUpdProfile.id);

            // Fallback: if checkout.session.completed didn't grant welcome credits,
            // grant them here. Check if balance is still 0 and no welcome transaction exists.
            const bal = parseFloat(String(subUpdProfile.credit_balance ?? 0));
            if (bal <= 0) {
              const { count } = await admin
                .from("credit_transactions")
                .select("id", { count: "exact", head: true })
                .eq("user_id", subUpdProfile.id)
                .eq("description", "Welcome credits — plan upgrade");

              if ((count || 0) === 0) {
                console.log("[Stripe Webhook] subscription.updated fallback: granting $5 welcome credits");

                // Atomic increment for fallback too
                await admin.rpc("increment_credits", {
                  p_user_id: subUpdProfile.id,
                  p_amount: 5.0,
                });

                await admin.from("credit_transactions").insert({
                  user_id: subUpdProfile.id,
                  amount: 5.0,
                  type: "purchase",
                  description: "Welcome credits — plan upgrade",
                  stripe_payment_id: subscription.id,
                });
              }
            }
          }
          // past_due / unpaid — keep max but could flag later
        }

        await logBillingEvent(admin, event, subUpdProfile?.id || null, null, subscription.status);
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer?.id;

        const { data: profile } = await admin
          .from("profiles")
          .select("id")
          .eq("stripe_customer_id", customerId)
          .single();

        if (profile) {
          await admin
            .from("profiles")
            .update({
              plan: "free",
              stripe_subscription_id: null,
            })
            .eq("id", profile.id);
          console.log("[Stripe Webhook] User downgraded to free:", profile.id);

          // PostHog — subscription cancelled
          try {
            await trackServer(profile.id, Events.SUBSCRIPTION_CANCELLED, { plan: "max" });
            await setPersonPropertiesServer(profile.id, { plan: "free" });
          } catch (e) {
            console.error("[analytics] subscription_cancelled failed:", e);
          }
        }

        await logBillingEvent(admin, event, profile?.id || null, null, "canceled");
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = typeof invoice.customer === "string"
          ? invoice.customer
          : invoice.customer?.id;

        const { data: profile } = await admin
          .from("profiles")
          .select("id")
          .eq("stripe_customer_id", customerId)
          .single();

        await logBillingEvent(
          admin,
          event,
          profile?.id || null,
          invoice.amount_due,
          "payment_failed"
        );
        console.error("[Stripe Webhook] Payment failed for customer:", customerId);
        break;
      }

      // ─── Deal-related events ────────────────────────────────────────────

      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const dealId = invoice.metadata?.deal_id;

        if (dealId && invoice.metadata?.source === "ultron_deals") {
          // Find deal owner and update deal stage to won
          const { data: deal } = await admin
            .from("deals")
            .select("id, user_id, company, stage")
            .eq("id", dealId)
            .single();

          if (deal && deal.stage !== "won") {
            await admin.from("deals").update({
              stage: "won",
              probability: 100,
              metadata: {
                stripe_invoice_id: invoice.id,
                stripe_invoice_status: "paid",
                paid_at: new Date().toISOString(),
              },
            }).eq("id", dealId);

            // Log activity
            await admin.from("crm_activities").insert({
              user_id: deal.user_id,
              lead_id: null,
              type: "system",
              title: "Invoice paid",
              description: `Invoice for ${deal.company || "deal"} was paid — $${(invoice.amount_paid || 0) / 100}. Deal moved to Won.`,
              metadata: { deal_id: dealId, invoice_id: invoice.id },
            });

            console.log("[Stripe Webhook] Deal moved to won:", dealId);
          }
        }

        const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
        const { data: paidProfile } = await admin.from("profiles").select("id").eq("stripe_customer_id", customerId).single();
        await logBillingEvent(admin, event, paidProfile?.id || null, invoice.amount_paid, "paid");
        break;
      }

      case "customer.subscription.created": {
        const subscription = event.data.object as Stripe.Subscription;
        const dealId = subscription.metadata?.deal_id;

        if (dealId && subscription.metadata?.source === "ultron_deals") {
          const { data: deal } = await admin
            .from("deals")
            .select("id, user_id, company")
            .eq("id", dealId)
            .single();

          if (deal) {
            await admin.from("deals").update({
              stage: "won",
              probability: 100,
              metadata: {
                stripe_subscription_id: subscription.id,
                stripe_subscription_status: subscription.status,
                billing_type: "recurring",
              },
            }).eq("id", dealId);

            await admin.from("crm_activities").insert({
              user_id: deal.user_id,
              lead_id: null,
              type: "system",
              title: "Subscription created",
              description: `Recurring subscription created for ${deal.company || "deal"}. Deal moved to Won.`,
              metadata: { deal_id: dealId, subscription_id: subscription.id },
            });

            console.log("[Stripe Webhook] Subscription created for deal:", dealId);
          }
        }

        await logBillingEvent(admin, event, null, null, subscription.status);
        break;
      }

      case "payment_intent.succeeded": {
        const pi = event.data.object as Stripe.PaymentIntent;
        const dealId = pi.metadata?.deal_id;

        if (dealId && pi.metadata?.source === "ultron_deals") {
          const { data: deal } = await admin
            .from("deals")
            .select("id, user_id, company, stage")
            .eq("id", dealId)
            .single();

          if (deal && deal.stage !== "won") {
            await admin.from("deals").update({
              stage: "won",
              probability: 100,
              metadata: {
                stripe_payment_id: pi.id,
                paid_at: new Date().toISOString(),
                amount_paid: pi.amount / 100,
              },
            }).eq("id", dealId);

            await admin.from("crm_activities").insert({
              user_id: deal.user_id,
              lead_id: null,
              type: "system",
              title: "Payment received",
              description: `Payment of $${pi.amount / 100} received for ${deal.company || "deal"}. Deal moved to Won.`,
              metadata: { deal_id: dealId, payment_intent_id: pi.id },
            });

            console.log("[Stripe Webhook] Payment succeeded, deal moved to won:", dealId);
          }
        }

        await logBillingEvent(admin, event, null, pi.amount, "succeeded");
        break;
      }

      default:
        console.log("[Stripe Webhook] Unhandled event type:", event.type);
    }

    return Response.json({ received: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Stripe Webhook] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
