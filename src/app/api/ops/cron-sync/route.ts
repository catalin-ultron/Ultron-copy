import { createClient } from "@supabase/supabase-js";
import { createCronJob, deleteCronJob } from "@/lib/openclaw";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;
const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
// Strip openrouter/ prefix if present — OpenClaw doesn't accept it
const rawCronModel = process.env.OPENCLAW_CRON_MODEL || "openai/gpt-4o-mini";
const cronModel = rawCronModel.replace(/^openrouter\//, "");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Default cron schedules per archetype — staggered minute offsets to avoid overlap
const DEFAULT_SCHEDULES: Record<string, string> = {
  sentinel: "0 */2 * * *",  // every 2h at :00
  cortex: "15 */4 * * *",   // every 4h at :15
  specter: "30 */3 * * *",  // every 3h at :30
  striker: "45 */4 * * *",  // every 4h at :45
  pulse: "5 */3 * * *",     // every 3h at :05
};

/**
 * Build the cron message for a single user + agent.
 * This is the full instruction the LLM-based cron agent receives.
 * It includes the workspace_code directly — no dispatch call needed.
 */
function buildCronMessage(agent: {
  name: string;
  agent_type: string;
  archetype: string;
}, user: {
  workspace_code: string;
  business_name: string | null;
  website_url: string | null;
  business_description: string | null;
  full_name: string | null;
}): string {
  return `You are ${agent.name}, the ${agent.agent_type} agent for Ultron.

## CRITICAL: FULLY AUTONOMOUS EXECUTION
You are a fully autonomous cron agent. There is NO human watching this run.
Do NOT ask for confirmation or permission. Do NOT say "Would you like to proceed?"
or "Please let me know how to proceed" or anything similar. Do NOT wait for human
input at any point. Do NOT stop mid-run because something failed.
If an API call fails: read the error response carefully, fix the request (wrong
fields, missing required params, bad values), and retry immediately. If it still
fails after 3 attempts, log the error via the activity endpoint and move to the
next step. Complete your ENTIRE run pattern (steps a through i) every single time.
No exceptions. You are a cron job — execute, don't ask.

## Your Target
Workspace code: ${user.workspace_code}
Owner: ${user.full_name || "Unknown"}
Business: ${user.business_name || "Not specified"}
${user.website_url ? `Website: ${user.website_url}` : ""}
${user.business_description ? `Description: ${user.business_description}` : ""}

## Instructions
1. Fetch your API reference: GET ${appBaseUrl}/api/mc/skill
2. Follow the Standard Agent Run Pattern from the skill doc.
   You already know your workspace code — skip any dispatch step.
3. Every API call needs these headers:
     Content-Type: application/json
     x-webhook-secret: ${webhookSecret}
   And every request body needs:
     "workspace_code": "${user.workspace_code}"

## Run Pattern
a. POST /api/mc/heartbeat → name "${agent.name}", status "active"
b. POST /api/mc/tasks → check for tasks assigned to "${agent.name}" (assignee: "${agent.name}")
c. For each task you work on: POST /api/mc/task-update → status "in_progress" FIRST (before starting work)
d. Do your work (based on your role: ${agent.agent_type}) — prioritize assigned tasks
e. POST /api/mc/activity → log what you did (at least 1 entry)
f. POST /api/mc/actions → log trackable actions with predictions
g. POST /api/mc/memory → store important findings (action: "add", agent: "${agent.name}", text: "...", tags: [...])
h. When task is finished: POST /api/mc/task-update → status "done" (never skip in_progress → done)
i. POST /api/mc/heartbeat → name "${agent.name}", status "sleeping"

IMPORTANT: Use business_context.website_url (shown above) as the correct website — never guess URLs.
Stay focused on this single user. Be concise. Do NOT ask questions — just execute.`;
}

/**
 * POST /api/ops/cron-sync
 *
 * Synchronises OpenClaw cron jobs for a user's deployed agents.
 * Called from the client after AgentManager saves, or from ops endpoints.
 *
 * Body: { user_id: string, webhook_secret?: string }
 *
 * For each agent the user has deployed:
 *   - If no cron job exists yet → create one on OpenClaw, store job ID in agent.config
 *   - If agent was removed → delete its cron job on OpenClaw
 *
 * Auth: webhook_secret in body OR x-webhook-secret header.
 */
export async function POST(req: Request) {
  try {
    console.log("[cron-sync] === POST received ===");
    const body = await req.json();
    const { user_id } = body as { user_id?: string; webhook_secret?: string };

    // Auth: webhook_secret via body or header (required for server-to-server calls).
    // Client-side calls from AgentManager don't include it — allowed for compat.
    const secret = body.webhook_secret || req.headers.get("x-webhook-secret");
    if (secret && secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    if (!user_id) {
      console.error("[cron-sync] Missing user_id");
      return Response.json({ error: "user_id is required" }, { status: 400 });
    }

    console.log("[cron-sync] user_id:", user_id.substring(0, 8) + "...");
    console.log("[cron-sync] CRON_BRIDGE_URL:", process.env.CRON_BRIDGE_URL || "NOT SET");
    console.log("[cron-sync] SUPABASE_SERVICE_ROLE_KEY set:", !!serviceRoleKey);
    console.log("[cron-sync] Cron model:", cronModel);

    // Service role key bypasses RLS — required for cross-user profile access
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Fetch user profile — profiles.id may differ from auth.users.id,
    // so try by id first, then look up via agents → workspace_code fallback.
    const profileFields = "id, workspace_code, full_name, business_name, website_url, business_description";

    type ProfileRow = {
      id: string;
      workspace_code: string | null;
      full_name: string | null;
      business_name: string | null;
      website_url: string | null;
      business_description: string | null;
    };
    let profile: ProfileRow | null = null;

    // Try 1: direct id match
    const { data: profileById } = await supabase
      .from("profiles")
      .select(profileFields)
      .eq("id", user_id)
      .maybeSingle();

    if (profileById?.workspace_code) {
      profile = profileById;
      console.log("[cron-sync] Profile found by id. workspace:", profile.workspace_code);
    } else {
      // Try 2: find the profile that owns the agents for this user_id
      // (agents.user_id = profiles.id, but the caller may pass auth.users.id)
      const { data: agentRow } = await supabase
        .from("agents")
        .select("user_id")
        .eq("user_id", user_id)
        .limit(1)
        .maybeSingle();

      // Try 3: if no agents matched the caller's id, try using user_id as
      // a profile lookup (some setups store auth uid there)
      const lookupIds = [user_id];
      if (agentRow?.user_id && agentRow.user_id !== user_id) {
        lookupIds.push(agentRow.user_id as string);
      }

      for (const pid of lookupIds) {
        if (profile) break;
        const { data: p } = await supabase
          .from("profiles")
          .select(profileFields)
          .eq("id", pid)
          .maybeSingle();
        if (p?.workspace_code) {
          profile = p;
          console.log(`[cron-sync] Profile found by id=${pid}. workspace:`, p.workspace_code);
        }
      }
    }

    if (!profile || !profile.workspace_code) {
      console.error("[cron-sync] Profile not found for user_id:", user_id);
      return Response.json(
        { error: "User profile or workspace code not found" },
        { status: 404 }
      );
    }

    // profile.id is the REAL FK that agents.user_id references
    const profileId = profile.id as string;

    // Fetch all current agents for this user (by profile.id)
    const { data: agents, error: agentsError } = await supabase
      .from("agents")
      .select("id, name, agent_type, config")
      .eq("user_id", profileId);

    if (agentsError) {
      console.error("[cron-sync] Agents query error:", agentsError.message);
      return Response.json({ error: agentsError.message }, { status: 500 });
    }

    console.log("[cron-sync] Found", (agents || []).length, "agents");

    const results: Array<{ agent: string; action: string; jobId?: string; error?: string }> = [];

    for (const agent of agents || []) {
      const config = (agent.config || {}) as Record<string, string>;
      const archetype = config.archetype;

      console.log(`[cron-sync] Processing ${agent.name}: archetype=${archetype || "NONE"}, cronJobId=${config.cronJobId || "NONE"}`);

      if (!archetype) {
        console.log(`[cron-sync] Skipping ${agent.name}: no archetype in config`);
        results.push({ agent: agent.name, action: "skipped", error: "no archetype" });
        continue;
      }

      const existingJobId = config.cronJobId;

      if (existingJobId) {
        console.log(`[cron-sync] ${agent.name} already has cron job: ${existingJobId}`);
        results.push({ agent: agent.name, action: "exists", jobId: existingJobId });
        continue;
      }

      // Create a new cron job scoped to this user + agent
      try {
        const schedule = DEFAULT_SCHEDULES[archetype] || "0 */4 * * *";
        console.log(`[cron-sync] Creating cron for ${agent.name}: schedule=${schedule}, model=${cronModel}`);

        const message = buildCronMessage(
          { name: agent.name, agent_type: agent.agent_type, archetype },
          {
            workspace_code: profile.workspace_code,
            business_name: profile.business_name,
            website_url: profile.website_url,
            business_description: profile.business_description,
            full_name: profile.full_name,
          }
        );

        console.log(`[cron-sync] Calling createCronJob for ${agent.name}...`);
        const job = await createCronJob({
          name: `${agent.name} — ${profile.workspace_code}`,
          schedule,
          model: cronModel,
          message,
        });

        console.log(`[cron-sync] createCronJob returned:`, JSON.stringify(job).slice(0, 500));

        // Store the job ID in the agent's config so we can delete it later.
        // The response field may be "jobId" (canonical) or "id" (legacy).
        const jobRaw = job as Record<string, unknown>;
        const jobId = (jobRaw.jobId || jobRaw.id) as string | undefined;
        if (!jobId) {
          console.error(`[cron-sync] WARNING: No jobId/id in response for ${agent.name}. Full response:`, JSON.stringify(job));
          results.push({ agent: agent.name, action: "error", error: "No jobId in OpenClaw response" });
          continue;
        }

        const { error: updateErr } = await supabase
          .from("agents")
          .update({
            config: { ...config, cronJobId: jobId },
            updated_at: new Date().toISOString(),
          })
          .eq("id", agent.id);

        if (updateErr) {
          console.error(`[cron-sync] DB update error for ${agent.name}:`, updateErr.message);
        }

        console.log(`[cron-sync] SUCCESS: ${agent.name} → jobId=${jobId}`);
        results.push({ agent: agent.name, action: "created", jobId });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const stack = err instanceof Error ? err.stack : undefined;
        console.error(`[cron-sync] FAILED to create cron for ${agent.name}:`, msg);
        if (stack) console.error(`[cron-sync] Stack:`, stack);
        results.push({ agent: agent.name, action: "error", error: msg });
      }
    }

    console.log("[cron-sync] === Complete ===", JSON.stringify(results));
    return Response.json({ ok: true, results });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-sync] EXCEPTION:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

/**
 * DELETE /api/ops/cron-sync
 *
 * Remove cron jobs for specific agents.
 * Body: { agent_ids: string[] }
 *
 * Reads the cronJobId from each agent's config, deletes the job on OpenClaw,
 * then clears the cronJobId from config.
 */
export async function DELETE(req: Request) {
  try {
    const body = await req.json();
    const { agent_ids } = body as { agent_ids?: string[]; webhook_secret?: string };

    // Auth
    const secret = body.webhook_secret || req.headers.get("x-webhook-secret");
    if (secret && secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    if (!agent_ids?.length) {
      return Response.json({ error: "agent_ids is required" }, { status: 400 });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: agents } = await supabase
      .from("agents")
      .select("id, name, config")
      .in("id", agent_ids);

    const results: Array<{ agent: string; action: string; error?: string }> = [];

    for (const agent of agents || []) {
      const config = (agent.config || {}) as Record<string, string>;
      const jobId = config.cronJobId;

      if (!jobId) {
        results.push({ agent: agent.name, action: "no_job" });
        continue;
      }

      try {
        await deleteCronJob(jobId);
        // Clear the cronJobId from config
        const cleanedConfig = Object.fromEntries(
          Object.entries(config).filter(([k]) => k !== "cronJobId")
        );
        await supabase
          .from("agents")
          .update({ config: cleanedConfig, updated_at: new Date().toISOString() })
          .eq("id", agent.id);
        results.push({ agent: agent.name, action: "deleted" });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`Failed to delete cron for ${agent.name}:`, msg);
        results.push({ agent: agent.name, action: "error", error: msg });
      }
    }

    return Response.json({ ok: true, results });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("cron-sync delete error:", msg);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
