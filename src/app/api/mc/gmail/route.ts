/**
 * POST /api/mc/gmail
 *
 * Server-side Gmail access for agents and the chat system.
 * Uses the user's stored Google OAuth tokens — agents never see raw credentials.
 *
 * Auth: x-webhook-secret + workspace_code (same as all /api/mc/* endpoints)
 *
 * Body:
 *   workspace_code: string
 *   action: "send" | "read" | "draft" | "search"
 *   params: action-specific parameters (see below)
 *
 * Actions:
 *   send   — { to, subject, body }
 *   read   — { max?, query? }
 *   draft  — { to, subject, body }
 *   search — { query }
 */

import { createClient } from "@supabase/supabase-js";
import { refreshGoogleToken } from "@/lib/google";
import { safeCompare } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 55;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildRfc2822(to: string, subject: string, body: string, from?: string): string {
  const lines = [
    `To: ${to}`,
    ...(from ? [`From: ${from}`] : []),
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    "",
    body,
  ];
  return lines.join("\r\n");
}

function base64url(str: string): string {
  return Buffer.from(str)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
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

// ─── Gmail actions ───────────────────────────────────────────────────────────

async function gmailSend(
  token: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const to = params.to as string;
  const subject = params.subject as string;
  const body = params.body as string;
  if (!to || !subject || !body) {
    return { ok: false, error: "to, subject, and body are required" };
  }

  const raw = base64url(buildRfc2822(to, subject, body));
  const res = await fetch(`${GMAIL_BASE}/messages/send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
  });
  const data = await res.json();
  if (!res.ok) return { ok: false, error: data.error?.message || `Gmail returned ${res.status}` };
  return { ok: true, data: { messageId: data.id, threadId: data.threadId, labelIds: data.labelIds } };
}

async function gmailRead(
  token: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const max = Math.min(Number(params.max) || 10, 20);
  const query = (params.query as string) || "";

  const qs = new URLSearchParams({ maxResults: String(max) });
  if (query) qs.set("q", query);

  const listRes = await fetch(`${GMAIL_BASE}/messages?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const listData = await listRes.json();
  if (!listRes.ok) return { ok: false, error: listData.error?.message || `Gmail returned ${listRes.status}` };

  const messageIds: string[] = (listData.messages || []).map((m: { id: string }) => m.id);
  if (messageIds.length === 0) return { ok: true, data: { messages: [], resultSizeEstimate: 0 } };

  // Fetch each message in parallel (metadata only to keep response small)
  const messages = await Promise.all(
    messageIds.map(async (id) => {
      const res = await fetch(`${GMAIL_BASE}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return { id, error: `Failed to fetch: ${res.status}` };
      const msg = await res.json();
      const headers = (msg.payload?.headers || []) as Array<{ name: string; value: string }>;
      const getHeader = (name: string) => headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
      return {
        id: msg.id,
        threadId: msg.threadId,
        snippet: msg.snippet,
        from: getHeader("From"),
        to: getHeader("To"),
        subject: getHeader("Subject"),
        date: getHeader("Date"),
        labelIds: msg.labelIds,
      };
    })
  );

  return { ok: true, data: { messages, resultSizeEstimate: listData.resultSizeEstimate } };
}

async function gmailDraft(
  token: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const to = params.to as string;
  const subject = params.subject as string;
  const body = params.body as string;
  if (!to || !subject || !body) {
    return { ok: false, error: "to, subject, and body are required" };
  }

  const raw = base64url(buildRfc2822(to, subject, body));
  const res = await fetch(`${GMAIL_BASE}/drafts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message: { raw } }),
  });
  const data = await res.json();
  if (!res.ok) return { ok: false, error: data.error?.message || `Gmail returned ${res.status}` };
  return { ok: true, data: { draftId: data.id, messageId: data.message?.id } };
}

async function gmailSearch(
  token: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const query = params.query as string;
  if (!query) return { ok: false, error: "query is required" };

  // Search is the same as read with a query filter
  return gmailRead(token, { query, max: params.max || 10 });
}

// ─── Route handler ───────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    // ── Auth ──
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

    // ── Resolve user ──
    console.log("[gmail] workspace_code:", workspace_code);
    const userId = await resolveUserId(workspace_code);
    console.log("[gmail] profile lookup:", userId || "NOT FOUND");
    if (!userId) {
      return Response.json(
        { ok: false, error: "Invalid workspace_code" },
        { status: 401, headers: corsHeaders }
      );
    }

    // ── Diagnostic mode ──
    if (action === "diagnose") {
      const diagDb = createClient(supabaseUrl, supabaseServiceKey);
      const { data: tokenRows, error: tokenErr } = await diagDb
        .from("google_tokens")
        .select("user_id, google_email, token_expiry, updated_at")
        .eq("user_id", userId);

      const { data: allTokens, error: allErr } = await diagDb
        .from("google_tokens")
        .select("user_id, google_email, token_expiry")
        .limit(10);

      return Response.json({
        ok: true,
        userId,
        workspace_code,
        tokenRowsForUser: tokenRows?.length ?? 0,
        tokenRows: tokenRows || [],
        tokenErr: tokenErr?.message || null,
        allTokensInTable: allTokens?.length ?? 0,
        allTokens: (allTokens || []).map((t: Record<string, unknown>) => ({
          user_id: String(t.user_id).substring(0, 8) + "...",
          google_email: t.google_email,
          token_expiry: t.token_expiry,
        })),
        allErr: allErr?.message || null,
        serviceKeySet: !!supabaseServiceKey && supabaseServiceKey !== "your-service-role-key",
      }, { headers: corsHeaders });
    }

    // ── Get Google access token ──
    const token = await refreshGoogleToken(userId);
    console.log("[gmail] token lookup:", token ? "found" : "not found");
    if (!token) {
      // Extra diagnostic: check if google_tokens table has ANY rows
      const diagDb = createClient(supabaseUrl, supabaseServiceKey);
      const { data: diagRows } = await diagDb
        .from("google_tokens")
        .select("user_id")
        .eq("user_id", userId)
        .limit(1);
      const hasRows = (diagRows?.length || 0) > 0;
      console.log(`[gmail] google_tokens has rows for user: ${hasRows}, total query returned: ${diagRows?.length || 0}`);

      return Response.json(
        {
          ok: false,
          error: hasRows
            ? "Gmail token expired or invalid. Please reconnect Google in Settings → Integrations."
            : "Gmail is not connected. Go to Settings → Integrations and click 'Connect Google' to enable Gmail access. The google_tokens table has no rows for this user.",
          not_connected: true,
          needs_reconnect: true,
        },
        { status: 200, headers: corsHeaders }
      );
    }

    // ── Dispatch action ──
    console.log(`[MC Gmail] ${action} for workspace ${workspace_code} (user ${userId.substring(0, 8)}...)`);

    const actions: Record<string, (t: string, p: Record<string, unknown>) => Promise<{ ok: boolean; data?: unknown; error?: string }>> = {
      send: gmailSend,
      read: gmailRead,
      draft: gmailDraft,
      search: gmailSearch,
    };

    const handler = actions[action];
    if (!handler) {
      return Response.json(
        { ok: false, error: `Unknown Gmail action: ${action}. Valid actions: send, read, draft, search` },
        { status: 400, headers: corsHeaders }
      );
    }

    const result = await handler(token, params || {});
    return Response.json(result, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[MC Gmail] Error:", msg);
    return Response.json({ ok: false, error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
