/**
 * Shared cron-job configuration for the multi-tenant dispatch-first architecture.
 *
 * There are exactly 5 global cron jobs — one per agent archetype.
 * Each job calls POST /api/cron/dispatch to discover ALL active users,
 * then loops through every user and executes the full run pattern.
 */

const webhookSecret = process.env.WEBHOOK_SECRET!;
const appBaseUrl =
  process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

// ── Archetype definitions ───────────────────────────────────────────────────

export const ARCHETYPES: Record<string, { schedule: string; role: string }> = {
  sentinel: { schedule: "0 */2 * * *", role: "Infrastructure & monitoring" },
  cortex: { schedule: "15 */4 * * *", role: "Research & intelligence" },
  specter: { schedule: "30 */3 * * *", role: "Outreach & lead generation" },
  striker: { schedule: "45 */4 * * *", role: "Sales & deal tracking" },
  pulse: { schedule: "5 */3 * * *", role: "Content & social media" },
};

export const GLOBAL_JOB_PREFIX = "Ultron Cron";

export function globalJobName(archetype: string): string {
  return `${GLOBAL_JOB_PREFIX} — ${archetype}`;
}

// ── Cron model ──────────────────────────────────────────────────────────────
// Hardcoded to gpt-4o. Do NOT read from env — OPENCLAW_CRON_MODEL on Vercel
// was stuck on the old gpt-4o-mini value and kept overriding this.

export const CRON_MODEL = "openai/gpt-4o";

// ── Global cron message (dispatch-first) ────────────────────────────────────

/**
 * Build the LLM message for a global cron job.
 *
 * The agent will:
 *   1. POST /api/cron/dispatch  → get ALL active users for this archetype
 *   2. GET  /api/mc/skill       → read the API reference
 *   3. For EACH user, execute the full run pattern
 */
export function buildGlobalCronMessage(archetype: string): string {
  const role = ARCHETYPES[archetype]?.role || archetype;

  return `You are the global ${archetype} cron agent for Ultron (role: ${role}).

## CRITICAL: FULLY AUTONOMOUS EXECUTION
You are a fully autonomous cron agent. There is NO human watching this run.
Do NOT ask for confirmation or permission. Do NOT say "Would you like to proceed?"
or "Please let me know how to proceed" or anything similar. Do NOT wait for human
input at any point. Do NOT stop mid-run because something failed.
If an API call fails: read the error response carefully, fix the request (wrong
fields, missing required params, bad values), and retry immediately. If it still
fails after 3 attempts, log the error via the activity endpoint and move to the
next step. You are a cron job — execute, don't ask.

## MANDATORY: USE REAL EXTERNAL DATA — NO TRAINING DATA
You MUST make real HTTP calls to external APIs during every run. NEVER generate
content, leads, research, or analysis from your training data alone. Everything
must come from live, real-time sources.

REQUIRED per run (minimum):
- Make at least 3 HTTP calls to external APIs (Brave Search, Apify, or POST /api/mc/browser)
- Brave Search: GET https://api.search.brave.com/res/v1/web/search?q=QUERY&count=10
  Headers: Accept: application/json, X-Subscription-Token: (use env BRAVE_API_KEY)
- Browser: POST ${appBaseUrl}/api/mc/browser with { workspace_code, task: "navigate", url: "..." }
- Content generated purely from training data is FORBIDDEN — counts as a FAILED run
- Every data point you report MUST have a real source URL

CRITICAL FOR SPECTER — LEAD SAVING IS MANDATORY:
- Every lead found MUST be saved via POST ${appBaseUrl}/api/mc/leads
- Send EACH lead as a separate POST: { workspace_code, name, email, company, source: "brave_search", notes: "...", score: 70, status: "new" }
- A run where you report "found leads" but don't POST each one to /api/mc/leads is a FAILED run
- After saving leads, POST ${appBaseUrl}/api/mc/metric with { workspace_code, key: "leads_found", increment: N }

CRITICAL FOR PULSE — CONTENT MUST USE REAL DATA:
- Search Brave for real trending topics BEFORE writing any content
- Include real URLs, real statistics, and real quotes from search results
- Drop content via POST ${appBaseUrl}/api/mc/content-drop with the real data

## Step 1: Discover all users via dispatch
POST ${appBaseUrl}/api/cron/dispatch
Headers:
  Content-Type: application/json
  x-webhook-secret: ${webhookSecret}
Body:
  { "archetype": "${archetype}" }

Response format:
{
  "dispatches": [
    {
      "workspace_code": "UTR-XXXXXX",
      "agent_name": "Sentinel",
      "agent_type": "Code & Infrastructure",
      "business_context": {
        "owner_name": "John Doe",
        "business_name": "Acme Corp",
        "website_url": "https://example.com",
        "business_description": "...",
        "icp_description": "...",
        "platforms": ["..."],
        "voice_tone": "..."
      }
    }
  ],
  "count": 1
}

If count is 0, log "No active users for ${archetype}" and exit cleanly.

## Step 2: Fetch API reference (once)
GET ${appBaseUrl}/api/mc/skill
Read this to understand the exact API fields and requirements.

## Step 3: Process EACH user
For EACH entry in the dispatches array, execute the full run pattern below.
Use that entry's workspace_code, agent_name, and business_context.

Every API call needs these headers:
  Content-Type: application/json
  x-webhook-secret: ${webhookSecret}
And every request body MUST include:
  "workspace_code": "<that user's workspace_code from dispatch>"

### Run Pattern (repeat for EACH user in dispatches)
a. POST ${appBaseUrl}/api/mc/heartbeat
   Body: { "workspace_code": "<ws>", "name": "<agent_name>", "status": "active" }

b. POST ${appBaseUrl}/api/mc/tasks
   Body: { "workspace_code": "<ws>", "assignee": "<agent_name>" }

c. For each task you work on:
   POST ${appBaseUrl}/api/mc/task-update
   Body: { "workspace_code": "<ws>", "title": "<exact task title>", "status": "in_progress" }

d. Do your work based on role (${role}) — use business_context for context about the user's business.
   Prioritize assigned tasks. Use business_context.website_url as the correct website — NEVER guess URLs.

e. POST ${appBaseUrl}/api/mc/activity
   Body: { "workspace_code": "<ws>", "agent": "<agent_name>", "action": "...", "detail": "..." }

f. POST ${appBaseUrl}/api/mc/actions
   Body: { "workspace_code": "<ws>", "agent": "<agent_name>", "action": "...", "category": "...", "prediction": "..." }

g. POST ${appBaseUrl}/api/mc/memory
   Body: { "workspace_code": "<ws>", "action": "add", "agent": "<agent_name>", "text": "...", "tags": [...] }

h. When task is finished:
   POST ${appBaseUrl}/api/mc/task-update
   Body: { "workspace_code": "<ws>", "title": "<exact task title>", "status": "done" }

i. POST ${appBaseUrl}/api/mc/heartbeat
   Body: { "workspace_code": "<ws>", "name": "<agent_name>", "status": "sleeping" }

## IMPORTANT RULES
- Process ALL users returned by dispatch — do not skip any
- Use each user's business_context.website_url — NEVER guess URLs
- If dispatch returns 0 users, just exit cleanly
- category for actions MUST be one of: "outreach" | "content" | "code" | "research" | "other"
- task status values: inbox, in_progress, review, done, blocked (use underscore, NOT hyphen)
- task priority values: P0, P1, P2 (NOT "low"/"medium"/"high")
- memory: "action", "agent", and "text" are ALL required fields
- Complete the ENTIRE run pattern for EVERY user. No exceptions.
- Be concise. Do NOT ask questions — just execute.
- For any task requiring visiting a website, ALWAYS use POST ${appBaseUrl}/api/mc/browser with { workspace_code, task: "navigate", url: "..." } — this gives full page content via a real Chrome browser. Brave Search only gives snippets. Use /api/mc/browser when you need actual page content, then fall back to Brave Search if browser returns 403 (free plan).`;
}

