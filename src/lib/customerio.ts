/**
 * Customer.io integration — marketing campaigns & user sync.
 *
 * Uses two APIs:
 *   - Track API (track.customer.io) — identify/update people, track events
 *   - App API (api.customer.io) — trigger broadcasts, manage campaigns
 *
 * Env vars:
 *   CUSTOMERIO_SITE_ID        — Track API site ID
 *   CUSTOMERIO_TRACK_API_KEY  — Track API key
 *   CUSTOMERIO_APP_API_KEY    — App API key (Bearer token)
 */

const TRACK_BASE = "https://track.customer.io/api/v1";
const APP_BASE = "https://api.customer.io/v1";

function getTrackAuth(): string {
  const siteId = process.env.CUSTOMERIO_SITE_ID;
  const apiKey = process.env.CUSTOMERIO_TRACK_API_KEY;
  if (!siteId || !apiKey) throw new Error("CUSTOMERIO_SITE_ID and CUSTOMERIO_TRACK_API_KEY are required");
  return "Basic " + Buffer.from(`${siteId}:${apiKey}`).toString("base64");
}

function getAppKey(): string {
  const key = process.env.CUSTOMERIO_APP_API_KEY;
  if (!key) throw new Error("CUSTOMERIO_APP_API_KEY is required");
  return key;
}

// ── Track API: Identify / Update a person ────────────────────────────────────

export interface CustomerioIdentifyParams {
  /** Unique user ID (Supabase user ID) */
  id: string;
  email: string;
  /** Unix timestamp (seconds) when the user signed up */
  created_at?: number;
  /** Additional attributes */
  [key: string]: unknown;
}

/**
 * Create or update a person in Customer.io.
 * Call this on signup and whenever profile data changes.
 */
export async function identifyUser(params: CustomerioIdentifyParams): Promise<void> {
  const { id, ...attributes } = params;
  const res = await fetch(`${TRACK_BASE}/customers/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: {
      Authorization: getTrackAuth(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(attributes),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Customer.io identify failed (${res.status}): ${err}`);
  }
}

// ── Track API: Track an event ────────────────────────────────────────────────

export interface CustomerioEventParams {
  /** User ID */
  id: string;
  /** Event name (e.g. "plan_upgraded", "first_message_sent") */
  name: string;
  /** Event data */
  data?: Record<string, unknown>;
}

/**
 * Track an event for a user. Events can trigger campaigns in Customer.io.
 */
export async function trackEvent(params: CustomerioEventParams): Promise<void> {
  const { id, name, data } = params;
  const res = await fetch(`${TRACK_BASE}/customers/${encodeURIComponent(id)}/events`, {
    method: "POST",
    headers: {
      Authorization: getTrackAuth(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name, data: data || {} }),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Customer.io track event failed (${res.status}): ${err}`);
  }
}

// ── Track API: Delete a person ───────────────────────────────────────────────

export async function deleteUser(id: string): Promise<void> {
  const res = await fetch(`${TRACK_BASE}/customers/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { Authorization: getTrackAuth() },
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Customer.io delete failed (${res.status}): ${err}`);
  }
}

// ── App API: Trigger a broadcast ─────────────────────────────────────────────

export interface CustomerioBroadcastParams {
  /** Broadcast ID (created in Customer.io dashboard) */
  broadcastId: number;
  /** Optional: filter recipients by segment, or send to all */
  data?: Record<string, unknown>;
  /** Optional: specific recipient emails (overrides segment) */
  emails?: string[];
}

/**
 * Trigger a broadcast campaign. Create the broadcast in Customer.io dashboard
 * first (with template), then trigger it via API.
 */
export async function triggerBroadcast(params: CustomerioBroadcastParams): Promise<{ id: string }> {
  const { broadcastId, data, emails } = params;

  const body: Record<string, unknown> = {};
  if (data) body.data = data;
  if (emails && emails.length > 0) {
    body.emails = emails;
  }

  const res = await fetch(`${APP_BASE}/campaigns/${broadcastId}/triggers`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getAppKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Customer.io broadcast trigger failed (${res.status}): ${err}`);
  }
  return res.json();
}

// ── App API: List campaigns ──────────────────────────────────────────────────

export async function listCampaigns(): Promise<unknown[]> {
  const res = await fetch(`${APP_BASE}/campaigns`, {
    headers: { Authorization: `Bearer ${getAppKey()}` },
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Customer.io list campaigns failed (${res.status}): ${err}`);
  }
  const data = await res.json();
  return data.campaigns || [];
}

// ── App API: Get campaign metrics ────────────────────────────────────────────

export async function getCampaignMetrics(campaignId: number): Promise<Record<string, unknown>> {
  const res = await fetch(`${APP_BASE}/campaigns/${campaignId}/metrics`, {
    headers: { Authorization: `Bearer ${getAppKey()}` },
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Customer.io campaign metrics failed (${res.status}): ${err}`);
  }
  return res.json();
}

// ── Bulk sync: Push all users from Supabase to Customer.io ──────────────────

import { createClient } from "@supabase/supabase-js";

/**
 * Sync all users from Supabase profiles table to Customer.io.
 * Returns count of synced users.
 */
export async function syncAllUsers(): Promise<{ synced: number; errors: string[] }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error("Supabase credentials not configured");
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Get all profiles
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, full_name, business_name, industry, plan, company_size, company_stage, strategy, icp_template, created_at, updated_at");

  if (error) throw new Error(`Supabase query failed: ${error.message}`);
  if (!profiles || profiles.length === 0) return { synced: 0, errors: [] };

  // Get emails from auth.users
  const { data: authUsers, error: authError } = await supabase.auth.admin.listUsers();
  if (authError) throw new Error(`Auth query failed: ${authError.message}`);

  const emailMap = new Map<string, string>();
  for (const u of authUsers.users) {
    if (u.email) emailMap.set(u.id, u.email);
  }

  let synced = 0;
  const errors: string[] = [];

  // Sync in batches of 10 to avoid rate limits
  for (let i = 0; i < profiles.length; i += 10) {
    const batch = profiles.slice(i, i + 10);
    const promises = batch.map(async (profile) => {
      const email = emailMap.get(profile.id);
      if (!email) return; // skip users without email

      try {
        await identifyUser({
          id: profile.id,
          email,
          created_at: Math.floor(new Date(profile.created_at).getTime() / 1000),
          full_name: profile.full_name || undefined,
          business_name: profile.business_name || undefined,
          industry: profile.industry || undefined,
          plan: profile.plan || "free",
          company_size: profile.company_size || undefined,
          company_stage: profile.company_stage || undefined,
          strategy: profile.strategy || undefined,
          icp_template: profile.icp_template || undefined,
          updated_at: profile.updated_at || undefined,
        });
        synced++;
      } catch (err) {
        errors.push(`${email}: ${err instanceof Error ? err.message : String(err)}`);
      }
    });
    await Promise.all(promises);

    // Small delay between batches to respect rate limits
    if (i + 10 < profiles.length) {
      await new Promise(r => setTimeout(r, 200));
    }
  }

  return { synced, errors };
}
