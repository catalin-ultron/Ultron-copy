export const dynamic = 'force-dynamic';

import Stripe from "stripe";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

function getSupabaseClient() {
  // Webhooks run without a user session — use service role key to bypass RLS
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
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

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.user_id;
        const creditAmount = session.metadata?.credit_amount
          ? parseFloat(session.metadata.credit_amount)
          : null;

        if (userId && creditAmount) {
          // --- Credit purchase ---
          // Get current balance
          const { data: creditProfile } = await admin
            .from("profiles")
            .select("credit_balance, openrouter_key_id")
            .eq("id", userId)
            .single();

          const currentBalance = creditProfile?.credit_balance ?? 0;
          const newBalance = currentBalance + creditAmount;

          // Add credits to balance
          console.error("[CREDITS] before update, user:", userId, "current:", currentBalance, "adding:", creditAmount, "target:", newBalance);
          const { data: creditUpdateData, error: creditError } = await admin
            .from("profiles")
            .update({ credit_balance: newBalance })
            .eq("id", userId)
            .select();
          console.error("[CREDITS] update result:", JSON.stringify(creditUpdateData));
          console.error("[CREDITS] update error:", JSON.stringify(creditError));

          if (creditError) {
            console.error("[Stripe Webhook] credit balance update error:", creditError.message);
          } else {
            console.log("[Stripe Webhook] Credits added:", creditAmount, "for user:", userId, "new balance:", newBalance);
          }

          // Log credit transaction
          await admin.from("credit_transactions").insert({
            user_id: userId,
            amount: creditAmount,
            type: "purchase",
            description: `Purchased $${creditAmount} credits`,
            stripe_payment_id: session.payment_intent as string || session.id,
          });

          // Update OpenRouter key limit if provisioned
          if (creditProfile?.openrouter_key_id) {
            const provisioningKey = process.env.OPENROUTER_PROVISIONING_KEY;
            if (provisioningKey) {
              try {
                await fetch(`https://openrouter.ai/api/v1/keys/${creditProfile.openrouter_key_id}`, {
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
          }
        } else {
          // --- Subscription purchase (existing logic) ---
          const subscriptionId = typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id;

          if (userId && subscriptionId) {
            // Step A: Update plan + subscription (this must succeed)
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

            // Step B: Grant $5 welcome credits (separate update to avoid race conditions)
            const welcomeCredits = 5.0;

            const { data: beforeProfile } = await admin
              .from("profiles")
              .select("credit_balance, openrouter_key_id")
              .eq("id", userId)
              .single();

            const currentBal = parseFloat(String(beforeProfile?.credit_balance ?? 0));
            const newBal = currentBal + welcomeCredits;

            const { error: creditError } = await admin
              .from("profiles")
              .update({ credit_balance: newBal })
              .eq("id", userId);

            if (creditError) {
              console.error("[Stripe Webhook] credit_balance update FAILED:", creditError.message);
            } else {
              console.log("[Stripe Webhook] credit_balance updated:", currentBal, "→", newBal);
            }

            // Step C: Verify the credit_balance actually stuck
            const { data: afterProfile } = await admin
              .from("profiles")
              .select("credit_balance")
              .eq("id", userId)
              .single();
            const verifiedBal = parseFloat(String(afterProfile?.credit_balance ?? 0));
            console.log("[Stripe Webhook] credit_balance VERIFIED:", verifiedBal);

            if (verifiedBal < welcomeCredits && !creditError) {
              // Something overwrote it — force it again
              console.warn("[Stripe Webhook] credit_balance was overwritten! Forcing to", newBal);
              await admin
                .from("profiles")
                .update({ credit_balance: newBal })
                .eq("id", userId);
            }

            // Step D: Log the welcome credit transaction
            await admin.from("credit_transactions").insert({
              user_id: userId,
              amount: welcomeCredits,
              type: "purchase",
              description: "Welcome credits — plan upgrade",
              stripe_payment_id: session.id,
            });

            // Step E: Update OpenRouter key limit if provisioned
            if (beforeProfile?.openrouter_key_id) {
              const provisioningKey = process.env.OPENROUTER_PROVISIONING_KEY;
              if (provisioningKey) {
                try {
                  await fetch(`https://openrouter.ai/api/v1/keys/${beforeProfile.openrouter_key_id}`, {
                    method: "PUT",
                    headers: {
                      "Authorization": `Bearer ${provisioningKey}`,
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ limit: newBal }),
                  });
                } catch (orErr) {
                  console.error("[Stripe Webhook] OpenRouter key update error:", orErr);
                }
              }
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
                console.log("[Stripe Webhook] subscription.updated fallback: granting $5 welcome credits to", subUpdProfile.id);
                await admin
                  .from("profiles")
                  .update({ credit_balance: 5.0 })
                  .eq("id", subUpdProfile.id);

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
