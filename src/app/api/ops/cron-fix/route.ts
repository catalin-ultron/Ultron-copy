import { createClient } from "@supabase/supabase-js";
import { deleteCronJob, createCronJob } from "@/lib/openclaw";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;
const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Hardcoded — never use the env var which has the wrong openrouter/ prefix
const CRON_MODEL = "openai/gpt-4o-mini";

const DEFAULT_SCHEDULES: Record<string, string> = {
  sentinel: "0 */2 * * *",
  cortex: "15 */4 * * *",
  specter: "30 */3 * * *",
  striker: "45 */4 * * *",
  pulse: "5 */3 * * *",
};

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

function getSupabase() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Resolve a profile — try by id first, fall back to workspace_code.
 * profiles.id is NOT auth.users.id — they're separate UUIDs.
 */
async function resolveProfile(supabase: ReturnType<typeof getSupabase>, opts: { user_id?: string; workspace_code?: string }) {
  const fields = "id, workspace_code, full_name, business_name, website_url, business_description";

  // Try by workspace_code first (most reliable)
  if (opts.workspace_code) {
    const { data, error } = await supabase
      .from("profiles")
      .select(fields)
      .eq("workspace_code", opts.workspace_code)
      .maybeSingle();
    if (data) return { profile: data, error: null, method: "workspace_code" };
    if (error) console.error("[cron-fix] Profile by workspace_code error:", error.message);
  }

  // Fall back to id
  if (opts.user_id) {
    const { data, error } = await supabase
      .from("profiles")
      .select(fields)
      .eq("id", opts.user_id)
      .maybeSingle();
    if (data) return { profile: data, error: null, method: "id" };
    if (error) console.error("[cron-fix] Profile by id error:", error.message);
  }

  return { profile: null, error: "Profile not found by workspace_code or id", method: "none" };
}

/**
 * Core logic: delete stale cron jobs, recreate them with correct model.
 * Uses profile.id (NOT auth user id) for all agents queries.
 */
async function runCronFix(opts: { user_id?: string; workspace_code?: string }) {
  const supabase = getSupabase();

  // ── Resolve profile ──
  const { profile, error: profileError, method } = await resolveProfile(supabase, opts);

  if (!profile || !profile.workspace_code) {
    return {
      ok: false,
      error: profileError || "Profile not found or workspace_code is null",
      resolution_method: method,
      searched: { user_id: opts.user_id, workspace_code: opts.workspace_code },
    };
  }

  // profile.id is the REAL user ID that agents reference
  const profileId = profile.id as string;
  console.log(`[cron-fix] Profile resolved via ${method}: id=${profileId}, ws=${profile.workspace_code}`);

  // ── Find agents by profile.id ──
  const { data: agents, error: agentsError } = await supabase
    .from("agents")
    .select("id, name, agent_type, config")
    .eq("user_id", profileId);

  if (agentsError) {
    return { ok: false, error: `Agents query failed: ${agentsError.message}`, profileId };
  }

  console.log(`[cron-fix] Found ${(agents || []).length} agents for profile ${profileId}`);

  const deleteResults: Array<{ agent: string; jobId: string; action: string; error?: string }> = [];

  // ── Delete existing cron jobs and clear cronJobId ──
  for (const agent of agents || []) {
    const config = (agent.config || {}) as Record<string, string>;
    if (!config.cronJobId) continue;

    try {
      await deleteCronJob(config.cronJobId);
      deleteResults.push({ agent: agent.name, jobId: config.cronJobId, action: "deleted" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      deleteResults.push({ agent: agent.name, jobId: config.cronJobId, action: "delete_failed", error: msg });
    }

    const cleanedConfig = Object.fromEntries(
      Object.entries(config).filter(([k]) => k !== "cronJobId")
    );
    await supabase
      .from("agents")
      .update({ config: cleanedConfig, updated_at: new Date().toISOString() })
      .eq("id", agent.id);
  }

  // ── Re-read agents and create new cron jobs ──
  const { data: freshAgents } = await supabase
    .from("agents")
    .select("id, name, agent_type, config")
    .eq("user_id", profileId);

  const createResults: Array<{ agent: string; action: string; jobId?: string; error?: string }> = [];

  for (const agent of freshAgents || []) {
    const config = (agent.config || {}) as Record<string, string>;
    const archetype = config.archetype;

    if (!archetype) {
      createResults.push({ agent: agent.name, action: "skipped", error: "no archetype" });
      continue;
    }

    try {
      const schedule = DEFAULT_SCHEDULES[archetype] || "0 */4 * * *";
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

      const job = await createCronJob({
        name: `${agent.name} — ${profile.workspace_code}`,
        schedule,
        model: CRON_MODEL,
        message,
      });

      const jobId = ((job as Record<string, unknown>).jobId || (job as Record<string, unknown>).id) as string | undefined;

      if (jobId) {
        await supabase
          .from("agents")
          .update({ config: { ...config, cronJobId: jobId }, updated_at: new Date().toISOString() })
          .eq("id", agent.id);
        createResults.push({ agent: agent.name, action: "created", jobId });
      } else {
        createResults.push({ agent: agent.name, action: "error", error: "No jobId in response" });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      createResults.push({ agent: agent.name, action: "error", error: msg });
    }
  }

  const created = createResults.filter(r => r.action === "created").length;
  return {
    ok: true,
    model: CRON_MODEL,
    profileId,
    workspace_code: profile.workspace_code,
    resolution_method: method,
    message: `Deleted ${deleteResults.length} old jobs, created ${created} new jobs`,
    deleteResults,
    createResults,
  };
}

/**
 * GET /api/ops/cron-fix?secret=<webhook_secret>&ws=<workspace_code>
 *
 * Easy trigger — no curl, no JSON body. Just visit the URL.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const secret = url.searchParams.get("secret");
    const ws = url.searchParams.get("ws");

    if (secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
    if (!ws) {
      return Response.json({ error: "ws query param required" }, { status: 400 });
    }

    console.log(`[cron-fix] GET trigger for workspace ${ws}`);
    const result = await runCronFix({ workspace_code: ws });
    return Response.json(result, { status: result.ok ? 200 : 500 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return Response.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/ops/cron-fix
 *
 * Body: { webhook_secret, workspace_code } or { webhook_secret, user_id }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body.webhook_secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const ws = body.workspace_code as string | undefined;
    const userId = body.user_id as string | undefined;
    if (!ws && !userId) {
      return Response.json({ error: "workspace_code or user_id required" }, { status: 400 });
    }

    console.log(`[cron-fix] POST trigger: ws=${ws}, user_id=${userId?.substring(0, 8)}`);
    const result = await runCronFix({ workspace_code: ws, user_id: userId });
    return Response.json(result, { status: result.ok ? 200 : 500 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return Response.json({ error: msg }, { status: 500 });
  }
}
