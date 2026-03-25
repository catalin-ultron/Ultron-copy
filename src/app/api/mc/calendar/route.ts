/**
 * POST /api/mc/calendar
 *
 * Server-side Google Calendar access for agents.
 * Uses the user's stored Google OAuth tokens — agents never see raw credentials.
 *
 * Auth: x-webhook-secret + workspace_code (same as all /api/mc/* endpoints)
 *
 * Body:
 *   workspace_code: string
 *   action: "create" | "list"
 *   params: action-specific parameters (see below)
 *
 * Actions:
 *   create — { title, date, description? }
 *   list   — { from?, to? }
 */

import { createClient } from "@supabase/supabase-js";
import { refreshGoogleToken } from "@/lib/google";
import { safeCompare } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

const CALENDAR_BASE = "https://www.googleapis.com/calendar/v3/calendars/primary";

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function resolveUserId(workspaceCode: string): Promise<string | null> {
  const db = createClient(supabaseUrl, supabaseServiceKey);
  const { data } = await db
    .from("profiles")
    .select("id")
    .eq("workspace_code", workspaceCode)
    .single();
  return data?.id ?? null;
}

/**
 * Parse a date string into an ISO datetime.
 * Accepts: ISO 8601, "2026-03-15", "2026-03-15 14:00", "tomorrow", etc.
 * For date-only strings, creates an all-day event.
 */
function parseDateInput(input: string): { dateTime?: string; date?: string } {
  // If it looks like a full ISO datetime already
  if (/T/.test(input)) {
    return { dateTime: new Date(input).toISOString() };
  }
  // Date only — YYYY-MM-DD → all-day event
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return { date: input };
  }
  // Date + time like "2026-03-15 14:00"
  const dtMatch = input.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})$/);
  if (dtMatch) {
    return { dateTime: new Date(`${dtMatch[1]}T${dtMatch[2]}:00`).toISOString() };
  }
  // Fallback: try native Date parse
  const d = new Date(input);
  if (!isNaN(d.getTime())) {
    return { dateTime: d.toISOString() };
  }
  // Can't parse — return as-is and let Google API handle the error
  return { dateTime: input };
}

// ─── Calendar actions ────────────────────────────────────────────────────────

async function calendarCreate(
  token: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const title = params.title as string;
  const dateStr = params.date as string;
  if (!title || !dateStr) {
    return { ok: false, error: "title and date are required" };
  }

  const description = (params.description as string) || "";
  const parsed = parseDateInput(dateStr);

  // Build event body
  const event: Record<string, unknown> = {
    summary: title,
    description,
  };

  if (parsed.date) {
    // All-day event
    const nextDay = new Date(parsed.date);
    nextDay.setDate(nextDay.getDate() + 1);
    const endDate = nextDay.toISOString().split("T")[0];
    event.start = { date: parsed.date };
    event.end = { date: endDate };
  } else {
    // Timed event — default 1 hour duration
    const startDt = parsed.dateTime!;
    const endDt = new Date(new Date(startDt).getTime() + 60 * 60 * 1000).toISOString();
    event.start = { dateTime: startDt };
    event.end = { dateTime: endDt };
  }

  const res = await fetch(`${CALENDAR_BASE}/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(event),
  });
  const data = await res.json();
  if (!res.ok) return { ok: false, error: data.error?.message || `Calendar returned ${res.status}` };

  return {
    ok: true,
    data: {
      eventId: data.id,
      htmlLink: data.htmlLink,
      summary: data.summary,
      start: data.start,
      end: data.end,
      status: data.status,
    },
  };
}

async function calendarList(
  token: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const qs = new URLSearchParams({
    maxResults: "20",
    singleEvents: "true",
    orderBy: "startTime",
  });

  // Default: events from now to 7 days out
  const fromStr = params.from as string;
  const toStr = params.to as string;
  const now = new Date();

  if (fromStr) {
    const parsed = parseDateInput(fromStr);
    qs.set("timeMin", parsed.dateTime || parsed.date || now.toISOString());
  } else {
    qs.set("timeMin", now.toISOString());
  }

  if (toStr) {
    const parsed = parseDateInput(toStr);
    qs.set("timeMax", parsed.dateTime || parsed.date || "");
  } else {
    const weekOut = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    qs.set("timeMax", weekOut.toISOString());
  }

  const res = await fetch(`${CALENDAR_BASE}/events?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) return { ok: false, error: data.error?.message || `Calendar returned ${res.status}` };

  const events = (data.items || []).map((e: Record<string, unknown>) => ({
    id: e.id,
    summary: e.summary,
    description: e.description,
    start: e.start,
    end: e.end,
    status: e.status,
    htmlLink: e.htmlLink,
    location: e.location,
    organizer: e.organizer,
  }));

  return { ok: true, data: { events, count: events.length } };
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
    const userId = await resolveUserId(workspace_code);
    if (!userId) {
      return Response.json(
        { ok: false, error: "Invalid workspace_code" },
        { status: 401, headers: corsHeaders }
      );
    }

    // ── Get Google access token ──
    const token = await refreshGoogleToken(userId);
    if (!token) {
      return Response.json(
        {
          ok: false,
          error: "Google Calendar is not connected. Ask the user to connect Google in Settings → Integrations.",
          not_connected: true,
        },
        { status: 200, headers: corsHeaders }
      );
    }

    // ── Dispatch action ──
    console.log(`[MC Calendar] ${action} for workspace ${workspace_code} (user ${userId.substring(0, 8)}...)`);

    const actions: Record<string, (t: string, p: Record<string, unknown>) => Promise<{ ok: boolean; data?: unknown; error?: string }>> = {
      create: calendarCreate,
      list: calendarList,
    };

    const handler = actions[action];
    if (!handler) {
      return Response.json(
        { ok: false, error: `Unknown Calendar action: ${action}. Valid actions: create, list` },
        { status: 400, headers: corsHeaders }
      );
    }

    const result = await handler(token, params || {});
    return Response.json(result, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[MC Calendar] Error:", msg);
    return Response.json({ ok: false, error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
