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

  console.log("[Integration Validate] Auth check — header present:", !!authHeader, "token length:", accessToken?.length ?? 0);

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const {
      data: { user },
      error,
    } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
    if (error) {
      console.error("[Integration Validate] Bearer token auth failed:", error.message);
    }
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
  if (error) {
    console.error("[Integration Validate] Cookie auth failed:", error.message);
  }
  return null;
}

type ValidationResult = {
  valid: boolean;
  details?: Record<string, unknown>;
  error?: string;
};

async function validateApollo(apiKey: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] Apollo — calling health endpoint, key length:", apiKey.length, "key prefix:", apiKey.substring(0, 8));
    const res = await fetch(
      `https://api.apollo.io/api/v1/auth/health?api_key=${encodeURIComponent(apiKey)}`,
      { method: "GET" }
    );
    console.log("[Integration Validate] Apollo health response — status:", res.status, "duration:", Date.now() - startTime, "ms");
    if (res.ok) {
      return { valid: true, details: { provider: "apollo" } };
    }
    // Apollo returns 401 for invalid keys
    if (res.status === 401) {
      return { valid: false, error: "Invalid API key" };
    }
    // Try alternative endpoint
    console.log("[Integration Validate] Apollo — trying fallback search endpoint");
    const fallbackStart = Date.now();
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
    console.log("[Integration Validate] Apollo fallback response — status:", res2.status, "duration:", Date.now() - fallbackStart, "ms");
    if (res2.ok || res2.status === 200) {
      return { valid: true, details: { provider: "apollo" } };
    }
    return { valid: false, error: "Invalid Apollo API key" };
  } catch (err) {
    console.error("[Integration Validate] Apollo validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateApify(apiKey: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] Apify — calling users/me, key length:", apiKey.length, "key prefix:", apiKey.substring(0, 8));
    const res = await fetch(
      `https://api.apify.com/v2/users/me?token=${encodeURIComponent(apiKey)}`
    );
    console.log("[Integration Validate] Apify response — status:", res.status, "duration:", Date.now() - startTime, "ms");
    if (res.ok) {
      const data = await res.json();
      console.log("[Integration Validate] Apify valid — username:", data.username);
      return {
        valid: true,
        details: { username: data.username, provider: "apify" },
      };
    }
    return { valid: false, error: "Invalid Apify API token" };
  } catch (err) {
    console.error("[Integration Validate] Apify validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateZeroBounce(apiKey: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] ZeroBounce — calling getcredits, key length:", apiKey.length, "key prefix:", apiKey.substring(0, 8));
    const res = await fetch(
      `https://api.zerobounce.net/v2/getcredits?api_key=${encodeURIComponent(apiKey)}`
    );
    console.log("[Integration Validate] ZeroBounce response — status:", res.status, "duration:", Date.now() - startTime, "ms");
    if (res.ok) {
      const data = await res.json();
      if (data.Credits !== undefined) {
        console.log("[Integration Validate] ZeroBounce valid — credits:", data.Credits);
        return {
          valid: true,
          details: { credits: data.Credits, provider: "zerobounce" },
        };
      }
    }
    return { valid: false, error: "Invalid ZeroBounce API key" };
  } catch (err) {
    console.error("[Integration Validate] ZeroBounce validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateHubspot(apiKey: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] HubSpot — calling account-info, key length:", apiKey.length, "key prefix:", apiKey.substring(0, 8));
    const res = await fetch(
      "https://api.hubapi.com/account-info/v3/details",
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      }
    );
    console.log("[Integration Validate] HubSpot response — status:", res.status, "duration:", Date.now() - startTime, "ms");
    if (res.ok) {
      const data = await res.json();
      console.log("[Integration Validate] HubSpot valid — portalId:", data.portalId, "accountName:", data.accountName);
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
    console.error("[Integration Validate] HubSpot validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateMailchimp(apiKey: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] Mailchimp — key length:", apiKey.length, "key prefix:", apiKey.substring(0, 8));
    // Mailchimp keys have format: {key}-{dc} e.g. abc123-us21
    const parts = apiKey.split("-");
    if (parts.length < 2) {
      console.warn("[Integration Validate] Mailchimp — invalid key format, no datacenter suffix");
      return {
        valid: false,
        error:
          "Invalid format. Mailchimp keys look like: abc123def-us21",
      };
    }
    const dc = parts[parts.length - 1];
    console.log("[Integration Validate] Mailchimp — datacenter:", dc, "calling ping endpoint");

    const res = await fetch(`https://${dc}.api.mailchimp.com/3.0/ping`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`anystring:${apiKey}`).toString("base64")}`,
      },
    });
    console.log("[Integration Validate] Mailchimp response — status:", res.status, "duration:", Date.now() - startTime, "ms");
    if (res.ok) {
      return { valid: true, details: { datacenter: dc, provider: "mailchimp" } };
    }
    return { valid: false, error: "Invalid Mailchimp API key" };
  } catch (err) {
    console.error("[Integration Validate] Mailchimp validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function validateN8n(input: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] n8n — input length:", input.length, "input prefix:", input.substring(0, 20));
    // Support JSON config (base_url + api_key) or legacy webhook URL
    let baseUrl: string;
    let apiKey: string;

    try {
      const parsed = JSON.parse(input);
      baseUrl = parsed.base_url;
      apiKey = parsed.api_key;
      console.log("[Integration Validate] n8n — parsed JSON config, base_url present:", !!baseUrl, "api_key present:", !!apiKey);
    } catch {
      // Legacy: plain webhook URL
      console.log("[Integration Validate] n8n — legacy webhook URL mode");
      const url = new URL(input);
      if (!url.protocol.startsWith("http")) {
        return { valid: false, error: "URL must start with http:// or https://" };
      }
      const webhookStart = Date.now();
      const res = await fetch(input, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: true, source: "ultron" }),
      });
      console.log("[Integration Validate] n8n webhook response — status:", res.status, "duration:", Date.now() - webhookStart, "ms");
      if (res.ok) {
        return { valid: true, details: { url: input, provider: "n8n", mode: "webhook" } };
      }
      return { valid: false, error: `Webhook returned ${res.status}. Make sure the workflow is active.` };
    }

    if (!baseUrl || !apiKey) {
      console.warn("[Integration Validate] n8n — missing base_url or api_key");
      return { valid: false, error: "Both instance URL and API key are required." };
    }

    // Validate base URL format
    const url = new URL(baseUrl);
    if (!url.protocol.startsWith("http")) {
      return { valid: false, error: "Instance URL must start with http:// or https://" };
    }

    // Test connection by listing workflows
    console.log("[Integration Validate] n8n — calling workflows endpoint at:", baseUrl.substring(0, 30));
    const apiStart = Date.now();
    const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/v1/workflows?limit=1`, {
      headers: { "X-N8N-API-KEY": apiKey, Accept: "application/json" },
    });
    console.log("[Integration Validate] n8n API response — status:", res.status, "duration:", Date.now() - apiStart, "ms");

    if (res.status === 401 || res.status === 403) {
      return { valid: false, error: "Invalid API key. Check Settings > API in your n8n instance." };
    }
    if (!res.ok) {
      return { valid: false, error: `n8n returned ${res.status}. Check your instance URL.` };
    }

    const data = await res.json();
    const workflowCount = data.data?.length ?? data.totalResults ?? 0;
    console.log("[Integration Validate] n8n valid — workflows found:", workflowCount, "total duration:", Date.now() - startTime, "ms");
    return {
      valid: true,
      details: { provider: "n8n", mode: "api", workflows: workflowCount },
    };
  } catch (err) {
    console.error("[Integration Validate] n8n validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Could not reach n8n instance",
    };
  }
}

