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

  console.log("[OAuth Callback] Token exchange — provider:", provider, "CLIENT_ID present:", !!clientId, "CLIENT_SECRET present:", !!clientSecret, "code length:", code.length, "redirect_uri:", redirectUri);

  if (!clientId || !clientSecret) {
    throw new Error(`${provider} OAuth not configured`);
  }

  switch (provider) {
    case "slack": {
      const tokenUrl = "https://slack.com/api/oauth.v2.access";
      console.log("[OAuth Callback] Slack token exchange — URL:", tokenUrl);
      const exchangeStart = Date.now();
      const res = await fetch(tokenUrl, {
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
      console.log("[OAuth Callback] Slack token response — status:", res.status, "ok:", data.ok, "error:", data.error || "(none)", "duration:", Date.now() - exchangeStart, "ms");
      if (!data.ok) throw new Error(data.error || "Slack OAuth failed");
      console.log("[OAuth Callback] Slack token success — team:", data.team?.name, "access_token length:", data.access_token?.length);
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
      const tokenUrl = "https://api.hubapi.com/oauth/v1/token";
      console.log("[OAuth Callback] HubSpot token exchange — URL:", tokenUrl);
      const exchangeStart = Date.now();
      const res = await fetch(tokenUrl, {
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
      console.log("[OAuth Callback] HubSpot token response — status:", res.status, "has error:", !!data.error, "error:", data.message || data.error || "(none)", "duration:", Date.now() - exchangeStart, "ms");
      if (data.error) throw new Error(data.message || "HubSpot OAuth failed");
      console.log("[OAuth Callback] HubSpot token success — access_token length:", data.access_token?.length, "refresh_token present:", !!data.refresh_token, "expires_in:", data.expires_in);
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        metadata: { expires_in: data.expires_in },
      };
    }

    case "notion": {
      const tokenUrl = "https://api.notion.com/v1/oauth/token";
      console.log("[OAuth Callback] Notion token exchange — URL:", tokenUrl);
      const exchangeStart = Date.now();
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const res = await fetch(tokenUrl, {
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
      console.log("[OAuth Callback] Notion token response — status:", res.status, "has error:", !!data.error, "error:", data.error || "(none)", "duration:", Date.now() - exchangeStart, "ms");
      if (data.error) throw new Error(data.error || "Notion OAuth failed");
      console.log("[OAuth Callback] Notion token success — workspace:", data.workspace_name, "access_token length:", data.access_token?.length);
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
      const tokenUrl = "https://airtable.com/oauth2/v1/token";
      console.log("[OAuth Callback] Airtable token exchange — URL:", tokenUrl);
      const exchangeStart = Date.now();
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const res = await fetch(tokenUrl, {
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
      console.log("[OAuth Callback] Airtable token response — status:", res.status, "has error:", !!data.error, "error:", data.error_description || data.error || "(none)", "duration:", Date.now() - exchangeStart, "ms");
      if (data.error) throw new Error(data.error_description || "Airtable OAuth failed");
      console.log("[OAuth Callback] Airtable token success — access_token length:", data.access_token?.length, "refresh_token present:", !!data.refresh_token);
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        metadata: { expires_in: data.expires_in },
      };
    }

    case "clickup": {
      const tokenUrl = `https://api.clickup.com/api/v2/oauth/token?client_id=${clientId}&client_secret=${clientSecret}&code=${code}`;
      console.log("[OAuth Callback] ClickUp token exchange — URL:", "https://api.clickup.com/api/v2/oauth/token");
      const exchangeStart = Date.now();
      const res = await fetch(tokenUrl, {
        method: "POST",
      });
      const data = await res.json();
      console.log("[OAuth Callback] ClickUp token response — status:", res.status, "has access_token:", !!data.access_token, "error:", data.err || "(none)", "duration:", Date.now() - exchangeStart, "ms");
      if (!data.access_token) throw new Error(data.err || "ClickUp OAuth failed");
      console.log("[OAuth Callback] ClickUp token success — access_token length:", data.access_token?.length);
      return {
        accessToken: data.access_token,
      };
    }

    case "calendly": {
      const tokenUrl = "https://auth.calendly.com/oauth/token";
      console.log("[OAuth Callback] Calendly token exchange — URL:", tokenUrl);
      const exchangeStart = Date.now();
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const res = await fetch(tokenUrl, {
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
      console.log("[OAuth Callback] Calendly token response — status:", res.status, "has error:", !!data.error, "error:", data.error_description || data.error || "(none)", "duration:", Date.now() - exchangeStart, "ms");
      if (data.error) throw new Error(data.error_description || "Calendly OAuth failed");
      console.log("[OAuth Callback] Calendly token success — access_token length:", data.access_token?.length, "refresh_token present:", !!data.refresh_token);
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
  const startTime = Date.now();
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  console.log("[OAuth Callback] GET request — code present:", !!code, "code length:", code?.length ?? 0, "state present:", !!stateParam, "error:", error || "(none)");

  if (error) {
    console.error("[OAuth Callback] Provider returned error:", error);
    return popupHtml(false, "unknown", error);
  }

  if (!code || !stateParam) {
    console.error("[OAuth Callback] Missing code or state — code:", !!code, "state:", !!stateParam);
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
    console.log("[OAuth Callback] State decoded — provider:", provider, "user:", userId.substring(0, 8));
  } catch (err) {
    console.error("[OAuth Callback] Failed to decode state parameter:", err instanceof Error ? err.message : String(err));
    return popupHtml(false, "unknown", "Invalid state parameter");
  }

  // Exchange code for token
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;
  const redirectUri = `${baseUrl}/api/integrations/oauth/callback`;

  console.log("[OAuth Callback] Env check — SUPABASE_URL present:", !!process.env.NEXT_PUBLIC_SUPABASE_URL, "SERVICE_ROLE_KEY present:", !!process.env.SUPABASE_SERVICE_ROLE_KEY, "APP_URL:", baseUrl);

  let result: TokenExchangeResult;
  try {
    result = await exchangeToken(provider, code, redirectUri);
  } catch (err) {
    console.error(`[OAuth Callback] ${provider} token exchange failed — error:`, err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return popupHtml(false, provider, err instanceof Error ? err.message : "Token exchange failed");
  }

  // Encrypt and store
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    console.log("[OAuth Callback] Encrypting access token — token length:", result.accessToken?.length, "refresh_token present:", !!result.refreshToken);
    let encryptedToken: string;
    try {
      encryptedToken = encrypt(result.accessToken);
      console.log("[OAuth Callback] Encryption success — encrypted length:", encryptedToken.length);
    } catch (encErr) {
      console.error("[OAuth Callback] Encryption FAILED:", encErr instanceof Error ? encErr.message : String(encErr));
      throw encErr;
    }

    const now = new Date().toISOString();

    // Build metadata including refresh token if present
    const metadata: Record<string, unknown> = { ...result.metadata };
    if (result.refreshToken) {
      try {
        metadata.refresh_token_encrypted = encrypt(result.refreshToken);
        console.log("[OAuth Callback] Refresh token encrypted successfully");
      } catch (encErr) {
        console.error("[OAuth Callback] Refresh token encryption FAILED:", encErr instanceof Error ? encErr.message : String(encErr));
        throw encErr;
      }
    }
    metadata.connected_via = "oauth";

    // Check if integration already exists
    console.log("[OAuth Callback] Checking for existing integration — user:", userId.substring(0, 8), "provider:", provider);
    const { data: existing, error: selectErr } = await supabase
      .from("integrations")
      .select("id")
      .eq("user_id", userId)
      .eq("provider", provider)
      .single();

    if (selectErr && selectErr.code !== "PGRST116") {
      console.error("[OAuth Callback] DB select error:", selectErr.message, "code:", selectErr.code);
    }

    if (existing) {
      console.log("[OAuth Callback] Updating existing integration — id:", existing.id, "provider:", provider);
      const { error: updateErr } = await supabase
        .from("integrations")
        .update({
          api_key_encrypted: encryptedToken,
          status: "active",
          metadata,
          updated_at: now,
        })
        .eq("id", existing.id);

      if (updateErr) {
        console.error("[OAuth Callback] DB update FAILED:", updateErr.message, "code:", updateErr.code);
        throw new Error(`DB update failed: ${updateErr.message}`);
      }
      console.log("[OAuth Callback] DB update success — provider:", provider, "user:", userId.substring(0, 8));
    } else {
      console.log("[OAuth Callback] Inserting new integration — provider:", provider, "user:", userId.substring(0, 8));
      const { error: insertErr } = await supabase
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

      if (insertErr) {
        console.error("[OAuth Callback] DB insert FAILED:", insertErr.message, "code:", insertErr.code);
        throw new Error(`DB insert failed: ${insertErr.message}`);
      }
      console.log("[OAuth Callback] DB insert success — provider:", provider, "user:", userId.substring(0, 8));
    }

    console.log("[OAuth Callback] SUCCESS — provider:", provider, "user:", userId.substring(0, 8), "total duration:", Date.now() - startTime, "ms");
    return popupHtml(true, provider);
  } catch (err) {
    console.error(`[OAuth Callback] Failed to save ${provider} token — error:`, err instanceof Error ? err.message : String(err), "user:", userId.substring(0, 8), "duration:", Date.now() - startTime, "ms");
    return popupHtml(false, provider, "Failed to save credentials");
  }
}
