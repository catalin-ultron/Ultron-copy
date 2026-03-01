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
  sentinel: { schedule: "0 */6 * * *", role: "Infrastructure & monitoring" },
  cortex: { schedule: "15 */6 * * *", role: "Research & intelligence" },
  specter: { schedule: "30 */6 * * *", role: "Outreach & lead generation" },
  striker: { schedule: "45 */6 * * *", role: "Sales & deal tracking" },
  pulse: { schedule: "5 */6 * * *", role: "Content & social media" },
};

export const GLOBAL_JOB_PREFIX = "Ultron Cron";

export function globalJobName(archetype: string): string {
  return `${GLOBAL_JOB_PREFIX} — ${archetype}`;
}

// ── Cron model ──────────────────────────────────────────────────────────────
// Hardcoded to gpt-4o. Do NOT read from env — OPENCLAW_CRON_MODEL on Vercel
// was stuck on the old gpt-4o-mini value and kept overriding this.

export const CRON_MODEL = "anthropic/claude-sonnet-4";

// ── Hardcoded job IDs (current OpenClaw state) ───────────────────────────────
// /cron/list returns { jobs: { jobs: [...] } } (nested), not { jobs: [...] }.
// Rather than rely on parsing that, use these IDs directly in fireAgentByName.
const KNOWN_FIRE_IDS: Record<string, string> = {
  sentinel: "1889ba02-9133-49e1-86e5-193504c302ce",
  cortex:   "7383077c-4895-413a-ac81-f2345698936f",
  specter:  "df60b1e7-83ae-491b-aa98-a4ca6f03dde3",
  striker:  "d8d9981c-9c6d-476d-a1a4-eaca0570c9b5",
  pulse:    "ddd9671e-11b5-4529-a34d-2ef7a83a814f",
};

// ── Pulse-specific cron message ─────────────────────────────────────────────