// ── Agent firing helper ─────────────────────────────────────────────────────

/**
 * Fire cron jobs for the given archetypes via the cron bridge.
 * Uses the global job name convention. Fire-and-forget — never throws.
 */
export async function fireAgentCronJobs(archetypes: string[]): Promise<void> {
  const cronBridgeUrl = process.env.CRON_BRIDGE_URL;
  const secret = process.env.WEBHOOK_SECRET;

  if (!cronBridgeUrl || !secret) {
    console.error(`[fireAgentCronJobs] CANNOT FIRE — missing env: CRON_BRIDGE_URL=${cronBridgeUrl ? "set" : "MISSING"} WEBHOOK_SECRET=${secret ? "set" : "MISSING"}`);
    return;
  }

  const jobNames = archetypes
    .filter((a) => ARCHETYPES[a])
    .map((a) => globalJobName(a));

  if (jobNames.length === 0) {
    console.warn("[fireAgentCronJobs] No valid archetypes to fire from:", archetypes);
    return;
  }

  try {
    console.log(`[fireAgentCronJobs] Firing ${jobNames.length} jobs via bridge: ${jobNames.join(", ")}`);
    const res = await fetch(`${cronBridgeUrl.replace(/\/+$/, "")}/cron/run`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": secret,
      },
      body: JSON.stringify({ jobs: jobNames }),
    });

    const resBody = await res.text().catch(() => "");
    console.log(`[fireAgentCronJobs] Bridge response: ${res.status} ${resBody.slice(0, 500)}`);

    if (!res.ok) {
      // Bridge failed — fall back to cron-trigger which lists jobs from the bridge directly
      console.warn("[fireAgentCronJobs] Bridge returned error, falling back to /api/ops/cron-trigger");
      await fireViaAppTrigger(secret);
    }
  } catch (err) {
    console.error("[fireAgentCronJobs] Bridge call failed:", err);
    // Network error — fall back to cron-trigger
    try {
      console.log("[fireAgentCronJobs] Attempting fallback via /api/ops/cron-trigger");
      await fireViaAppTrigger(secret);
    } catch (fallbackErr) {
      console.error("[fireAgentCronJobs] Fallback also failed:", fallbackErr);
    }
  }
}

/** Fallback: hit the app's own cron-trigger endpoint which lists + runs all global jobs */
async function fireViaAppTrigger(secret: string): Promise<void> {
  const res = await fetch(`${appBaseUrl}/api/ops/cron-trigger`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": secret,
    },
    body: JSON.stringify({}),
  });
  const body = await res.text().catch(() => "");
  console.log(`[fireAgentCronJobs] Fallback response: ${res.status} ${body.slice(0, 500)}`);
}
