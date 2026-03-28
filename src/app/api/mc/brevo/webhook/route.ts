/**
 * POST /api/mc/brevo/webhook
 *
 * Receives Brevo webhook events for email tracking:
 *   - delivered, opened, clicked, soft_bounce, hard_bounce, spam, unsubscribed, blocked
 *
 * Configure in Brevo: Settings → Webhooks → Add webhook
 * URL: https://app.51ultron.com/api/mc/brevo/webhook
 * Events: All transactional events
 */

import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Brevo webhook event structure
interface BrevoWebhookEvent {
  event: string;
  email: string;
  "message-id"?: string;
  ts_event?: number;
  subject?: string;
  tag?: string;
  sending_ip?: string;
  ts_epoch?: number;
  link?: string;
  reason?: string;
}

export async function POST(req: Request) {
  try {
    const events = (await req.json()) as BrevoWebhookEvent | BrevoWebhookEvent[];
    const eventList = Array.isArray(events) ? events : [events];

    const db = createClient(supabaseUrl, supabaseServiceKey);

    for (const event of eventList) {
      const messageId = event["message-id"];
      if (!messageId) continue;

      const statusMap: Record<string, string> = {
        delivered: "delivered",
        opened: "opened",
        clicked: "clicked",
        soft_bounce: "bounced",
        hard_bounce: "bounced",
        spam: "spam",
        unsubscribed: "unsubscribed",
        blocked: "blocked",
      };

      const newStatus = statusMap[event.event];
      if (!newStatus) continue;

      // Update the email_sends record
      await db
        .from("email_sends")
        .update({
          status: newStatus,
          event_data: {
            event: event.event,
            timestamp: event.ts_event || event.ts_epoch,
            link: event.link,
            reason: event.reason,
            ip: event.sending_ip,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("message_id", messageId);

      // If hard bounce or spam, mark the email as suppressed in leads
      if (event.event === "hard_bounce" || event.event === "spam" || event.event === "unsubscribed") {
        const { data: sendRecord } = await db
          .from("email_sends")
          .select("user_id")
          .eq("message_id", messageId)
          .single();

        if (sendRecord) {
          await db
            .from("leads")
            .update({
              notes: `[AUTO] Email ${event.event}: ${event.email} — ${event.reason || "no reason"}`,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", sendRecord.user_id)
            .eq("email", event.email);
        }
      }
    }

    return new Response("OK", { status: 200 });
  } catch (err) {
    console.error("[Brevo Webhook] Error:", err);
    return new Response("Error", { status: 500 });
  }
}

// Brevo can also send GET requests to verify the webhook URL
export async function GET() {
  return new Response("Brevo webhook active", { status: 200 });
}
