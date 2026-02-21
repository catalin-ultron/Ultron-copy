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
// OpenClaw Cron REST API helpers
// ---------------------------------------------------------------------------

/** Base URL for the OpenClaw instance (strips /v1 suffix for cron endpoints) */
function cronBaseUrl(): string {
  const raw = process.env.OPENCLAW_API_URL || "";
  // /v1/cron/jobs lives under the same /v1 prefix
  return raw.replace(/\/+$/, "");
}

function cronHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.OPENCLAW_AUTH_TOKEN}`,
  };
}

export type CronJobPayload = {
  schedule: string;
  model: string;
  message: string;
  metadata?: Record<string, string>;
  enabled?: boolean;
};

export type CronJob = CronJobPayload & { id: string };

export async function createCronJob(payload: CronJobPayload): Promise<CronJob> {
  const res = await fetch(`${cronBaseUrl()}/cron/jobs`, {
    method: "POST",
    headers: cronHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenClaw create cron failed (${res.status}): ${text}`);
  }
  return res.json();
}

export async function deleteCronJob(jobId: string): Promise<void> {
  const res = await fetch(`${cronBaseUrl()}/cron/jobs/${jobId}`, {
    method: "DELETE",
    headers: cronHeaders(),
  });
  if (!res.ok && res.status !== 404) {
    const text = await res.text();
    throw new Error(`OpenClaw delete cron failed (${res.status}): ${text}`);
  }
}
