/**
 * GET /api/integrations/oauth?provider=slack
 *
 * Initiates the OAuth flow for a given provider.
 * Redirects the user to the provider's consent screen.
 * After consent, the provider redirects to /api/integrations/oauth/callback.
 */

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

// ── Provider OAuth configs ──────────────────────────────────────────────────

interface OAuthConfig {
  authorizeUrl: string;
  scopes: string[];
  extraParams?: Record<string, string>;
}

function getProviderConfig(provider: string): OAuthConfig | null {
  switch (provider) {
    case "slack":
      return {
        authorizeUrl: "https://slack.com/oauth/v2/authorize",
        scopes: [
          "channels:read", "channels:history", "chat:write",
          "users:read", "groups:read", "im:read",
        ],
      };
    case "hubspot":
      return {
        authorizeUrl: "https://app.hubspot.com/oauth/authorize",
        scopes: [
          "crm.objects.contacts.read", "crm.objects.contacts.write",
          "crm.objects.deals.read", "crm.objects.companies.read",
        ],
      };
    case "notion":
      return {
        authorizeUrl: "https://api.notion.com/v1/oauth/authorize",
        scopes: [],
        extraParams: { owner: "user", response_type: "code" },
      };
    case "airtable":
      return {
        authorizeUrl: "https://airtable.com/oauth2/v1/authorize",
        scopes: [
          "data.records:read", "data.records:write",
          "schema.bases:read", "schema.bases:write",
        ],
        extraParams: { response_type: "code" },
      };
    case "clickup":
      return {
        authorizeUrl: "https://app.clickup.com/api",
        scopes: [],
      };
    case "calendly":
      return {
        authorizeUrl: "https://auth.calendly.com/oauth/authorize",
        scopes: [],
        extraParams: { response_type: "code" },
      };
    case "github":
      return {
        authorizeUrl: "https://github.com/login/oauth/authorize",
        scopes: ["repo", "read:org", "read:user", "user:email"],
        extraParams: { response_type: "code" },
      };
    default:
      return null;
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
    case "github": return process.env.GITHUB_CLIENT_ID || null;
    default: return null;
  }
}

// ── Auth helper ──────────────────────────────────────────────────────────────

async function getUser(req: Request): Promise<string | null> {
  // Token can come from header or query param (popup redirect can't set headers)
  const url = new URL(req.url);
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace("Bearer ", "") || url.searchParams.get("token");

  console.log("[OAuth Init] Auth check — header present:", !!authHeader, "query token present:", !!url.searchParams.get("token"), "token length:", token?.length ?? 0);

  if (!token) return null;

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const { data, error } = await supabase.auth.getUser(token);

  if (error) {
    console.error("[OAuth Init] Auth getUser error:", error.message);
  }

  return data.user?.id || null;
}

// ── GET handler ──────────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const startTime = Date.now();
  const url = new URL(req.url);
  const provider = url.searchParams.get("provider");

  console.log("[OAuth Init] GET request — provider:", provider);

  if (!provider) {
    console.warn("[OAuth Init] Missing provider parameter");
    return Response.json({ error: "provider is required" }, { status: 400 });
  }

  const config = getProviderConfig(provider);
  if (!config) {
    console.warn("[OAuth Init] Unsupported provider:", provider);
    return Response.json({ error: `Unsupported OAuth provider: ${provider}` }, { status: 400 });
  }

  const clientId = getClientId(provider);
  console.log("[OAuth Init] Env check — CLIENT_ID present:", !!clientId, "SUPABASE_URL present:", !!process.env.NEXT_PUBLIC_SUPABASE_URL, "SERVICE_ROLE_KEY present:", !!process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!clientId) {
    console.error("[OAuth Init] Missing CLIENT_ID for provider:", provider);
    return Response.json({ error: `${provider} OAuth not configured. Set ${provider.toUpperCase()}_CLIENT_ID env var.` }, { status: 503 });
  }

  // Get user ID to encode in state
  const userId = await getUser(req);
  if (!userId) {
    console.warn("[OAuth Init] Authentication failed — no valid user found for provider:", provider);
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  console.log("[OAuth Init] Authenticated user:", userId.substring(0, 8), "provider:", provider);

  // Build callback URL — GitHub uses its own dedicated callback route
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;
  const redirectUri = provider === "github"
    ? `${baseUrl}/api/auth/callback/github`
    : `${baseUrl}/api/integrations/oauth/callback`;

  // Encode state with provider + user ID (will validate on callback)
  const state = Buffer.from(JSON.stringify({ provider, userId })).toString("base64url");

  console.log("[OAuth Init] OAuth URL construction — redirect_uri:", redirectUri, "scopes:", config.scopes.join(",") || "(none)", "state provider:", provider, "state user:", userId.substring(0, 8));

  // Build authorize URL
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    ...(config.scopes.length > 0 ? { scope: config.scopes.join(provider === "hubspot" ? " " : ",") } : {}),
    ...(config.extraParams || {}),
  });

  // Provider-specific adjustments
  if (provider === "slack") {
    // Slack uses "user_scope" for user tokens, "scope" for bot tokens
    params.delete("scope");
    params.set("scope", config.scopes.join(","));
  }

  if (provider === "hubspot" || provider === "airtable") {
    params.set("response_type", "code");
  }

  if (provider === "clickup") {
    // ClickUp uses a different OAuth URL pattern
    const clickupUrl = `https://app.clickup.com/api?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;
    console.log("[OAuth Init] Redirecting to ClickUp OAuth — duration:", Date.now() - startTime, "ms");
    return Response.redirect(clickupUrl);
  }

  const authorizeUrl = `${config.authorizeUrl}?${params.toString()}`;
  console.log("[OAuth Init] Redirecting to", provider, "OAuth — authorize URL host:", new URL(config.authorizeUrl).host, "duration:", Date.now() - startTime, "ms");
  return Response.redirect(authorizeUrl);
}
