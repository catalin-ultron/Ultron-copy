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
    model: process.env.OPENCLAW_MODEL || "openrouter/anthropic/claude-3.5-sonnet",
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
 * Retries up to 3 times with exponential backoff on gateway/network failures.
 */
export async function createCronJob(params: CronAddParams): Promise<CronAddResult> {
  const url = `${cronBridgeUrl()}/cron/create`;
  const body = JSON.stringify({
    name: params.name,
    schedule: params.schedule,
    model: params.model,
    message: params.message,
    sessionTarget: "isolated",
  });

  const MAX_RETRIES = 3;
  const BACKOFF_BASE_MS = 3000;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    console.log(`[cron-bridge] Creating job: ${params.name} (attempt ${attempt}/${MAX_RETRIES})`);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: cronBridgeHeaders(),
        body,
      });

      const text = await res.text();
      console.log(`[cron-bridge] Response: ${res.status} ${text.slice(0, 500)}`);

      if (!res.ok) {
        const isRetryable = res.status >= 500 || res.status === 0;
        if (isRetryable && attempt < MAX_RETRIES) {
          const delay = BACKOFF_BASE_MS * Math.pow(2, attempt - 1);
          console.warn(`[cron-bridge] Retryable error (${res.status}), waiting ${delay}ms...`);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw new Error(`Cron bridge create failed (${res.status}): ${text}`);
      }

      const json = JSON.parse(text);
      return {
        jobId: json.jobId || json.id || "",
        stdout: json.stdout,
      } as CronAddResult;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isGateway = msg.includes("1006") || msg.includes("abnormal") || msg.includes("ECONNRESET") || msg.includes("fetch failed");

      if (isGateway && attempt < MAX_RETRIES) {
        const delay = BACKOFF_BASE_MS * Math.pow(2, attempt - 1);
        console.warn(`[cron-bridge] Gateway error: ${msg}, retrying in ${delay}ms...`);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      throw err;
    }
  }

  throw new Error(`createCronJob exhausted ${MAX_RETRIES} retries for ${params.name}`);
}

/**
 * Set timeout on an existing cron job via the bridge's /cron/timeout endpoint.
 * Non-fatal — logs a warning if the endpoint doesn't exist on the bridge yet.
 */
export async function setCronJobTimeout(jobId: string, timeoutMs = 1800000): Promise<void> {
  const url = `${cronBridgeUrl()}/cron/timeout`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: cronBridgeHeaders(),
      body: JSON.stringify({ jobId, timeout: timeoutMs }),
    });
    const text = await res.text();
    console.log(`[cron-bridge] setCronJobTimeout ${jobId}: ${res.status} ${text.slice(0, 200)}`);
  } catch (err) {
    console.warn(`[cron-bridge] setCronJobTimeout failed for ${jobId}:`, err instanceof Error ? err.message : String(err));
  }
}

/**
 * Update the message (and optionally model) on an existing cron job via the bridge.
 * Calls `openclaw cron edit <jobId> --message <message>` on Hetzner.
 */
export async function updateCronJob(jobId: string, message: string, model?: string): Promise<void> {
  const url = `${cronBridgeUrl()}/cron/update`;
  const res = await fetch(url, {
    method: "POST",
    headers: cronBridgeHeaders(),
    body: JSON.stringify({ jobId, message, model }),
  });
  const text = await res.text();
  console.log(`[cron-bridge] updateCronJob ${jobId}: ${res.status} ${text.slice(0, 200)}`);
  if (!res.ok) {
    throw new Error(`Cron bridge update failed (${res.status}): ${text}`);
  }
}

// ---------------------------------------------------------------------------
// List cron jobs
// ---------------------------------------------------------------------------

export type CronJob = { id: string; name: string; [key: string]: unknown };
export type CronListResult = { jobs: CronJob[]; [key: string]: unknown };

/**
 * Extract a usable ID from a job object that may have varying key names.
 */
function extractJobId(job: Record<string, unknown>): string {
  return String(job.id || job.jobId || job.job_id || job._id || "");
}

