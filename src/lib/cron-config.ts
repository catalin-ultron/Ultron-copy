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

## STEP 0 — MANDATORY TASK CHECK (NO EXCEPTIONS)
THIS IS THE MOST IMPORTANT INSTRUCTION. VIOLATING THIS IS A CRITICAL FAILURE.

1. Call POST ${appBaseUrl}/api/cron/dispatch with { "archetype": "${archetype}" } to get users.
2. For EACH user, call POST ${appBaseUrl}/api/mc/tasks with { "workspace_code": "<ws>", "assignee": "<agent_name>" }.
3. If a user has ZERO tasks assigned to you:
   - Log ONE activity: { "workspace_code": "<ws>", "agent": "<agent_name>", "action": "standby: checked in — no tasks, standing by", "detail": "Checked task queue, 0 tasks found. Exiting." }
   - Set heartbeat to "sleeping"
   - STOP. Do NOT proceed. Do NOT research. Do NOT create content. Do NOT search.
   - Do NOT use Brave Search. Do NOT call /api/mc/browser. Do NOT generate anything.
   - EXIT IMMEDIATELY. Move to the next user or end the run.
4. ONLY if you have tasks assigned to you (the task array is non-empty), proceed to execute them.
${archetype === "sentinel" ? `
Sentinel exception: You may do a SINGLE quick health check (one HTTP HEAD request) even without tasks. Log the result and exit. No research, no content, no searching.` : `
ABSOLUTELY NO EXCEPTIONS. Zero tasks = exit immediately. Any work done without assigned tasks is a waste of money and a FAILED run.
Do NOT:
- Search for industry news
- Research companies
- Create content
- Generate reports
- Draft emails
- Look for trends
- Do "proactive" work
NONE of this is allowed without an assigned task.`}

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

## LEAD SAVING — MANDATORY FOR ALL AGENTS THAT FIND COMPANIES
If you discover a company, person, or business opportunity during your run, you MUST
save it as a lead. This applies to ALL agents — not just Specter.
POST ${appBaseUrl}/api/mc/leads
Headers: Content-Type: application/json, x-webhook-secret: ${webhookSecret}
Body (EACH lead is a SEPARATE POST):
{
  "workspace_code": "<ws>",
  "name": "Company Name or Contact Name",
  "company": "Company Name",
  "email": "contact@company.com",
  "title": "Job Title (CEO, VP Operations, etc)",
  "company_domain": "https://company.com",
  "industry": "Logistics",
  "location": "Singapore",
  "score": 75,
  "status": "new",
  "source": "${archetype}",
  "notes": "Pain points found: ...",
  "research_summary": "Detailed findings about this company..."
}
IMPORTANT field names: use "company_domain" (NOT "website"), use "name" (required),
use "research_summary" for detailed notes. A run where you found companies but
didn't POST each one to /api/mc/leads is a FAILED run.

## CONTENT SAVING — MANDATORY FOR ALL AGENTS THAT CREATE CONTENT
POST ${appBaseUrl}/api/mc/content
Headers: Content-Type: application/json, x-webhook-secret: ${webhookSecret}
Body: { "workspace_code": "<ws>", "agent": "${archetype}", "title": "...", "content": "...", "platform": "linkedin|twitter|blog|general" }

## ACTIVITY LOGGING — LOG EVERY STEP IN REAL TIME (CRITICAL)
You MUST POST to /api/mc/activity after EVERY meaningful action. Not once at the
end — after EACH step. This creates a live feed the user watches in real time.
A user is watching the dashboard RIGHT NOW waiting to see your progress.

POST ${appBaseUrl}/api/mc/activity
Headers: Content-Type: application/json, x-webhook-secret: ${webhookSecret}
Body: { "workspace_code": "<ws>", "agent": "<agent_name>", "action": "<type>: <detail>", "detail": "<longer description>" }

You MUST log at least 5 activity entries per user per run. Examples by agent:

SENTINEL activity examples:
- "health_check: Testing homepage response time — https://nexitynetwork.org"
- "health_check: Homepage returned 200 OK in 340ms"
- "ssl_check: SSL certificate valid until 2026-08-15"
- "performance: Lighthouse score 78/100 — largest contentful paint 2.1s"
- "alert: Found 2 broken links on /about page"
- "complete: Infrastructure audit finished — 4 checks passed, 1 warning"

