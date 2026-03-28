/**
 * POST /api/mc/brevo/domain
 *
 * Manage sending domains in Brevo. Users add their domain, we register it
 * in Brevo, store the mapping, and optionally auto-add DNS via Cloudflare.
 *
 * Actions:
 *   add     — Register a new domain in Brevo, store in brevo_domains table
 *   list    — List user's domains with verification status
 *   verify  — Trigger verification check for a domain
 *   remove  — Remove a domain
 */

import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";
import {
  createBrevoDomain,
  listBrevoDomains,
  verifyBrevoDomain,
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

// ─── Actions ────────────────────────────────────────────────────────────────

async function addDomain(
  userId: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const domain = (params.domain as string)?.toLowerCase().trim();
  if (!domain) return { ok: false, error: "domain is required" };

  // Check if already registered for this user
  const db = getDb();
  const { data: existing } = await db
    .from("brevo_domains")
    .select("id")
    .eq("user_id", userId)
    .eq("domain", domain)
    .limit(1);

  if (existing && existing.length > 0) {
    return { ok: false, error: `Domain ${domain} is already registered` };
  }

  // Register in Brevo
  const result = await createBrevoDomain(domain);
  if (!result.ok) {
    // If Brevo says it already exists, that's fine — it's in our shared account
    if (result.error?.includes("already exists")) {
      // Store in our DB anyway so this user can use it
    } else {
      return { ok: false, error: result.error };
    }
  }

  // Store in brevo_domains table
  const { error: insertErr } = await db.from("brevo_domains").insert({
    user_id: userId,
    domain,
    brevo_domain_id: result.domain?.id || null,
    status: "pending",
    dns_records: result.dns_records || [],
  });

  if (insertErr) {
    return { ok: false, error: `Failed to save domain: ${insertErr.message}` };
  }

  return {
    ok: true,
    data: {
      domain,
      status: "pending",
      dns_records: result.dns_records || [],
      message: "Domain registered. Add the DNS records shown, then verify.",
    },
  };
}

async function listDomains(
  userId: string
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const db = getDb();
  const { data: userDomains, error } = await db
    .from("brevo_domains")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: error.message };

  // Also fetch live status from Brevo
  const brevoDomains = await listBrevoDomains();
  const brevoMap = new Map(brevoDomains.map((d) => [d.domain_name, d]));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const enriched = (userDomains || []).map((ud: any) => {
    const brevo = brevoMap.get(ud.domain);
    return {
      ...ud,
      brevo_authenticated: brevo?.authenticated || false,
    };
  });

  return { ok: true, data: enriched };
}

async function verifyDomain(
  userId: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const domain = (params.domain as string)?.toLowerCase().trim();
  if (!domain) return { ok: false, error: "domain is required" };

  // Verify ownership
  const db = getDb();
  const { data: owned } = await db
    .from("brevo_domains")
    .select("id")
    .eq("user_id", userId)
    .eq("domain", domain)
    .limit(1);

  if (!owned || owned.length === 0) {
    return { ok: false, error: "Domain not found in your account" };
  }

  // Trigger Brevo verification
  const result = await verifyBrevoDomain(domain);
  if (!result.ok) return { ok: false, error: result.error };

  // Update status in our DB
  if (result.authenticated) {
    await db
      .from("brevo_domains")
      .update({ status: "verified", verified_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("domain", domain);
  }

  return {
    ok: true,
    data: {
      domain,
      authenticated: result.authenticated,
      status: result.authenticated ? "verified" : "pending",
    },
  };
}

async function removeDomain(
  userId: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const domain = (params.domain as string)?.toLowerCase().trim();
  if (!domain) return { ok: false, error: "domain is required" };

  const db = getDb();
  const { error } = await db
    .from("brevo_domains")
    .delete()
    .eq("user_id", userId)
    .eq("domain", domain);

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: { domain, removed: true } };
}

// ─── Route handler ──────────────────────────────────────────────────────────

async function resolveUserFromBearer(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  const db = getDb();
  const { data } = await db.auth.getUser(token);
  return data.user?.id ?? null;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { workspace_code, action, params } = body as {
      workspace_code?: string;
      action: string;
      params?: Record<string, unknown>;
    };

    // Auth: Bearer token (dashboard) OR webhook secret (agents)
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
      return Response.json(
        { error: "action is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    console.log(`[MC Brevo Domain] ${action} for user ${userId.slice(0, 8)}`);

    switch (action) {
      case "add":
        return Response.json(await addDomain(userId, params || {}), { headers: corsHeaders });
      case "list":
        return Response.json(await listDomains(userId), { headers: corsHeaders });
      case "verify":
        return Response.json(await verifyDomain(userId, params || {}), { headers: corsHeaders });
      case "remove":
        return Response.json(await removeDomain(userId, params || {}), { headers: corsHeaders });
      default:
        return Response.json(
          { ok: false, error: `Unknown action: ${action}. Valid: add, list, verify, remove` },
          { status: 400, headers: corsHeaders }
        );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[MC Brevo Domain] Error:", msg);
    return Response.json({ ok: false, error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