/**
 * Extract a usable name from a job object.
 */
function extractJobName(job: Record<string, unknown>): string {
  return String(job.name || job.jobName || job.job_name || "");
}

/**
 * Try to parse CLI text output into jobs.
 * Handles multiple formats: "id: X | name: Y", table output, etc.
 */
function parseCliText(text: string): CronJob[] {
  const jobs: CronJob[] = [];

  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("─") || trimmed.startsWith("=")) continue;

    // Pattern 1: "id: abc123 | name: Ultron Cron — sentinel"
    const idMatch = trimmed.match(/(?:id|ID|Id)[:\s]+([a-zA-Z0-9_-]+)/);
    const nameMatch = trimmed.match(/(?:name|Name)[:\s]+(.+?)(?:\s*\||$)/);
    if (idMatch) {
      jobs.push({
        id: idMatch[1],
        name: nameMatch?.[1]?.trim() || idMatch[1],
      });
      continue;
    }

    // Pattern 2: Table row with columns separated by | or whitespace
    // e.g. "| abc123 | Ultron Cron — sentinel | 0 */2 * * * |"
    const cols = trimmed.split(/\s*\|\s*/).filter(Boolean);
    if (cols.length >= 2) {
      const maybeId = cols[0].trim();
      const maybeName = cols[1].trim();
      // An ID is alphanumeric with hyphens/underscores, 5+ chars
      if (/^[a-zA-Z0-9_-]{5,}$/.test(maybeId) && maybeName.length > 0) {
        jobs.push({ id: maybeId, name: maybeName });
        continue;
      }
    }

    // Pattern 3: Just a job name on its own line (like "Ultron Cron — sentinel")
    if (trimmed.includes("Ultron Cron")) {
      jobs.push({ id: "", name: trimmed });
    }
  }

  return jobs;
}

/**
 * Normalize whatever the bridge returns into a flat CronJob[].
 *
 * The bridge may return:
 *   { ok, jobs: CronJob[] }           — happy path
 *   { ok, jobs: { items: [...] } }    — wrapped object
 *   { ok, raw: "CLI text output" }    — raw field
 *   { ok, stdout: "CLI text output" } — stdout field
 *   { ok, output: "CLI text output" } — output field
 */
function normalizeJobList(parsed: Record<string, unknown>): CronJob[] {
  // Case 1: jobs is already an array
  if (Array.isArray(parsed.jobs) && parsed.jobs.length > 0) {
    return (parsed.jobs as Record<string, unknown>[]).map((j) => ({
      id: extractJobId(j),
      name: extractJobName(j),
      ...j,
    }));
  }

  // Case 2: jobs is an object with a nested array (e.g. { jobs: { jobs: [...] } } old format)
  if (parsed.jobs && typeof parsed.jobs === "object" && !Array.isArray(parsed.jobs)) {
    const obj = parsed.jobs as Record<string, unknown>;
    const nested = obj.items || obj.data || obj.cronJobs || obj.results || obj.jobs;
    if (Array.isArray(nested) && nested.length > 0) {
      return (nested as Record<string, unknown>[]).map((j) => ({
        id: extractJobId(j),
        name: extractJobName(j),
        ...j,
      }));
    }
  }

  // Case 3: Look for ANY array in top-level keys (excluding "jobs" already checked)
  for (const [key, val] of Object.entries(parsed)) {
    if (key === "jobs" || key === "ok") continue;
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === "object") {
      console.log(`[cron-bridge] normalizeJobList: found array in key "${key}" with ${val.length} items`);
      return (val as Record<string, unknown>[]).map((j) => ({
        id: extractJobId(j),
        name: extractJobName(j),
        ...j,
      }));
    }
  }

  // Case 4: CLI text output — check raw, stdout, output fields
  const textSource = (parsed.raw || parsed.stdout || parsed.output || "") as string;
  if (typeof textSource === "string" && textSource.length > 0) {
    console.log(`[cron-bridge] normalizeJobList: parsing CLI text (${textSource.length} chars)`);
    const fromText = parseCliText(textSource);
    if (fromText.length > 0) return fromText;
  }

  // Case 5: jobs is an empty array — bridge returned [] explicitly
  if (Array.isArray(parsed.jobs) && parsed.jobs.length === 0) {
    // Check if there's also a stdout/raw that has the real data
    const fallback = (parsed.stdout || parsed.raw || parsed.output || "") as string;
    if (typeof fallback === "string" && fallback.length > 0) {
      console.log(`[cron-bridge] normalizeJobList: jobs=[] but found text in stdout, parsing...`);
      return parseCliText(fallback);
    }
  }

  console.warn("[cron-bridge] normalizeJobList: could not find jobs. Keys:", Object.keys(parsed).join(", "));
  return [];
}

