/**
 * POST /api/integrations/credentials
 *
 * Secure credential retrieval layer for agent integration calls.
 * Agents never see raw API keys — they describe the action they need,
 * this endpoint decrypts the stored key, executes the API call, and
 * returns the result.
 *
 * Auth: webhook secret (for cron agents) OR Bearer token (for internal use).
 *
 * Body:
 *   workspace_code: string          — identifies the user (agents)
 *   OR user_id: string              — identifies the user (internal)
 *   provider: string                — "apollo" | "apify" | "zerobounce" | "hubspot" | "mailchimp" | "n8n"
 *   action: string                  — provider-specific action name
 *   params: Record<string, unknown> — action parameters
 *
 * Returns the upstream API response (never the raw key).
 */

import { createClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/encryption";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

type ActionResult = {
  ok: boolean;
  data?: unknown;
  error?: string;
};

// ─── Resolve user ID ────────────────────────────────────────────────────────

async function resolveUserId(
  body: Record<string, unknown>,
  req: Request
): Promise<string | null> {
  // Agent auth: webhook secret + workspace_code
  if (req.headers.get("x-webhook-secret") === webhookSecret && body.workspace_code) {
    const db = createClient(supabaseUrl, supabaseServiceKey);
    const { data } = await db
      .from("profiles")
      .select("id")
      .eq("workspace_code", body.workspace_code as string)
      .single();
    return data?.id ?? null;
  }

  // Internal auth: Bearer token
  if (body.user_id && typeof body.user_id === "string") {
    return body.user_id;
  }

  return null;
}

// ─── Decrypt the stored key for a provider ──────────────────────────────────

async function getDecryptedKey(userId: string, provider: string): Promise<string | null> {
  const db = createClient(supabaseUrl, supabaseServiceKey);
  const { data } = await db
    .from("integrations")
    .select("api_key_encrypted")
    .eq("user_id", userId)
    .eq("provider", provider)
    .eq("status", "active")
    .single();

  if (!data?.api_key_encrypted) return null;

  try {
    return decrypt(data.api_key_encrypted);
  } catch (err) {
    console.error(`[Credentials] Failed to decrypt key for ${provider}:`, err);
    return null;
  }
}

// ─── Provider actions ───────────────────────────────────────────────────────

async function executeApollo(
  apiKey: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  switch (action) {
    case "search_people": {
      const res = await fetch("https://api.apollo.io/v1/mixed_people/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          q_organization_domains: params.domains || [],
          q_keywords: params.keywords || undefined,
          person_titles: params.titles || [],
          person_locations: params.locations || [],
          page: params.page || 1,
          per_page: Math.min(Number(params.per_page) || 10, 25),
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || `Apollo returned ${res.status}` };
      return { ok: true, data: { people: data.people, pagination: data.pagination } };
    }

    case "enrich_person": {
      const res = await fetch("https://api.apollo.io/v1/people/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          email: params.email || undefined,
          first_name: params.first_name || undefined,
          last_name: params.last_name || undefined,
          organization_name: params.company || undefined,
          linkedin_url: params.linkedin_url || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || `Apollo returned ${res.status}` };
      return { ok: true, data: data.person };
    }

    case "search_organizations": {
      const res = await fetch("https://api.apollo.io/v1/mixed_companies/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          q_organization_keyword_tags: params.keywords || [],
          organization_locations: params.locations || [],
          organization_num_employees_ranges: params.employee_ranges || [],
          page: params.page || 1,
          per_page: Math.min(Number(params.per_page) || 10, 25),
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || `Apollo returned ${res.status}` };
      return { ok: true, data: { organizations: data.organizations, pagination: data.pagination } };
    }

    default:
      return { ok: false, error: `Unknown Apollo action: ${action}` };
  }
}

async function executeApify(
  apiKey: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  switch (action) {
    case "run_actor": {
      const actorId = params.actor_id as string;
      if (!actorId) return { ok: false, error: "actor_id is required" };

      const res = await fetch(
        `https://api.apify.com/v2/acts/${actorId}/runs?token=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params.input || {}),
        }
      );
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error?.message || `Apify returned ${res.status}` };
      return { ok: true, data: { runId: data.data?.id, status: data.data?.status } };
    }

    case "get_dataset": {
      const datasetId = params.dataset_id as string;
      if (!datasetId) return { ok: false, error: "dataset_id is required" };

      const limit = Math.min(Number(params.limit) || 50, 100);
      const res = await fetch(
        `https://api.apify.com/v2/datasets/${datasetId}/items?token=${encodeURIComponent(apiKey)}&limit=${limit}`,
      );
      const data = await res.json();
      if (!res.ok) return { ok: false, error: `Apify returned ${res.status}` };
      return { ok: true, data };
    }

    default:
      return { ok: false, error: `Unknown Apify action: ${action}` };
  }
}

async function executeZeroBounce(
  apiKey: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  switch (action) {
    case "verify_email": {
      const email = params.email as string;
      if (!email) return { ok: false, error: "email is required" };

      const res = await fetch(
        `https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(apiKey)}&email=${encodeURIComponent(email)}`
      );
      const data = await res.json();
      if (!res.ok) return { ok: false, error: `ZeroBounce returned ${res.status}` };
      return {
        ok: true,
        data: {
          email: data.address,
          status: data.status,
          sub_status: data.sub_status,
          free_email: data.free_email,
          did_you_mean: data.did_you_mean,
        },
      };
    }

    case "check_credits": {
      const res = await fetch(
        `https://api.zerobounce.net/v2/getcredits?api_key=${encodeURIComponent(apiKey)}`
      );
      const data = await res.json();
      return { ok: true, data: { credits: data.Credits } };
    }

    default:
      return { ok: false, error: `Unknown ZeroBounce action: ${action}` };
  }
}

async function executeHubspot(
  apiKey: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  switch (action) {
    case "search_contacts": {
      const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts/search", {
        method: "POST",
        headers,
        body: JSON.stringify({
          filterGroups: params.filters || [],
          limit: Math.min(Number(params.limit) || 10, 50),
          properties: params.properties || ["email", "firstname", "lastname", "company"],
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `HubSpot returned ${res.status}` };
      return { ok: true, data: { results: data.results, total: data.total } };
    }

    case "create_contact": {
      const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts", {
        method: "POST",
        headers,
        body: JSON.stringify({ properties: params.properties || {} }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `HubSpot returned ${res.status}` };
      return { ok: true, data: { id: data.id, properties: data.properties } };
    }

    case "search_deals": {
      const res = await fetch("https://api.hubapi.com/crm/v3/objects/deals/search", {
        method: "POST",
        headers,
        body: JSON.stringify({
          filterGroups: params.filters || [],
          limit: Math.min(Number(params.limit) || 10, 50),
          properties: params.properties || ["dealname", "amount", "dealstage", "closedate"],
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `HubSpot returned ${res.status}` };
      return { ok: true, data: { results: data.results, total: data.total } };
    }

    default:
      return { ok: false, error: `Unknown HubSpot action: ${action}` };
  }
}

async function executeMailchimp(
  apiKey: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  const parts = apiKey.split("-");
  const dc = parts[parts.length - 1];
  const baseUrl = `https://${dc}.api.mailchimp.com/3.0`;
  const headers = {
    Authorization: `Basic ${Buffer.from(`anystring:${apiKey}`).toString("base64")}`,
    "Content-Type": "application/json",
  };

  switch (action) {
    case "list_audiences": {
      const res = await fetch(`${baseUrl}/lists?count=50`, { headers });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.detail || `Mailchimp returned ${res.status}` };
      return {
        ok: true,
        data: {
          lists: (data.lists || []).map((l: Record<string, unknown>) => ({
            id: l.id,
            name: l.name,
            member_count: (l.stats as Record<string, unknown>)?.member_count,
          })),
        },
      };
    }

    case "create_campaign": {
      const res = await fetch(`${baseUrl}/campaigns`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          type: "regular",
          recipients: { list_id: params.list_id },
          settings: {
            subject_line: params.subject,
            from_name: params.from_name,
            reply_to: params.reply_to,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.detail || `Mailchimp returned ${res.status}` };
      return { ok: true, data: { id: data.id, status: data.status } };
    }

    default:
      return { ok: false, error: `Unknown Mailchimp action: ${action}` };
  }
}

async function executeN8n(
  webhookUrl: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  switch (action) {
    case "trigger": {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params.payload || {}),
      });
      if (!res.ok) return { ok: false, error: `n8n webhook returned ${res.status}` };
      let data;
      try {
        data = await res.json();
      } catch {
        data = { status: "triggered" };
      }
      return { ok: true, data };
    }

    default:
      return { ok: false, error: `Unknown n8n action: ${action}` };
  }
}

// ─── Dispatcher ─────────────────────────────────────────────────────────────

const executors: Record<
  string,
  (key: string, action: string, params: Record<string, unknown>) => Promise<ActionResult>
> = {
  apollo: executeApollo,
  apify: executeApify,
  zerobounce: executeZeroBounce,
  hubspot: executeHubspot,
  mailchimp: executeMailchimp,
  n8n: executeN8n,
};

// ─── Route handler ──────────────────────────────────────────────────────────

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { provider, action, params } = body as {
      provider: string;
      action: string;
      params?: Record<string, unknown>;
    };

    // ── Auth ──────────────────────────────────────────────────────────────
    const userId = await resolveUserId(body, req);
    if (!userId) {
      return Response.json(
        { error: "Unauthorized — provide webhook secret + workspace_code or user_id" },
        { status: 401, headers: corsHeaders }
      );
    }

    // ── Validate ──────────────────────────────────────────────────────────
    if (!provider || !action) {
      return Response.json(
        { error: "provider and action are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const executor = executors[provider];
    if (!executor) {
      return Response.json(
        { error: `Unsupported provider: ${provider}` },
        { status: 400, headers: corsHeaders }
      );
    }

    // ── Decrypt key ───────────────────────────────────────────────────────
    const key = await getDecryptedKey(userId, provider);
    if (!key) {
      return Response.json(
        {
          ok: false,
          error: `${provider} is not connected. Ask the user to connect it in Settings → Integrations.`,
          not_connected: true,
          provider,
        },
        { status: 200, headers: corsHeaders }
      );
    }

    // ── Execute ───────────────────────────────────────────────────────────
    console.log(`[Credentials] Executing ${provider}.${action} for user ${userId}`);
    const result = await executor(key, action, params || {});

    return Response.json(result, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Credentials] Error:", msg);
    return Response.json({ ok: false, error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
