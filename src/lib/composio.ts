import crypto from "crypto";

const BASE = "https://backend.composio.dev/api/v3";

function key(): string {
  const k = process.env.COMPOSIO_API_KEY;
  if (!k) throw new Error("COMPOSIO_API_KEY is not set");
  return k;
}

function headers() {
  return { "x-api-key": key(), "Content-Type": "application/json" };
}

export type ComposioToolkit =
  | "gmail"
  | "googlecalendar"
  | "reddit"
  | "instagram"
  | "facebook"
  | "youtube"
  | "outlook"
  | "googledrive"
  | "googlesheets"
  | "googledocs"
  | "google_analytics"
  | "googlemeet"
  | "zoom"
  | "microsoft_teams"
  | "notion";

const TOOLKIT_ENV_VAR: Record<ComposioToolkit, string> = {
  gmail: "COMPOSIO_AUTH_CONFIG_GMAIL",
  googlecalendar: "COMPOSIO_AUTH_CONFIG_CALENDAR",
  reddit: "COMPOSIO_AUTH_CONFIG_REDDIT",
  instagram: "COMPOSIO_AUTH_CONFIG_INSTAGRAM",
  facebook: "COMPOSIO_AUTH_CONFIG_FACEBOOK",
  youtube: "COMPOSIO_AUTH_CONFIG_YOUTUBE",
  outlook: "COMPOSIO_AUTH_CONFIG_OUTLOOK",
  googledrive: "COMPOSIO_AUTH_CONFIG_DRIVE",
  googlesheets: "COMPOSIO_AUTH_CONFIG_SHEETS",
  googledocs: "COMPOSIO_AUTH_CONFIG_DOCS",
  google_analytics: "COMPOSIO_AUTH_CONFIG_ANALYTICS",
  googlemeet: "COMPOSIO_AUTH_CONFIG_MEET",
  zoom: "COMPOSIO_AUTH_CONFIG_ZOOM",
  microsoft_teams: "COMPOSIO_AUTH_CONFIG_TEAMS",
  notion: "COMPOSIO_AUTH_CONFIG_NOTION",
};

export function authConfigIdFor(toolkit: ComposioToolkit): string {
  const envVar = TOOLKIT_ENV_VAR[toolkit];
  const v = process.env[envVar];
  if (!v) throw new Error(`${envVar} is not set`);
  return v;
}

export function providerToToolkit(provider: string): ComposioToolkit | null {
  switch (provider) {
    case "gmail": return "gmail";
    case "google_calendar": return "googlecalendar";
    case "reddit": return "reddit";
    case "instagram": return "instagram";
    case "facebook": return "facebook";
    case "youtube": return "youtube";
    case "outlook": return "outlook";
    case "google_drive": return "googledrive";
    case "google_sheets": return "googlesheets";
    case "google_docs": return "googledocs";
    case "google_analytics": return "google_analytics";
    case "google_meet": return "googlemeet";
    case "zoom": return "zoom";
    case "microsoft_teams": return "microsoft_teams";
    case "notion": return "notion";
    default: return null;
  }
}

export function toolkitToProvider(slug: string): string | null {
  switch (slug) {
    case "gmail": return "gmail";
    case "googlecalendar": return "google_calendar";
    case "reddit": return "reddit";
    case "instagram": return "instagram";
    case "facebook": return "facebook";
    case "youtube": return "youtube";
    case "outlook": return "outlook";
    case "googledrive": return "google_drive";
    case "googlesheets": return "google_sheets";
    case "googledocs": return "google_docs";
    case "google_analytics": return "google_analytics";
    case "googlemeet": return "google_meet";
    case "zoom": return "zoom";
    case "microsoft_teams": return "microsoft_teams";
    case "notion": return "notion";
    default: return null;
  }
}

/**
 * Map each Ultron chat-tool name to the Composio toolkit it depends on
 * (null = no connection required). The smart filter in chat/v2 uses this
 * to drop tools for toolkits the user hasn't connected.
 */