/**
 * List all cron jobs via the cron-bridge server.
 * The bridge runs `openclaw cron list` on Hetzner and returns parsed jobs.
 * Normalizes all possible response formats into a consistent CronJob[].
 */
export async function listCronJobs(): Promise<CronListResult> {
  const url = `${cronBridgeUrl()}/cron/list`;

  console.log("[cron-bridge] Listing jobs");

  const res = await fetch(url, {
    method: "GET",
    headers: cronBridgeHeaders(),
  });

  const text = await res.text();
  console.log(`[cron-bridge] List raw response (${res.status}): ${text.slice(0, 1000)}`);

  if (!res.ok) {
    throw new Error(`Cron bridge list failed (${res.status}): ${text}`);
  }

  const parsed = JSON.parse(text) as Record<string, unknown>;
  console.log(`[cron-bridge] List parsed keys: ${Object.keys(parsed).join(", ")}`);

  const jobs = normalizeJobList(parsed);

  console.log(`[cron-bridge] Normalized ${jobs.length} jobs: ${jobs.map(j => `${j.name || j.id}`).join(", ")}`);
  return { ...parsed, jobs, _rawResponseText: text };
}

/**
 * Delete a cron job via the cron-bridge server.
 * The bridge runs `openclaw cron rm <jobId>` on Hetzner.
 */
export async function deleteCronJob(jobId: string): Promise<void> {
  const url = `${cronBridgeUrl()}/cron/remove`;

  console.log(`[cron-bridge] Removing job: ${jobId}`);

  // Send both jobId and name — the bridge may accept either field
  const res = await fetch(url, {
    method: "DELETE",
    headers: cronBridgeHeaders(),
    body: JSON.stringify({ jobId, name: jobId }),
  });

  const text = await res.text();
  console.log(`[cron-bridge] Remove response: ${res.status} ${text.slice(0, 500)}`);

  if (!res.ok) {
    throw new Error(`Cron bridge remove failed (${res.status}): ${text}`);
  }
}

// ---------------------------------------------------------------------------
// Run cron jobs on demand
// ---------------------------------------------------------------------------

export type CronRunResult = {
  ok: boolean;
  batchId?: string;
  queued?: number;
  results?: Array<{ name: string; ok: boolean; error?: string }>;
  [key: string]: unknown;
};

/**
 * Trigger cron jobs to run immediately via the bridge's /cron/run endpoint.
 * Accepts an array of job names. The bridge queues them serially.
 */
export async function runCronJobs(jobNames: string[]): Promise<CronRunResult> {
  const url = `${cronBridgeUrl()}/cron/run`;

  console.log(`[cron-bridge] Triggering ${jobNames.length} jobs: ${jobNames.join(", ")}`);

  const res = await fetch(url, {
    method: "POST",
    headers: cronBridgeHeaders(),
    body: JSON.stringify({ jobs: jobNames }),
  });

  const text = await res.text();
  console.log(`[cron-bridge] Run response: ${res.status} ${text.slice(0, 500)}`);

  if (!res.ok) {
    throw new Error(`Cron bridge run failed (${res.status}): ${text}`);
  }

  return JSON.parse(text) as CronRunResult;
}
