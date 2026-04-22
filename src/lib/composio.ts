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

export type ComposioToolkit = "gmail" | "googlecalendar";

export function authConfigIdFor(toolkit: ComposioToolkit): string {
  if (toolkit === "gmail") {
    const v = process.env.COMPOSIO_AUTH_CONFIG_GMAIL;
    if (!v) throw new Error("COMPOSIO_AUTH_CONFIG_GMAIL is not set");
    return v;
  }
  const v = process.env.COMPOSIO_AUTH_CONFIG_CALENDAR;
  if (!v) throw new Error("COMPOSIO_AUTH_CONFIG_CALENDAR is not set");
  return v;
}

export function providerToToolkit(provider: string): ComposioToolkit | null {
  if (provider === "gmail") return "gmail";
  if (provider === "google_calendar") return "googlecalendar";
  return null;
}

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
