/**
 * Admin test-send endpoint.
 *
 *   POST /api/admin/email-test
 *     body: { template: "welcome", to: "catalin@nexitynetwork.org" }
 *     header: x-webhook-secret: <WEBHOOK_SECRET>
 *
 *   GET /api/admin/email-test?template=welcome&to=catalin@nexitynetwork.org&key=<WEBHOOK_SECRET>
 *
 * Renders the template with its sample props, sends it through Brevo, and
 * logs the attempt to email_sends with category='test' for auditability.
 *
 * GET is a convenience for hitting the route from a browser; POST is the
 * canonical version used by scripts and the admin dashboard.
 */
export const dynamic = "force-dynamic";

import { sendViaBrevo } from "@/lib/email/provider";
import {
  isEmailSlug,
  listEmails,
  renderBySlug,
  type EmailSlug,
} from "@/emails/render";
import { safeCompare } from "@/lib/security";
import { createClient } from "@supabase/supabase-js";

const FROM =
  process.env.EMAIL_FROM ||
  process.env.SHARE_NOTIFICATIONS_FROM ||
  "noreply@51ultron.com";

async function logSend(params: {
  template: EmailSlug;
  to: string;
  subject: string;
  status: "sent" | "error";
  messageId?: string;
  error?: string;
}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    const db = createClient(url, key);
    await db.from("email_sends").insert({
      user_id: "00000000-0000-0000-0000-000000000000", // synthetic "ops" user
      provider: "brevo",
      to_address: params.to,
      subject: params.subject,
      message_id: params.messageId || null,
      status: params.status,
      tags: ["test", params.template],
      event_data: params.error ? { error: params.error } : null,
    });
  } catch {
    // Best effort — never fail the request on log failure.
  }
}

async function handle(opts: {
  template: string | null;
  to: string | null;
  secret: string | null;
}) {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected || !safeCompare(opts.secret, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!opts.template) {
    return Response.json(
      {
        error: "Missing ?template",
        available: listEmails(),
      },
      { status: 400 }
    );
  }
  if (!isEmailSlug(opts.template)) {
    return Response.json(
      { error: `Unknown template: ${opts.template}`, available: listEmails() },
      { status: 400 }
    );
  }
  if (!opts.to) {
    return Response.json({ error: "Missing ?to" }, { status: 400 });
  }

  const { subject, html, text } = await renderBySlug(opts.template);
  const result = await sendViaBrevo({
    to: opts.to,
    from: FROM,
    subject: `[TEST] ${subject}`,
    html,
    text,
    tags: ["test", opts.template],
  });

  await logSend({
    template: opts.template,
    to: opts.to,
    subject,
    status: result.ok ? "sent" : "error",
    messageId: result.messageId,
    error: result.error,
  });

  if (!result.ok) {
    return Response.json(
      { ok: false, error: result.error, template: opts.template, to: opts.to },
      { status: 502 }
    );
  }
  return Response.json({
    ok: true,
    template: opts.template,
    to: opts.to,
    subject,
    messageId: result.messageId,
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  return handle({
    template: url.searchParams.get("template"),
    to: url.searchParams.get("to"),
    secret: url.searchParams.get("key") || req.headers.get("x-webhook-secret"),
  });
}

export async function POST(req: Request) {
  let body: { template?: string; to?: string } = {};
  try {
    body = await req.json();
  } catch {
    // allow form-encoded fallback
    const form = await req.formData().catch(() => null);
    if (form) {
      body = {
        template: String(form.get("template") || ""),
        to: String(form.get("to") || ""),
      };
    }
  }
  return handle({
    template: body.template || null,
    to: body.to || null,
    secret: req.headers.get("x-webhook-secret"),
  });
}
