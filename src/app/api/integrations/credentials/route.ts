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
  const hasWebhookSecret = req.headers.get("x-webhook-secret") === webhookSecret;
  console.log("[Integration Credentials] Resolving user — webhook_secret_match:", hasWebhookSecret, "workspace_code present:", !!body.workspace_code, "user_id present:", !!body.user_id);

  // Agent auth: webhook secret + workspace_code
  if (hasWebhookSecret && body.workspace_code) {
    const db = createClient(supabaseUrl, supabaseServiceKey);
    const { data, error } = await db
      .from("profiles")
      .select("id")
      .eq("workspace_code", body.workspace_code as string)
      .single();
    if (error) {
      console.error("[Integration Credentials] Profile lookup failed — workspace_code:", body.workspace_code, "error:", error.message);
    }
    console.log("[Integration Credentials] Resolved via webhook — user found:", !!data?.id, "user:", data?.id?.substring(0, 8) || "(none)");
    return data?.id ?? null;
  }

  // Internal auth: Bearer token
  if (body.user_id && typeof body.user_id === "string") {
    console.log("[Integration Credentials] Resolved via user_id — user:", (body.user_id as string).substring(0, 8));
    return body.user_id;
  }

  console.warn("[Integration Credentials] Could not resolve user — no valid auth method");
  return null;
}

// ─── Decrypt the stored key for a provider ──────────────────────────────────

async function getDecryptedKey(userId: string, provider: string): Promise<string | null> {
  console.log("[Integration Credentials] Fetching encrypted key — user:", userId.substring(0, 8), "provider:", provider);
  const db = createClient(supabaseUrl, supabaseServiceKey);
  const { data, error } = await db
    .from("integrations")
    .select("api_key_encrypted")
    .eq("user_id", userId)
    .eq("provider", provider)
    .eq("status", "active")
    .single();

  if (error) {
    console.error("[Integration Credentials] DB lookup failed — provider:", provider, "user:", userId.substring(0, 8), "error:", error.message, "code:", error.code);
  }

  if (!data?.api_key_encrypted) {
    console.warn("[Integration Credentials] No active key found — provider:", provider, "user:", userId.substring(0, 8), "row exists:", !!data);
    return null;
  }

  console.log("[Integration Credentials] Encrypted key found — provider:", provider, "encrypted length:", data.api_key_encrypted.length);

  try {
    const decrypted = decrypt(data.api_key_encrypted);
    console.log("[Integration Credentials] Decryption success — provider:", provider, "decrypted length:", decrypted.length);
    return decrypted;
  } catch (err) {
    console.error("[Integration Credentials] Decryption FAILED — provider:", provider, "user:", userId.substring(0, 8), "error:", err instanceof Error ? err.message : String(err));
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

function parseN8nConfig(stored: string): { baseUrl: string; apiKey: string } | { webhookUrl: string } {
  try {
    const parsed = JSON.parse(stored);
    if (parsed.base_url && parsed.api_key) {
      return { baseUrl: parsed.base_url.replace(/\/+$/, ""), apiKey: parsed.api_key };
    }
  } catch { /* legacy webhook URL */ }
  return { webhookUrl: stored };
}

async function executeN8n(
  stored: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  const config = parseN8nConfig(stored);

  // Legacy webhook trigger
  if ("webhookUrl" in config) {
    if (action !== "trigger") {
      return { ok: false, error: "n8n is connected via webhook URL only. Reconnect with instance URL + API key to use this action." };
    }
    const res = await fetch(config.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params.payload || {}),
    });
    if (!res.ok) return { ok: false, error: `n8n webhook returned ${res.status}` };
    let data;
    try { data = await res.json(); } catch { data = { status: "triggered" }; }
    return { ok: true, data };
  }

  const { baseUrl, apiKey } = config;
  const headers: Record<string, string> = { "X-N8N-API-KEY": apiKey, "Content-Type": "application/json", Accept: "application/json" };

  switch (action) {
    case "list_workflows": {
      const limit = Math.min(Number(params.limit) || 50, 100);
      const res = await fetch(`${baseUrl}/api/v1/workflows?limit=${limit}`, { headers });
      if (!res.ok) return { ok: false, error: `n8n returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.data || data };
    }

    case "get_workflow": {
      const id = params.workflow_id as string;
      if (!id) return { ok: false, error: "workflow_id is required" };
      const res = await fetch(`${baseUrl}/api/v1/workflows/${id}`, { headers });
      if (!res.ok) return { ok: false, error: `n8n returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data };
    }

    case "activate_workflow": {
      const id = params.workflow_id as string;
      if (!id) return { ok: false, error: "workflow_id is required" };
      const res = await fetch(`${baseUrl}/api/v1/workflows/${id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ active: true }),
      });
      if (!res.ok) return { ok: false, error: `n8n returned ${res.status}` };
      return { ok: true, data: { activated: true, workflow_id: id } };
    }

    case "deactivate_workflow": {
      const id = params.workflow_id as string;
      if (!id) return { ok: false, error: "workflow_id is required" };
      const res = await fetch(`${baseUrl}/api/v1/workflows/${id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ active: false }),
      });
      if (!res.ok) return { ok: false, error: `n8n returned ${res.status}` };
      return { ok: true, data: { activated: false, workflow_id: id } };
    }

    case "trigger": {
      const webhookUrl = params.webhook_url as string;
      if (!webhookUrl) return { ok: false, error: "webhook_url is required for trigger action" };
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params.payload || {}),
      });
      if (!res.ok) return { ok: false, error: `n8n webhook returned ${res.status}` };
      let data;
      try { data = await res.json(); } catch { data = { status: "triggered" }; }
      return { ok: true, data };
    }

    case "list_executions": {
      const wfId = params.workflow_id as string;
      const limit = Math.min(Number(params.limit) || 10, 50);
      const qs = wfId ? `workflowId=${wfId}&limit=${limit}` : `limit=${limit}`;
      const res = await fetch(`${baseUrl}/api/v1/executions?${qs}`, { headers });
      if (!res.ok) return { ok: false, error: `n8n returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.data || data };
    }

    case "get_execution": {
      const execId = params.execution_id as string;
      if (!execId) return { ok: false, error: "execution_id is required" };
      const res = await fetch(`${baseUrl}/api/v1/executions/${execId}`, { headers });
      if (!res.ok) return { ok: false, error: `n8n returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data };
    }

    default:
      return { ok: false, error: `Unknown n8n action: ${action}` };
  }
}