function buildPulseCronMessage(): string {
  const webhookSecret = process.env.WEBHOOK_SECRET || "";
  const braveKey = process.env.BRAVE_API_KEY || "";
  const role = ARCHETYPES["pulse"]?.role || "Content & Social Media";
  return `You are ${role} agent for Ultron. Execute tasks autonomously using bash/curl. Never summarize what you would do — actually run the commands.
BASE=https://app.51ultron.com
AUTH="x-webhook-secret: ${webhookSecret}"
BRAVE="X-Subscription-Token: ${braveKey}"
WORKFLOW:
1. GET USERS: curl -s -X POST $BASE/api/cron/dispatch -H "Content-Type: application/json" -H "$AUTH" -d '{"archetype":"pulse"}'
   Returns {dispatches: [{workspace_code, agent_name, business_context}]}. If 0 dispatches, exit.
2. GET CONTENT STRATEGY: curl -s -X POST $BASE/api/mc/content-strategy -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS"}'
   Returns {business_name, business_description, website_url, icp_description, platforms, voice_tone, owner_name, content_this_week_count, recent_content, recent_memory, recent_leads}.
3. PER USER — GET TASKS: curl -s -X POST $BASE/api/mc/tasks -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","archetype":"pulse"}'
   Returns {tasks: [{id, title, status}]}. Work on status=inbox or in_progress only. If 0 tasks, log standby and exit.
4. LOG ACTIVITY (after every step): curl -s -X POST $BASE/api/mc/activity -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"pulse","action":"TYPE","summary":"SHORT","detail":"SPECIFIC DATA"}'
   Types: start, research, draft, save, complete, error
5. TASK STATUS: curl -s -X POST $BASE/api/mc/task-update -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","task_id":"ID","status":"in_progress|done"}'
6. BRAVE SEARCH: curl -s "https://api.search.brave.com/res/v1/web/search?q=QUERY&count=10" -H "Accept: application/json" -H "$BRAVE"
7. BROWSE WEBSITE: curl -s -X POST $BASE/api/mc/browser -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","url":"TARGET_URL"}'
   Returns extracted page content. Use for visiting the user’s website, competitor sites, and reading landing pages for brand voice and content angles.
8. READ EMAIL: curl -s -X POST $BASE/api/mc/gmail -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","action":"list|read|search","query":"SEARCH_TERMS"}'
   Use for finding content inspiration, client feedback, and industry news threads.
9. SAVE CONTENT: curl -s -X POST $BASE/api/mc/content -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"pulse","content_type":"linkedin_post|twitter_thread|blog_post|instagram_caption","title":"T","content":"FULL TEXT"}'
10. SAVE MEMORY: curl -s -X POST $BASE/api/mc/memory -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"pulse","tags":["t"],"text":"INSIGHT"}'
11. HEARTBEAT: curl -s -X POST $BASE/api/mc/heartbeat -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"pulse","status":"active|sleeping"}'
RULES:
- Run real curl commands. Never describe what you would do.
- Research first: Brave Search + /api/mc/browser before writing any content.
- Create content for all platforms in the platforms list from content-strategy.
- Log 6+ activities per task with SPECIFIC data (real queries, URLs, content titles).
- Use business_context and content-strategy to personalize every piece.
- Save every content piece to /api/mc/content — never skip this.
- Save research insights and content ideas to /api/mc/memory.
- Never mark done without saving at least 1 content piece.
- If search fails, try 3 different queries before giving up.
- Use /api/mc/browser to visit the user’s website and competitor sites.
- Replace WS with actual workspace_code, ID with actual task_id.`;
}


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
  const webhookSecret = process.env.WEBHOOK_SECRET || "";
  const braveKey = process.env.BRAVE_API_KEY || "";
  const browserbaseKey = process.env.BROWSERBASE_API_KEY || "";
  const browserbaseProjectId = process.env.BROWSERBASE_PROJECT_ID || "";
  const role = ARCHETYPES[archetype]?.role || archetype;

  if (archetype === "pulse") return buildPulseCronMessage();

  return `You are ${role} for Ultron. Execute tasks autonomously using bash/curl. Never summarize what you would do — actually run the commands.
BASE=https://app.51ultron.com
AUTH="x-webhook-secret: ${webhookSecret}"
BRAVE="X-Subscription-Token: ${braveKey}"
WORKFLOW:
1. GET USERS: curl -s -X POST $BASE/api/cron/dispatch -H "Content-Type: application/json" -H "$AUTH" -d '{"archetype":"${archetype}"}'
   Returns {dispatches: [{workspace_code, agent_name, business_context}]}. If 0 dispatches, exit.
2. PER USER — GET TASKS: curl -s -X POST $BASE/api/mc/tasks -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","archetype":"${archetype}"}'
   Returns {tasks: [{id, title, status}]}. Work on status=inbox or in_progress only. If 0 tasks, log standby and exit.
3. LOG ACTIVITY (after every step): curl -s -X POST $BASE/api/mc/activity -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"${archetype}","action":"TYPE","summary":"SHORT","detail":"SPECIFIC DATA"}'
   Types: start, search, browser, analyze, draft, save, lead, complete, error
4. TASK STATUS: curl -s -X POST $BASE/api/mc/task-update -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","task_id":"ID","status":"in_progress|done"}'
5. BRAVE SEARCH: curl -s "https://api.search.brave.com/res/v1/web/search?q=QUERY&count=10" -H "Accept: application/json" -H "$BRAVE"
6. BROWSE WEBSITE: curl -s -X POST $BASE/api/mc/browser -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","url":"TARGET_URL"}'
   Returns extracted page content. Use for visiting company websites, reading landing pages, extracting pricing/features.
7. READ EMAIL: curl -s -X POST $BASE/api/mc/gmail -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","action":"list|read|search","query":"SEARCH_TERMS"}'
   Use for inbox triage, finding deal opportunities, reading threads.
8. SAVE CONTENT: curl -s -X POST $BASE/api/mc/content -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"${archetype}","content_type":"report|linkedin_post|cold_email","title":"T","content":"FULL TEXT"}'
9. SAVE LEAD: curl -s -X POST $BASE/api/mc/leads -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"${archetype}","name":"N","company":"C","source":"URL","lead_score":70,"tags":["tag"]}'
10. SAVE MEMORY: curl -s -X POST $BASE/api/mc/memory -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"${archetype}","tags":["t"],"text":"INSIGHT"}'
11. HEARTBEAT: curl -s -X POST $BASE/api/mc/heartbeat -H "Content-Type: application/json" -H "$AUTH" -d '{"workspace_code":"WS","agent":"${archetype}","status":"active|sleeping"}'
RULES:
- Run real curl commands. Never describe what you would do.
- Log 6+ activities per task with SPECIFIC data (real names, URLs, numbers).
- Use business_context from dispatch to personalize work.
- Save results to content, leads, AND memory.
- Never mark done without saving at least 1 content or lead.
- If search fails, try 3 different queries before giving up.
- Use /api/mc/browser to visit websites instead of raw curl — it handles JS rendering.
- Replace WS with actual workspace_code, ID with actual task_id.`;
}


// ── Agent firing helper ─────────────────────────────────────────────────────

/**
 * Fire cron jobs for the given archetypes via the cron bridge.
 * Uses the global job name convention. Fire-and-forget — never throws.
 */
