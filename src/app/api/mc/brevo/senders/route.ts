/**
 * POST /api/mc/brevo/senders
 *
 * Manage Brevo sender identities (email addresses) for outreach.
 * A sender lives under a verified domain and has its own Brevo confirmation.
 *
 * Actions:
 *   add                 — Create sender identity in Brevo, store in brevo_senders
 *   list                — List user's senders with live Brevo status
 *   remove              — Delete sender from Brevo + DB
 *   set_default         — Mark one sender as the default for this user
 *   resend_verification — Re-trigger Brevo confirmation email
 */

import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";
import {
  listBrevoSenders,
  createBrevoSender,
  deleteBrevoSender,
  resendBrevoSenderVerification,
} from "@/lib/email/provider";

export const runtime = "nodejs";
export const maxDuration = 55;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

function getDb() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

async function resolveUserId(workspaceCode: string): Promise<string | null> {
  const { data } = await getDb()
    .from("profiles")
    .select("id")
    .eq("workspace_code", workspaceCode)
    .single();
  return data?.id ?? null;
}

async function resolveUserFromBearer(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  const { data } = await getDb().auth.getUser(token);
  return data.user?.id ?? null;
}

// ─── Actions ────────────────────────────────────────────────────────────────

async function addSender(userId: string, params: Record<string, unknown>) {
  const senderEmail = (params.sender_email as string)?.toLowerCase().trim();
  const senderName = (params.sender_name as string)?.trim() || "";
  const domainId = params.domain_id as string | undefined;

  if (!senderEmail || !senderEmail.includes("@")) {
    return { ok: false, error: "valid sender_email is required" };
  }

  const db = getDb();
  const { data: existing } = await db
    .from("brevo_senders")
    .select("id")
    .eq("user_id", userId)
    .eq("sender_email", senderEmail)
    .limit(1);

  if (existing && existing.length > 0) {
    return { ok: false, error: `${senderEmail} is already registered` };
  }

  const result = await createBrevoSender(senderEmail, senderName);
  if (!result.ok) return { ok: false, error: result.error };

  // Is this the first sender? If so, mark as default
  const { count } = await db
    .from("brevo_senders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  const isDefault = !count || count === 0;

  const { data: inserted, error } = await db
    .from("brevo_senders")
    .insert({
      user_id: userId,
      domain_id: domainId || null,
      sender_email: senderEmail,
      sender_name: senderName,
      brevo_sender_id: result.sender?.id ?? null,
      status: result.sender?.active ? "active" : "pending",
      is_default: isDefault,
    })
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, sender: inserted };
}

async function listSenders(userId: string) {
  const db = getDb();
  const { data: senders, error } = await db
    .from("brevo_senders")
    .select("*")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });

  if (error) return { ok: false, error: error.message };

  // Enrich with live Brevo active status
  let brevoSenders: { id: number; active: boolean }[] = [];
  try {
    brevoSenders = await listBrevoSenders();
  } catch {
    // Non-fatal — proceed with DB status
  }
  const brevoMap = new Map(brevoSenders.map((s) => [s.id, s.active]));

  const enriched = (senders || []).map((s) => ({
    ...s,
    status:
      s.brevo_sender_id && brevoMap.has(s.brevo_sender_id)
        ? brevoMap.get(s.brevo_sender_id)
          ? "active"
          : "pending"
        : s.status,
  }));

  return { ok: true, senders: enriched };
}

async function removeSender(userId: string, params: Record<string, unknown>) {
  const senderId = params.sender_id as string;
  if (!senderId) return { ok: false, error: "sender_id is required" };

  const db = getDb();
  const { data: row } = await db
    .from("brevo_senders")
    .select("brevo_sender_id, is_default")
    .eq("id", senderId)
    .eq("user_id", userId)
    .single();

  if (!row) return { ok: false, error: "Sender not found" };

  if (row.brevo_sender_id) {
    await deleteBrevoSender(row.brevo_sender_id);
  }

  await db.from("brevo_senders").delete().eq("id", senderId);

  // If deleted was default, promote next sender
  if (row.is_default) {
    const { data: next } = await db
      .from("brevo_senders")
      .select("id")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1);
    if (next && next.length > 0) {
      await db.from("brevo_senders").update({ is_default: true }).eq("id", next[0].id);
    }
  }

  return { ok: true };
}

async function setDefault(userId: string, params: Record<string, unknown>) {
  const senderId = params.sender_id as string;
  if (!senderId) return { ok: false, error: "sender_id is required" };

  const db = getDb();
  await db.from("brevo_senders").update({ is_default: false }).eq("user_id", userId);
  const { error } = await db
    .from("brevo_senders")
    .update({ is_default: true })
    .eq("id", senderId)
    .eq("user_id", userId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

async function resendVerification(userId: string, params: Record<string, unknown>) {
  const senderId = params.sender_id as string;
  if (!senderId) return { ok: false, error: "sender_id is required" };

  const db = getDb();
  const { data: row } = await db
    .from("brevo_senders")
    .select("brevo_sender_id")
    .eq("id", senderId)
    .eq("user_id", userId)
    .single();

  if (!row?.brevo_sender_id) return { ok: false, error: "Sender not found or no Brevo ID" };

  const result = await resendBrevoSenderVerification(row.brevo_sender_id);
  return result;
}

// ─── Route handler ──────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { workspace_code, action, ...params } = body as {
      workspace_code?: string;
      action: string;
      [key: string]: unknown;
    };

    let userId: string | null = null;
    if (req.headers.get("authorization")) {
      userId = await resolveUserFromBearer(req);
    } else if (safeCompare(req.headers.get("x-webhook-secret"), webhookSecret) && workspace_code) {
      userId = await resolveUserId(workspace_code);
    }

    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }
    if (!action) {
      return Response.json({ error: "action is required" }, { status: 400, headers: corsHeaders });
    }

    console.log(`[MC Brevo Senders] ${action} for user ${userId.slice(0, 8)}`);

    switch (action) {
      case "add":
        return Response.json(await addSender(userId, params), { headers: corsHeaders });
      case "list":
        return Response.json(await listSenders(userId), { headers: corsHeaders });
      case "remove":
        return Response.json(await removeSender(userId, params), { headers: corsHeaders });
      case "set_default":
        return Response.json(await setDefault(userId, params), { headers: corsHeaders });
      case "resend_verification":
        return Response.json(await resendVerification(userId, params), { headers: corsHeaders });
      default:
        return Response.json(
          { ok: false, error: `Unknown action: ${action}` },
          { status: 400, headers: corsHeaders }
        );
    }
  } catch (e) {
    console.error("[MC Brevo Senders] error", e);
    return Response.json(
      { error: String((e as Error).message ?? e) },
      { status: 500, headers: corsHeaders }
    );
  }
}