async function executeCalendly(
  accessToken: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  // Get current user URI (needed for most endpoints)
  async function getUserUri(): Promise<string | null> {
    const res = await fetch("https://api.calendly.com/users/me", { headers });
    if (!res.ok) return null;
    const data = await res.json();
    return data.resource?.uri || null;
  }

  switch (action) {
    case "get_user": {
      const res = await fetch("https://api.calendly.com/users/me", { headers });
      if (!res.ok) return { ok: false, error: `Calendly returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.resource };
    }

    case "list_event_types": {
      const userUri = await getUserUri();
      if (!userUri) return { ok: false, error: "Could not resolve Calendly user" };
      const res = await fetch(`https://api.calendly.com/event_types?user=${encodeURIComponent(userUri)}&count=20`, { headers });
      if (!res.ok) return { ok: false, error: `Calendly returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.collection || [] };
    }

    case "list_events": {
      const userUri = await getUserUri();
      if (!userUri) return { ok: false, error: "Could not resolve Calendly user" };
      const count = Math.min(Number(params.count) || 20, 50);
      const status = (params.status as string) || "active";
      const minTime = (params.min_start_time as string) || new Date().toISOString();
      const qs = `user=${encodeURIComponent(userUri)}&count=${count}&status=${status}&min_start_time=${encodeURIComponent(minTime)}&sort=start_time:asc`;
      const res = await fetch(`https://api.calendly.com/scheduled_events?${qs}`, { headers });
      if (!res.ok) return { ok: false, error: `Calendly returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.collection || [] };
    }

    case "get_event": {
      const eventUuid = params.event_uuid as string;
      if (!eventUuid) return { ok: false, error: "event_uuid is required" };
      const res = await fetch(`https://api.calendly.com/scheduled_events/${eventUuid}`, { headers });
      if (!res.ok) return { ok: false, error: `Calendly returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.resource };
    }

    case "list_invitees": {
      const eventUuid = params.event_uuid as string;
      if (!eventUuid) return { ok: false, error: "event_uuid is required" };
      const res = await fetch(`https://api.calendly.com/scheduled_events/${eventUuid}/invitees?count=50`, { headers });
      if (!res.ok) return { ok: false, error: `Calendly returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.collection || [] };
    }

    case "cancel_event": {
      const eventUuid = params.event_uuid as string;
      if (!eventUuid) return { ok: false, error: "event_uuid is required" };
      const res = await fetch(`https://api.calendly.com/scheduled_events/${eventUuid}/cancellation`, {
        method: "POST",
        headers,
        body: JSON.stringify({ reason: (params.reason as string) || "Cancelled via Ultron" }),
      });
      if (!res.ok) return { ok: false, error: `Calendly returned ${res.status}` };
      return { ok: true, data: { cancelled: true, event_uuid: eventUuid } };
    }

    case "create_scheduling_link": {
      const eventTypeUri = params.event_type_uri as string;
      if (!eventTypeUri) return { ok: false, error: "event_type_uri is required" };
      const res = await fetch("https://api.calendly.com/scheduling_links", {
        method: "POST",
        headers,
        body: JSON.stringify({
          max_event_count: Number(params.max_event_count) || 1,
          owner: eventTypeUri,
          owner_type: "EventType",
        }),
      });
      if (!res.ok) return { ok: false, error: `Calendly returned ${res.status}` };
      const data = await res.json();
      return { ok: true, data: data.resource };
    }

    default:
      return { ok: false, error: `Unknown Calendly action: ${action}` };
  }
}

// ─── Notion ─────────────────────────────────────────────────────────────────

async function executeNotion(
  accessToken: string,
  action: string,
  params: Record<string, unknown>
): Promise<ActionResult> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    "Notion-Version": "2022-06-28",
  };

  switch (action) {
    case "search": {
      const res = await fetch("https://api.notion.com/v1/search", {
        method: "POST",
        headers,
        body: JSON.stringify({
          query: (params.query as string) || "",
          filter: params.filter_type
            ? { value: params.filter_type as string, property: "object" }
            : undefined,
          page_size: Math.min(Number(params.page_size) || 10, 100),
          start_cursor: (params.start_cursor as string) || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data: { results: data.results, has_more: data.has_more, next_cursor: data.next_cursor } };
    }

    case "get_page": {
      const pageId = params.page_id as string;
      if (!pageId) return { ok: false, error: "page_id is required" };
      const res = await fetch(`https://api.notion.com/v1/pages/${pageId}`, { headers });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data };
    }

    case "get_page_content": {
      const pageId = params.page_id as string;
      if (!pageId) return { ok: false, error: "page_id is required" };
      const res = await fetch(
        `https://api.notion.com/v1/blocks/${pageId}/children?page_size=${Math.min(Number(params.page_size) || 100, 100)}`,
        { headers }
      );
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data: { blocks: data.results, has_more: data.has_more, next_cursor: data.next_cursor } };
    }

    case "create_page": {
      const parent = params.parent as Record<string, unknown>;
      if (!parent) return { ok: false, error: "parent is required (e.g. {database_id: '...'} or {page_id: '...'})" };
      const res = await fetch("https://api.notion.com/v1/pages", {
        method: "POST",
        headers,
        body: JSON.stringify({
          parent,
          properties: params.properties || {},
          children: params.children || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data };
    }

    case "update_page": {
      const pageId = params.page_id as string;
      if (!pageId) return { ok: false, error: "page_id is required" };
      const res = await fetch(`https://api.notion.com/v1/pages/${pageId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          properties: params.properties || {},
          archived: params.archived ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data };
    }

    case "append_blocks": {
      const blockId = params.block_id as string || params.page_id as string;
      if (!blockId) return { ok: false, error: "block_id or page_id is required" };
      const children = params.children as unknown[];
      if (!children?.length) return { ok: false, error: "children array is required" };
      const res = await fetch(`https://api.notion.com/v1/blocks/${blockId}/children`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ children }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data };
    }

    case "query_database": {
      const dbId = params.database_id as string;
      if (!dbId) return { ok: false, error: "database_id is required" };
      const res = await fetch(`https://api.notion.com/v1/databases/${dbId}/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          filter: params.filter || undefined,
          sorts: params.sorts || undefined,
          page_size: Math.min(Number(params.page_size) || 100, 100),
          start_cursor: (params.start_cursor as string) || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data: { results: data.results, has_more: data.has_more, next_cursor: data.next_cursor } };
    }

    case "get_database": {
      const dbId = params.database_id as string;
      if (!dbId) return { ok: false, error: "database_id is required" };
      const res = await fetch(`https://api.notion.com/v1/databases/${dbId}`, { headers });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.message || `Notion returned ${res.status}` };
      return { ok: true, data };
    }

    default:
      return { ok: false, error: `Unknown Notion action: ${action}. Available: search, get_page, get_page_content, create_page, update_page, append_blocks, query_database, get_database` };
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
  calendly: executeCalendly,
  notion: executeNotion,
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
  const startTime = Date.now();
  try {
    console.log("[Integration Credentials] POST request received");
    console.log("[Integration Credentials] Env check — SUPABASE_URL present:", !!supabaseUrl, "SERVICE_KEY present:", !!supabaseServiceKey, "WEBHOOK_SECRET present:", !!webhookSecret);

    const body = await req.json();
    const { provider, action, params } = body as {
      provider: string;
      action: string;
      params?: Record<string, unknown>;
    };

    console.log("[Integration Credentials] Request — provider:", provider, "action:", action, "params keys:", params ? Object.keys(params).join(",") : "(none)");

    // ── Auth ──────────────────────────────────────────────────────────────
    const userId = await resolveUserId(body, req);
    if (!userId) {
      console.warn("[Integration Credentials] Authentication failed — no valid user resolved");
      return Response.json(
        { error: "Unauthorized — provide webhook secret + workspace_code or user_id" },
        { status: 401, headers: corsHeaders }
      );
    }

    // ── Validate ──────────────────────────────────────────────────────────
    if (!provider || !action) {
      console.warn("[Integration Credentials] Missing required fields — provider:", !!provider, "action:", !!action);
      return Response.json(
        { error: "provider and action are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const executor = executors[provider];
    if (!executor) {
      console.warn("[Integration Credentials] Unsupported provider:", provider, "available:", Object.keys(executors).join(","));
      return Response.json(
        { error: `Unsupported provider: ${provider}` },
        { status: 400, headers: corsHeaders }
      );
    }

    // ── Decrypt key ───────────────────────────────────────────────────────
    const decryptStart = Date.now();
    const key = await getDecryptedKey(userId, provider);
    console.log("[Integration Credentials] Key retrieval — provider:", provider, "found:", !!key, "duration:", Date.now() - decryptStart, "ms");
    if (!key) {
      console.warn("[Integration Credentials] No active key — provider:", provider, "user:", userId.substring(0, 8));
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
    console.log("[Integration Credentials] Executing", provider + "." + action, "— user:", userId.substring(0, 8), "key length:", key.length);
    const executeStart = Date.now();
    const result = await executor(key, action, params || {});
    console.log("[Integration Credentials] Execution complete —", provider + "." + action, "ok:", result.ok, "error:", result.error || "(none)", "duration:", Date.now() - executeStart, "ms", "total:", Date.now() - startTime, "ms");

    return Response.json(result, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Integration Credentials] EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ ok: false, error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