async function validateStripe(key: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] Stripe — calling balance endpoint, key length:", key.length, "key prefix:", key.substring(0, 8));
    const res = await fetch("https://api.stripe.com/v1/balance", {
      headers: { Authorization: `Bearer ${key}` },
    });
    console.log("[Integration Validate] Stripe response — status:", res.status, "duration:", Date.now() - startTime, "ms");
    if (res.ok) {
      return { valid: true, details: { provider: "stripe" } };
    }
    const data = await res.json().catch(() => ({}));
    return { valid: false, error: (data as { error?: { message?: string } }).error?.message || `HTTP ${res.status}` };
  } catch (err) {
    console.error("[Integration Validate] Stripe validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return { valid: false, error: err instanceof Error ? err.message : "Cannot reach Stripe" };
  }
}

async function validateSlack(token: string): Promise<ValidationResult> {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] Slack — calling auth.test, token length:", token.length, "token prefix:", token.substring(0, 8));
    const res = await fetch("https://slack.com/api/auth.test", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    console.log("[Integration Validate] Slack response — status:", res.status, "ok:", data.ok, "error:", data.error || "(none)", "duration:", Date.now() - startTime, "ms");
    if (data.ok) {
      console.log("[Integration Validate] Slack valid — team:", data.team, "user:", data.user);
      return { valid: true, details: { team: data.team, user: data.user } };
    }
    return { valid: false, error: data.error || "Invalid token" };
  } catch (err) {
    console.error("[Integration Validate] Slack validation EXCEPTION:", err instanceof Error ? err.message : String(err), "duration:", Date.now() - startTime, "ms");
    return { valid: false, error: err instanceof Error ? err.message : "Cannot reach Slack" };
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
  stripe: validateStripe,
  slack: validateSlack,
};

export async function POST(req: Request) {
  const startTime = Date.now();
  try {
    console.log("[Integration Validate] POST request received");
    console.log("[Integration Validate] Env check — SUPABASE_URL present:", !!supabaseUrl, "ANON_KEY present:", !!supabaseAnonKey);

    const auth = await getAuth(req);
    if (!auth) {
      console.warn("[Integration Validate] Authentication failed — no valid session");
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = auth.user.id;
    console.log("[Integration Validate] Authenticated user:", userId.substring(0, 8));

    const { provider, api_key } = await req.json();

    console.log("[Integration Validate] Request — provider:", provider, "api_key present:", !!api_key, "api_key length:", api_key?.length ?? 0);

    if (!provider || !api_key) {
      console.warn("[Integration Validate] Missing required fields — provider:", !!provider, "api_key:", !!api_key);
      return Response.json(
        { error: "provider and api_key are required" },
        { status: 400 }
      );
    }

    const validator = validators[provider];
    if (!validator) {
      console.warn("[Integration Validate] No validator for provider:", provider);
      return Response.json(
        { error: `No validator for provider: ${provider}` },
        { status: 400 }
      );
    }

    console.log("[Integration Validate] Starting validation for provider:", provider, "user:", userId.substring(0, 8));
    const result = await validator(api_key);
    console.log("[Integration Validate] Result — provider:", provider, "valid:", result.valid, "error:", result.error || "(none)", "duration:", Date.now() - startTime, "ms");
    return Response.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Integration Validate] EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ error: msg }, { status: 500 });
  }
}
