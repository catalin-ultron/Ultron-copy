/**
 * POST /api/mc/brevo
 *
 * Brevo email integration — send transactional/campaign emails with optional attachments.
 * Uses the shared Brevo account (one API key for all users).
 *
 * Auth: x-webhook-secret + workspace_code (same as all /api/mc/* endpoints)
 *
 * Body:
 *   workspace_code: string
 *   action: "send" | "send_campaign" | "list_senders"
 *   params: action-specific parameters
 *
 * Actions:
 *   send — { to, subject, html, text?, from?, replyTo?, cc?, bcc?, attachments?, tags? }
 *   list_senders — {} (returns verified senders)
 */

import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";
import { sendViaBrevo } from "@/lib/email/provider";
import type { EmailAttachment } from "@/lib/email/provider";

export const runtime = "nodejs";
export const maxDuration = 55;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

async function resolveUserId(workspaceCode: string): Promise<string | null> {
  const db = createClient(supabaseUrl, supabaseServiceKey);
  const { data } = await db
    .from("profiles")
    .select("id")
    .eq("workspace_code", workspaceCode)
    .single();
  return data?.id ?? null;
}

// ─── Actions ────────────────────────────────────────────────────────────────

async function brevoSend(
  userId: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const to = params.to as string | string[];
  const subject = params.subject as string;
  const html = params.html as string;
  if (!to || !subject || !html) {
    return { ok: false, error: "to, subject, and html are required" };
  }

  const result = await sendViaBrevo({
    to,
    subject,
    html,
    text: params.text as string | undefined,
    from: params.from as string | undefined,
    replyTo: params.replyTo as string | undefined,
    cc: params.cc as string | string[] | undefined,
    bcc: params.bcc as string | string[] | undefined,
    attachments: params.attachments as EmailAttachment[] | undefined,
    tags: params.tags as string[] | undefined,
  });

  if (!result.ok) return { ok: false, error: result.error };

  // Log the send to email_sends table
  try {
    const db = createClient(supabaseUrl, supabaseServiceKey);
    await db.from("email_sends").insert({
      user_id: userId,
      provider: "brevo",
      to_address: Array.isArray(to) ? to.join(", ") : to,
      subject,
      message_id: result.messageId,
      status: "sent",
      tags: params.tags || [],
    });
  } catch {
    // Don't fail the send if logging fails
  }

  return { ok: true, data: { messageId: result.messageId, provider: "brevo" } };
}

async function brevoListSenders(): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return { ok: false, error: "BREVO_API_KEY not configured" };

  try {
    const res = await fetch("https://api.brevo.com/v3/senders", {
      headers: { "api-key": apiKey, Accept: "application/json" },
    });
    if (!res.ok) {
      return { ok: false, error: `Brevo returned ${res.status}` };
    }
    const data = await res.json();
    return { ok: true, data: data.senders || [] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ─── Route handler ──────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const body = await req.json();
    const { workspace_code, action, params } = body as {
      workspace_code: string;
      action: string;
      params?: Record<string, unknown>;
    };

    if (!workspace_code || !action) {
      return Response.json(
        { error: "workspace_code and action are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const userId = await resolveUserId(workspace_code);
    if (!userId) {
      return Response.json(
        { ok: false, error: "Invalid workspace_code" },
        { status: 401, headers: corsHeaders }
      );
    }

    console.log(`[MC Brevo] ${action} for workspace ${workspace_code} (user ${userId.substring(0, 8)}...)`);

    const actions: Record<
      string,
      (userId: string, p: Record<string, unknown>) => Promise<{ ok: boolean; data?: unknown; error?: string }>
    > = {
      send: (uid, p) => brevoSend(uid, p),
      list_senders: () => brevoListSenders(),
    };

    const handler = actions[action];
    if (!handler) {
      return Response.json(
        { ok: false, error: `Unknown Brevo action: ${action}. Valid actions: send, list_senders` },
        { status: 400, headers: corsHeaders }
      );
    }

    const result = await handler(userId, params || {});
    return Response.json(result, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[MC Brevo] Error:", msg);
    return Response.json({ ok: false, error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
