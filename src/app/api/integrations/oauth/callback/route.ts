/**
 * GET /api/integrations/oauth/callback
 *
 * Handles the OAuth redirect from providers (Slack, HubSpot, Notion, etc.).
 * Exchanges the authorization code for an access token, encrypts it,
 * and stores it in the integrations table.
 * Then closes the popup window with a success/error message to the parent.
 */

import { createClient } from "@supabase/supabase-js";
import { encrypt } from "@/lib/encryption";

export const dynamic = "force-dynamic";

// ── Token exchange configs ──────────────────────────────────────────────────

interface TokenExchangeResult {
  accessToken: string;
  refreshToken?: string;
  metadata?: Record<string, unknown>;
}

function getClientSecret(provider: string): string | null {
  switch (provider) {
    case "slack": return process.env.SLACK_CLIENT_SECRET || null;
    case "hubspot": return process.env.HUBSPOT_CLIENT_SECRET || null;
    case "notion": return process.env.NOTION_CLIENT_SECRET || null;
    case "airtable": return process.env.AIRTABLE_CLIENT_SECRET || null;
    case "clickup": return process.env.CLICKUP_CLIENT_SECRET || null;
    case "calendly": return process.env.CALENDLY_CLIENT_SECRET || null;
    default: return null;
  }
}

function getClientId(provider: string): string | null {
  switch (provider) {
    case "slack": return process.env.SLACK_CLIENT_ID || null;
    case "hubspot": return process.env.HUBSPOT_CLIENT_ID || null;
    case "notion": return process.env.NOTION_CLIENT_ID || null;
    case "airtable": return process.env.AIRTABLE_CLIENT_ID || null;
    case "clickup": return process.env.CLICKUP_CLIENT_ID || null;
    case "calendly": return process.env.CALENDLY_CLIENT_ID || null;
    default: return null;
  }
}

async function exchangeToken(
  provider: string,
  code: string,
  redirectUri: string
): Promise<TokenExchangeResult> {
  const clientId = getClientId(provider);
  const clientSecret = getClientSecret(provider);

  if (!clientId || !clientSecret) {
    throw new Error(`${provider} OAuth not configured`);
  }

  switch (provider) {
    case "slack": {
      const res = await fetch("https://slack.com/api/oauth.v2.access", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Slack OAuth failed");
      return {
        accessToken: data.access_token,
        metadata: {
          team_id: data.team?.id,
          team_name: data.team?.name,
          bot_user_id: data.bot_user_id,
        },
      };
    }

    case "hubspot": {
      const res = await fetch("https://api.hubapi.com/oauth/v1/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          code,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.message || "HubSpot OAuth failed");
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        metadata: { expires_in: data.expires_in },
      };
    }

    case "notion": {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const res = await fetch("https://api.notion.com/v1/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${basicAuth}`,
        },
        body: JSON.stringify({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error || "Notion OAuth failed");
      return {
        accessToken: data.access_token,
        metadata: {
          workspace_id: data.workspace_id,
          workspace_name: data.workspace_name,
          bot_id: data.bot_id,
        },
      };
    }

    case "airtable": {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const res = await fetch("https://airtable.com/oauth2/v1/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${basicAuth}`,
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error_description || "Airtable OAuth failed");
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        metadata: { expires_in: data.expires_in },
      };
    }

    case "clickup": {
      const res = await fetch(`https://api.clickup.com/api/v2/oauth/token?client_id=${clientId}&client_secret=${clientSecret}&code=${code}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!data.access_token) throw new Error(data.err || "ClickUp OAuth failed");
      return {
        accessToken: data.access_token,
      };
    }

    case "calendly": {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const res = await fetch("https://auth.calendly.com/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${basicAuth}`,
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error_description || "Calendly OAuth failed");
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        metadata: { expires_in: data.expires_in, owner: data.owner, organization: data.organization },
      };
    }

    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

// ── Popup close HTML ────────────────────────────────────────────────────────

function popupHtml(success: boolean, provider: string, error?: string) {
  const message = success
    ? JSON.stringify({ type: "ultron:oauth-success", provider })
    : JSON.stringify({ type: "ultron:oauth-error", provider, error: error || "Unknown error" });

  return new Response(
    `<!DOCTYPE html><html><body><script>
      window.opener?.postMessage(${JSON.stringify(message)}, "*");
      window.close();
    </script><p>${success ? "Connected! You can close this window." : `Error: ${error}`}</p></body></html>`,
    { headers: { "Content-Type": "text/html" } }
  );
}

// ── GET handler ──────────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return popupHtml(false, "unknown", error);
  }

  if (!code || !stateParam) {
    return popupHtml(false, "unknown", "Missing code or state parameter");
  }

  // Decode state
  let provider: string;
  let userId: string;
  try {
    const state = JSON.parse(Buffer.from(stateParam, "base64url").toString());
    provider = state.provider;
    userId = state.userId;
    if (!provider || !userId) throw new Error("Invalid state");
  } catch {
    return popupHtml(false, "unknown", "Invalid state parameter");
  }

  // Exchange code for token
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;
  const redirectUri = `${baseUrl}/api/integrations/oauth/callback`;

  let result: TokenExchangeResult;
  try {
    result = await exchangeToken(provider, code, redirectUri);
  } catch (err) {
    console.error(`[oauth/callback] ${provider} token exchange failed:`, err);
    return popupHtml(false, provider, err instanceof Error ? err.message : "Token exchange failed");
  }

  // Encrypt and store
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const encryptedToken = encrypt(result.accessToken);
    const now = new Date().toISOString();

    // Build metadata including refresh token if present
    const metadata: Record<string, unknown> = { ...result.metadata };
    if (result.refreshToken) {
      metadata.refresh_token_encrypted = encrypt(result.refreshToken);
    }
    metadata.connected_via = "oauth";

    // Check if integration already exists
    const { data: existing } = await supabase
      .from("integrations")
      .select("id")
      .eq("user_id", userId)
      .eq("provider", provider)
      .single();

    if (existing) {
      await supabase
        .from("integrations")
        .update({
          api_key_encrypted: encryptedToken,
          status: "active",
          metadata,
          updated_at: now,
        })
        .eq("id", existing.id);
    } else {
      await supabase
        .from("integrations")
        .insert({
          user_id: userId,
          provider,
          api_key_encrypted: encryptedToken,
          status: "active",
          metadata,
          created_at: now,
          updated_at: now,
        });
    }

    return popupHtml(true, provider);
  } catch (err) {
    console.error(`[oauth/callback] Failed to save ${provider} token:`, err);
    return popupHtml(false, provider, "Failed to save credentials");
  }
}
