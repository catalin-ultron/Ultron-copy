import OpenAI from "openai";

export function getOpenClawClient() {
  return new OpenAI({
    baseURL: process.env.OPENCLAW_API_URL,
    apiKey: process.env.OPENCLAW_AUTH_TOKEN,
    timeout: 30_000, // 30s connection timeout
  });
}

export async function streamChat(
  systemPrompt: string,
  messages: Array<{ role: string; content: string }>
) {
  const client = getOpenClawClient();

  const stream = await client.chat.completions.create({
    model: process.env.OPENCLAW_MODEL || "openrouter/anthropic/claude-sonnet-4",
    messages: [
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    ],
    stream: true,
  });

  return stream;
}

// ---------------------------------------------------------------------------
// OpenClaw Gateway /tools/invoke helpers for cron management
// ---------------------------------------------------------------------------

/**
 * Gateway base URL — strip the /v1 suffix from OPENCLAW_API_URL.
 * OPENCLAW_API_URL is the OpenAI-compat endpoint (e.g. http://host:18789/v1)
 * but /tools/invoke lives at the root (e.g. http://host:18789/tools/invoke).
 */
function gatewayBaseUrl(): string {
  const raw = process.env.OPENCLAW_API_URL || "";
  return raw.replace(/\/v1\/?$/, "").replace(/\/+$/, "");
}

function gatewayHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.OPENCLAW_AUTH_TOKEN}`,
  };
}

/**
 * Invoke a gateway tool via the HTTP bridge.
 * See: https://docs.openclaw.ai/gateway/tools-invoke-http-api.md
 *
 * The payload uses:
 *   tool   — the tool identifier (e.g. "cron", "sessions_list")
 *   action — sub-operation mapped into args by the tool schema
 *            (e.g. "add", "remove" for cron; "json" for sessions_list)
 *   args   — tool-specific parameters
 */
async function invokeGatewayTool(
  tool: string,
  action: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const url = `${gatewayBaseUrl()}/tools/invoke`;
  const payload = { tool, action, args };

  console.log(`[OpenClaw] Invoking ${tool}/${action} at ${url}`);
  console.log(`[OpenClaw] Payload:`, JSON.stringify(payload, null, 2).slice(0, 500));

  const res = await fetch(url, {
    method: "POST",
    headers: gatewayHeaders(),
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  console.log(`[OpenClaw] ${tool}/${action} response: ${res.status} ${text.slice(0, 500)}`);

  if (!res.ok) {
    throw new Error(`OpenClaw ${tool}/${action} failed (${res.status}): ${text}`);
  }

  try {
    return JSON.parse(text);
  } catch {
    // Some tools return non-JSON on success
    return { raw: text };
  }
}

export type CronAddParams = {
  name: string;
  schedule: string; // 5-field cron expression
  model: string;
  message: string;
};

export type CronAddResult = { jobId: string; [key: string]: unknown };

/**
 * Create a cron job on the OpenClaw gateway.
 * Uses delivery.mode "none" to suppress the announce step that causes
 * "pairing required" errors when no channel is configured.
 */
export async function createCronJob(params: CronAddParams): Promise<CronAddResult> {
  const result = await invokeGatewayTool("cron", "add", {
    name: params.name,
    schedule: { kind: "cron", expr: params.schedule },
    sessionTarget: "isolated",
    payload: {
      kind: "agentTurn",
      message: params.message,
      model: params.model,
    },
    delivery: { mode: "none" },
  });
  return result as CronAddResult;
}

/**
 * Delete a cron job from the OpenClaw gateway.
 */
export async function deleteCronJob(jobId: string): Promise<void> {
  await invokeGatewayTool("cron", "remove", { jobId });
}