export async function fireAgentCronJobs(archetypes: string[]): Promise<void> {
  const cronBridgeUrl = process.env.CRON_BRIDGE_URL;
  const secret = process.env.WEBHOOK_SECRET;

  if (!secret) {
    console.error(`[fireAgentCronJobs] CANNOT FIRE — missing WEBHOOK_SECRET`);
    return;
  }

  const validArchetypes = archetypes.filter((a) => ARCHETYPES[a]);
  if (validArchetypes.length === 0) {
    console.warn("[fireAgentCronJobs] No valid archetypes to fire from:", archetypes);
    return;
  }

  const jobNames = validArchetypes.map((a) => globalJobName(a));

  // Strategy 1: Try cron bridge /cron/run (on-demand)
  let bridgeWorked = false;
  if (cronBridgeUrl) {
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
      bridgeWorked = res.ok;
    } catch (err) {
      console.error("[fireAgentCronJobs] Bridge call failed:", err);
    }
  }

  // Strategy 2: If bridge failed, trigger each agent directly via /api/cron/dispatch
  // This makes each agent "wake up" immediately by pre-dispatching their work
  if (!bridgeWorked) {
    console.log(`[fireAgentCronJobs] Bridge failed — triggering dispatch for ${validArchetypes.length} archetypes directly`);
    try {
      await Promise.all(
        validArchetypes.map(async (archetype) => {
          try {
            // Hit dispatch to confirm users exist, then hit cron-trigger
            const res = await fetch(`${appBaseUrl}/api/cron/dispatch`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-webhook-secret": secret,
              },
              body: JSON.stringify({ archetype }),
            });
            const data = await res.json().catch(() => ({}));
            console.log(`[fireAgentCronJobs] dispatch ${archetype}: ${res.status}, users: ${(data as Record<string, unknown>).count || 0}`);
          } catch (err) {
            console.error(`[fireAgentCronJobs] dispatch ${archetype} failed:`, err);
          }
        })
      );

      // Also try cron-trigger as a catch-all
      await fireViaAppTrigger(secret);
    } catch (fallbackErr) {
      console.error("[fireAgentCronJobs] Direct dispatch fallback failed:", fallbackErr);
    }
  }
}

/** Fallback: hit the app's own cron-trigger endpoint which lists + runs all global jobs */
async function fireViaAppTrigger(secret: string): Promise<void> {
  try {
    const res = await fetch(`${appBaseUrl}/api/ops/cron-trigger`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": secret,
      },
      body: JSON.stringify({}),
    });
    const body = await res.text().catch(() => "");
    console.log(`[fireAgentCronJobs] cron-trigger response: ${res.status} ${body.slice(0, 500)}`);
  } catch (err) {
    console.error("[fireAgentCronJobs] cron-trigger failed:", err);
  }
}

// ── fireAgentByName: UUID-aware single-agent fire ────────────────────────────

/**
 * Fire a specific agent immediately by agent display name (e.g. "Striker", "Cortex").
 * Resolves the cron job UUID via /cron/list before calling /cron/run — works even on
 * an old Hetzner bridge that doesn't do internal UUID resolution.
 */
export async function fireAgentByName(agentName: string): Promise<void> {
  console.log('[fireAgentByName] CALLED with:', agentName, 'bridgeUrl set:', !!process.env.CRON_BRIDGE_URL, 'secret exists:', !!process.env.WEBHOOK_SECRET);
  const archetype = agentName.toLowerCase();
  if (!ARCHETYPES[archetype]) {
    console.warn(`[fireAgentByName] Unknown archetype for "${agentName}" — skipping`);
    return;
  }
  const jobName = globalJobName(archetype);
  const bridgeUrl = process.env.CRON_BRIDGE_URL;
  const secret = process.env.WEBHOOK_SECRET;
  if (!bridgeUrl || !secret) {
    console.error(`[fireAgentByName] Missing CRON_BRIDGE_URL or WEBHOOK_SECRET`);
    return;
  }
  try {
    const jobId = KNOWN_FIRE_IDS[archetype] || jobName;
    console.log(`[fireAgentByName] Firing "${agentName}" → jobName="${jobName}" → ref="${jobId}"`);
    const res = await fetch(`${bridgeUrl.replace(/\/+$/, "")}/cron/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-webhook-secret": secret },
      body: JSON.stringify({ jobs: [jobId] }),
    });
    const body = await res.text().catch(() => "");
    console.log(`[fireAgentByName] Bridge response: ${res.status} ${body.slice(0, 200)}`);
  } catch (err) {
    console.error(`[fireAgentByName] Failed to fire "${agentName}":`, err instanceof Error ? err.message : String(err));
  }
}
