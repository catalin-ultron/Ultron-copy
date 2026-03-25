export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient, User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function getAuth(
  req: Request
): Promise<{ db: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const {
      data: { user },
      error,
    } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (user && !error) return { db: client, user };
  return null;
}

type ValidationResult = {
  valid: boolean;
  details?: Record<string, unknown>;
  error?: string;
};

async function validateApollo(apiKey: string): Promise<ValidationResult> {
  try {
    const res = await fetch(
      `https://api.apollo.io/api/v1/auth/health?api_key=${encodeURIComponent(apiKey)}`,
      { method: "GET" }
    );
    if (res.ok) {
      return { valid: true, details: { provider: "apollo" } };
    }
    // Apollo returns 401 for invalid keys
    if (res.status === 401) {
      return { valid: false, error: "Invalid API key" };
    }
    // Try alternative endpoint
    const res2 = await fetch("https://api.apollo.io/v1/mixed_people/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        api_key: apiKey,
        q_organization_domains: ["example.com"],
        page: 1,
        per_page: 1,
      }),
    });
    if (res2.ok || res2.status === 200) {
      return { valid: true, details: { provider: "apollo" } };
    }
    return { valid: false, error: "Invalid Apollo API key" };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateApify(apiKey: string): Promise<ValidationResult> {
  try {
    const res = await fetch(
      `https://api.apify.com/v2/users/me?token=${encodeURIComponent(apiKey)}`
    );
    if (res.ok) {
      const data = await res.json();
      return {
        valid: true,
        details: { username: data.username, provider: "apify" },
      };
    }
    return { valid: false, error: "Invalid Apify API token" };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateZeroBounce(apiKey: string): Promise<ValidationResult> {
  try {
    const res = await fetch(
      `https://api.zerobounce.net/v2/getcredits?api_key=${encodeURIComponent(apiKey)}`
    );
    if (res.ok) {
      const data = await res.json();
      if (data.Credits !== undefined) {
        return {
          valid: true,
          details: { credits: data.Credits, provider: "zerobounce" },
        };
      }
    }
    return { valid: false, error: "Invalid ZeroBounce API key" };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateHubspot(apiKey: string): Promise<ValidationResult> {
  try {
    const res = await fetch(
      "https://api.hubapi.com/account-info/v3/details",
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      }
    );
    if (res.ok) {
      const data = await res.json();
      return {
        valid: true,
        details: {
          portalId: data.portalId,
          accountName: data.accountName,
          provider: "hubspot",
        },
      };
    }
    if (res.status === 401) {
      return { valid: false, error: "Invalid HubSpot access token" };
    }
    return { valid: false, error: "HubSpot validation failed" };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateMailchimp(apiKey: string): Promise<ValidationResult> {
  try {
    // Mailchimp keys have format: {key}-{dc} e.g. abc123-us21
    const parts = apiKey.split("-");
    if (parts.length < 2) {
      return {
        valid: false,
        error:
          "Invalid format. Mailchimp keys look like: abc123def-us21",
      };
    }
    const dc = parts[parts.length - 1];

    const res = await fetch(`https://${dc}.api.mailchimp.com/3.0/ping`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`anystring:${apiKey}`).toString("base64")}`,
      },
    });
    if (res.ok) {
      return { valid: true, details: { datacenter: dc, provider: "mailchimp" } };
    }
    return { valid: false, error: "Invalid Mailchimp API key" };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateN8n(webhookUrl: string): Promise<ValidationResult> {
  try {
    // Validate URL format
    const url = new URL(webhookUrl);
    if (!url.protocol.startsWith("http")) {
      return { valid: false, error: "URL must start with http:// or https://" };
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true, source: "ultron" }),
    });

    // Accept any 2xx response
    if (res.ok) {
      return { valid: true, details: { url: webhookUrl, provider: "n8n" } };
    }
    return {
      valid: false,
      error: `Webhook returned ${res.status}. Make sure the workflow is active.`,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Could not reach webhook URL",
    };
  }
}

async function validateGoogleStitch(apiKey: string): Promise<ValidationResult> {
  try {
    // Validate by calling the Stitch MCP server with a list tools request
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
    };

    // Support both API key and OAuth token
    if (apiKey.startsWith("ya29.") || apiKey.length > 100) {
      headers["Authorization"] = `Bearer ${apiKey}`;
    } else {
      headers["X-Goog-Api-Key"] = apiKey;
    }

    const res = await fetch("https://stitch.googleapis.com/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: {},
      }),
    });

    if (res.ok) {
      return { valid: true, details: { provider: "google_stitch" } };
    }
    if (res.status === 401 || res.status === 403) {
      return { valid: false, error: "Invalid API key or insufficient permissions" };
    }
    return { valid: false, error: `Stitch returned ${res.status}` };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

const validators: Record<
  string,
  (key: string) => Promise<ValidationResult>
> = {
  apollo: validateApollo,
  apify: validateApify,
  zerobounce: validateZeroBounce,
  hubspot: validateHubspot,
  mailchimp: validateMailchimp,
  n8n: validateN8n,
  google_stitch: validateGoogleStitch,
};

export async function POST(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth)
      return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { provider, api_key } = await req.json();

    if (!provider || !api_key) {
      return Response.json(
        { error: "provider and api_key are required" },
        { status: 400 }
      );
    }

    const validator = validators[provider];
    if (!validator) {
      return Response.json(
        { error: `No validator for provider: ${provider}` },
        { status: 400 }
      );
    }

    const result = await validator(api_key);
    return Response.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Validate Integration]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