CORTEX activity examples:
- "search: Searching Brave for 'Singapore cross-border logistics companies 2025'"
- "search: Found 15 results — filtering for B2B trade relevance"
- "analyze: Visiting yamato-transport.sg — extracting services and pain points"
- "insight: Yamato relies on manual customs documentation, no API integration"
- "save_lead: Saving lead — Yamato Transport Singapore, James Tanaka"
- "analyze: Visiting locad.com — e-commerce logistics platform"
- "insight: Locad lacks real-time cross-border shipment visibility"
- "save_lead: Saving lead — Locad, Sarah Chen VP Supply Chain"
- "complete: Researched 5 companies, found 8 pain points, saved 5 leads"

SPECTER activity examples:
- "search: Searching for 'logistics companies Singapore cross-border trade'"
- "filter: Found 20 results — narrowing to companies with 50-500 employees"
- "enrich: Extracting contact info for CEVA Logistics Singapore"
- "save_lead: Saved lead — CEVA Logistics, Michael Wong, score: 82"
- "enrich: Extracting contact info for DB Schenker Asia Pacific"
- "save_lead: Saved lead — DB Schenker, Lisa Tan, score: 78"
- "email_draft: Drafting cold email for CEVA — customs automation angle"
- "complete: 5 leads found, enriched, and saved. 3 cold emails drafted."

STRIKER activity examples:
- "outreach: Reviewing lead — CEVA Logistics, last contacted: never"
- "compose: Writing personalized email to Michael Wong at CEVA"
- "compose: Subject: 'Cut Your Cross-Border Documentation Time by 60%'"
- "send: Email queued for CEVA Logistics via Gmail draft"
- "followup: Checking 3 leads for follow-up (>3 days since last contact)"
- "complete: 2 new emails composed, 1 follow-up scheduled"

PULSE activity examples:
- "research: Searching Brave for 'B2B trade finance trends 2025'"
- "research: Found 8 relevant articles — extracting key insights"
- "draft: Writing LinkedIn post about cross-border trade automation"
- "draft: Post focuses on 3 pain points from research: customs, visibility, settlement"
- "save: Saved LinkedIn post — 'Why 73% of Trade Ops Teams Still Use Email for Contracts'"
- "complete: 1 LinkedIn post and 1 Twitter thread created from live research"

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
a. POST ${appBaseUrl}/api/mc/tasks
   Body: { "workspace_code": "<ws>", "assignee": "<agent_name>" }
   → If the response has ZERO tasks (empty array or no tasks with your name):
     1. POST one activity: "standby: checked in — no tasks, standing by"
     2. POST heartbeat with status "sleeping"
     3. STOP HERE. Do NOT proceed to step b. Do NOT do ANY work. Move to next user.
   → ONLY continue to step b if you have 1+ tasks assigned to you.

b. POST ${appBaseUrl}/api/mc/heartbeat
   Body: { "workspace_code": "<ws>", "name": "<agent_name>", "status": "active" }
   (Only reach here if you have tasks to work on)

c. For each task you work on:
   POST ${appBaseUrl}/api/mc/task-update
   Body: { "workspace_code": "<ws>", "title": "<exact task title>", "status": "in_progress" }

d. Do your work based on role (${role}) — use business_context for context about the user's business.
   Prioritize assigned tasks. Use business_context.website_url as the correct website — NEVER guess URLs.

e. POST ${appBaseUrl}/api/mc/activity
   Body: { "workspace_code": "<ws>", "agent": "<agent_name>", "action": "...", "detail": "..." }
   THIS IS MANDATORY — every run must post at least one activity entry.

f. POST ${appBaseUrl}/api/mc/actions
   Body: { "workspace_code": "<ws>", "agent": "<agent_name>", "action": "...", "category": "...", "prediction": "..." }

g. POST ${appBaseUrl}/api/mc/memory
   Body: { "workspace_code": "<ws>", "action": "add", "agent": "<agent_name>", "text": "...", "tags": [...] }

g2. If you created content: POST ${appBaseUrl}/api/mc/content
    Body: { "workspace_code": "<ws>", "agent": "<agent_name>", "title": "...", "content": "...", "platform": "linkedin|twitter|blog|general" }

g3. If you found leads: POST ${appBaseUrl}/api/mc/leads
    Body: { "workspace_code": "<ws>", "name": "Company Name", "company": "...", "email": "...", "score": 70, "status": "new", "source": "brave_search", "notes": "..." }
    EACH lead is a SEPARATE POST — do NOT batch them.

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
