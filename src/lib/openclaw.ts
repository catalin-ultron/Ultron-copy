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
// Cron Bridge — calls the cron-bridge HTTP server on Hetzner
// ---------------------------------------------------------------------------
//
// The OpenClaw /tools/invoke endpoint does NOT support cron management.
// The only way to create cron jobs is via the `openclaw cron add` CLI.
// A small Express server (cron-bridge/) runs on Hetzner alongside OpenClaw
// and wraps the CLI commands as HTTP endpoints.
//
// Env: CRON_BRIDGE_URL — e.g. http://localhost:3033 or Cloudflare tunnel URL
// ---------------------------------------------------------------------------

function cronBridgeUrl(): string {
  const url = process.env.CRON_BRIDGE_URL;
  if (!url) throw new Error("CRON_BRIDGE_URL is not set");
  return url.replace(/\/+$/, "");
}

function cronBridgeHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-webhook-secret": process.env.WEBHOOK_SECRET || "",
  };
}

export type CronAddParams = {
  name: string;
  schedule: string; // 5-field cron expression
  model: string;
  message: string;
};

export type CronAddResult = { jobId: string; [key: string]: unknown };

/**
 * Create a cron job via the cron-bridge server.
 * The bridge runs `openclaw cron add` on Hetzner and returns the job ID.
 */
export async function createCronJob(params: CronAddParams): Promise<CronAddResult> {
  const url = `${cronBridgeUrl()}/cron/create`;

  console.log(`[cron-bridge] Creating job: ${params.name}`);

  const res = await fetch(url, {
    method: "POST",
    headers: cronBridgeHeaders(),
    body: JSON.stringify({
      name: params.name,
      schedule: params.schedule,
      model: params.model,
      message: params.message,
      sessionTarget: "isolated",
    }),
  });

  const text = await res.text();
  console.log(`[cron-bridge] Response: ${res.status} ${text.slice(0, 500)}`);

  if (!res.ok) {
    throw new Error(`Cron bridge create failed (${res.status}): ${text}`);
  }

  const json = JSON.parse(text);
  return {
    jobId: json.jobId || json.id || "",
    stdout: json.stdout,
  } as CronAddResult;
}

// ---------------------------------------------------------------------------
// List cron jobs
// ---------------------------------------------------------------------------

export type CronJob = { id: string; name: string; [key: string]: unknown };
export type CronListResult = { jobs: CronJob[]; [key: string]: unknown };

/**
 * List all cron jobs via the cron-bridge server.
 * The bridge runs `openclaw cron list` on Hetzner and returns parsed jobs.
 */
export async function listCronJobs(): Promise<CronListResult> {
  const url = `${cronBridgeUrl()}/cron/list`;

  console.log("[cron-bridge] Listing jobs");

  const res = await fetch(url, {
    method: "GET",
    headers: cronBridgeHeaders(),
  });

  const text = await res.text();
  console.log(`[cron-bridge] List response: ${res.status} ${text.slice(0, 500)}`);

  if (!res.ok) {
    throw new Error(`Cron bridge list failed (${res.status}): ${text}`);
  }

  return JSON.parse(text) as CronListResult;
}

/**
 * Delete a cron job via the cron-bridge server.
 * The bridge runs `openclaw cron rm <jobId>` on Hetzner.
 */
export async function deleteCronJob(jobId: string): Promise<void> {
  const url = `${cronBridgeUrl()}/cron/remove`;

  console.log(`[cron-bridge] Removing job: ${jobId}`);

  const res = await fetch(url, {
    method: "DELETE",
    headers: cronBridgeHeaders(),
    body: JSON.stringify({ jobId }),
  });

  const text = await res.text();
  console.log(`[cron-bridge] Remove response: ${res.status} ${text.slice(0, 500)}`);

  if (!res.ok) {
    throw new Error(`Cron bridge remove failed (${res.status}): ${text}`);
  }
}