export const TOOL_REQUIRES_TOOLKIT: Record<string, ComposioToolkit | null> = {
  gmail_send_email: "gmail",
  gmail_read_emails: "gmail",
  gcal_list_events: "googlecalendar",
  gcal_create_event: "googlecalendar",
  gcal_delete_event: "googlecalendar",
  reddit_submit_post: "reddit",
  reddit_comment_on_post: "reddit",
  reddit_vote: "reddit",
  instagram_publish_post: "instagram",
  instagram_get_insights: "instagram",
  instagram_list_posts: "instagram",
  facebook_publish_post: "facebook",
  facebook_list_posts: "facebook",
  facebook_get_insights: "facebook",
  youtube_search: "youtube",
  youtube_get_video_details: "youtube",
  youtube_list_my_videos: "youtube",
  // Meta-tools for Batch 3 toolkits — single dispatcher per toolkit,
  // model picks the action slug from the description examples.
  outlook_action: "outlook",
  google_drive_action: "googledrive",
  google_sheets_action: "googlesheets",
  google_docs_action: "googledocs",
  google_analytics_action: "google_analytics",
  google_meet_action: "googlemeet",
  zoom_action: "zoom",
  microsoft_teams_action: "microsoft_teams",
  // notion_action is an existing tool — keeps working for legacy direct-Notion
  // users (integration backend != "composio"), routes through Composio when
  // the user has connected via the new flow. Gating to "notion" toolkit so
  // it's dropped for users who've never connected Notion at all.
  notion_action: "notion",
};

export async function initiateConnection(opts: {
  toolkit: ComposioToolkit;
  userId: string;
  callbackUrl: string;
}): Promise<{ redirectUrl: string; connectedAccountId: string }> {
  const authConfigId = authConfigIdFor(opts.toolkit);
  const res = await fetch(`${BASE}/connected_accounts`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      auth_config: { id: authConfigId },
      connection: {
        user_id: opts.userId,
        callback_url: opts.callbackUrl,
      },
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Composio initiate failed ${res.status}: ${text.slice(0, 500)}`);
  }
  const data = await res.json();
  return {
    redirectUrl: data.redirect_url || data.redirect_uri,
    connectedAccountId: data.id,
  };
}

export async function getConnection(connectedAccountId: string): Promise<{
  status: string;
  toolkitSlug?: string;
  userId?: string;
}> {
  const res = await fetch(`${BASE}/connected_accounts/${connectedAccountId}`, {
    headers: headers(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Composio getConnection failed ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  return {
    status: data.status,
    toolkitSlug: data?.toolkit?.slug || data?.appName,
    userId: data?.user_id || data?.connection?.user_id,
  };
}

export async function listUserConnections(userId: string): Promise<Array<{
  id: string;
  status: string;
  toolkitSlug: string;
}>> {
  const url = new URL(`${BASE}/connected_accounts`);
  url.searchParams.set("user_ids", userId);
  const res = await fetch(url.toString(), { headers: headers() });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Composio list failed ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  return (data.items || []).map((i: Record<string, unknown>) => ({
    id: i.id as string,
    status: i.status as string,
    toolkitSlug: ((i.toolkit as Record<string, unknown>)?.slug as string) || "",
  }));
}

export async function executeTool(opts: {
  toolSlug: string;
  userId: string;
  arguments: Record<string, unknown>;
}): Promise<{ successful: boolean; data?: unknown; error?: string }> {
  const res = await fetch(`${BASE}/tools/execute/${opts.toolSlug}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      user_id: opts.userId,
      arguments: opts.arguments,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    return { successful: false, error: `Composio execute ${res.status}: ${text.slice(0, 500)}` };
  }
  const data = await res.json();
  return {
    successful: !!data.successful,
    data: data.data,
    error: data.error,
  };
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader) return false;
  const secret = process.env.COMPOSIO_WEBHOOK_SECRET;
  if (!secret) return false;
  const provided = signatureHeader.startsWith("sha256=") ? signatureHeader.slice(7) : signatureHeader;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  if (provided.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}
