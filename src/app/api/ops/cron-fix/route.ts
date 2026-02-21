import { createClient } from "@supabase/supabase-js";
import { deleteCronJob, createCronJob } from "@/lib/openclaw";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;
const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
const cronModel = process.env.OPENCLAW_CRON_MODEL || "openai/gpt-4o-mini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Same schedules as cron-sync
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
c. Do your work (based on your role: ${agent.agent_type}) — prioritize assigned tasks
d. POST /api/mc/activity → log what you did (at least 1 entry)
e. POST /api/mc/actions → log trackable actions with predictions
f. POST /api/mc/memory → store important findings (action: "add", agent: "${agent.name}", text: "...", tags: [...])
g. POST /api/mc/task-update → update task status if you worked on one
h. POST /api/mc/heartbeat → name "${agent.name}", status "sleeping"

IMPORTANT: Use business_context.website_url (shown above) as the correct website — never guess URLs.
Stay focused on this single user. Be concise.`;
}

/**
 * POST /api/ops/cron-fix
 *
 * Self-contained fix: deletes stale cron jobs, clears cronJobId from agents,
 * then immediately recreates all cron jobs for the affected user.
 * No separate cron-sync call needed.
 *
 * Body: { webhook_secret: string, user_id: string }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body.webhook_secret !== process.env.WEBHOOK_SECRET) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const userId = body.user_id as string;
    if (!userId) {
      return Response.json({ error: "user_id is required" }, { status: 400 });
    }

    // ── Diagnostics: log env state ──
    const diagnostics: Record<string, unknown> = {
      supabaseUrl,
      serviceRoleKeySet: !!serviceRoleKey,
      serviceRoleKeyLength: serviceRoleKey?.length || 0,
      serviceRoleKeyPrefix: serviceRoleKey?.substring(0, 10) || "MISSING",
      userId,
    };
    console.log("[cron-fix] Diagnostics:", JSON.stringify(diagnostics));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    console.log("[cron-fix] === Starting for user", userId, "===");

    // ── Diagnostic: can we reach the profiles table at all? ──
    const { count: profileCount, error: countError } = await supabase
      .from("profiles")
      .select("*", { count: "exact", head: true });

    diagnostics.profileTableCount = profileCount;
    diagnostics.profileTableCountError = countError?.message || null;
    diagnostics.profileTableCountCode = countError?.code || null;
    console.log("[cron-fix] Profile table count:", profileCount, "error:", countError?.message);

    // ── Diagnostic: query by id (the main query) ──
    const { data: profileById, error: profileByIdError } = await supabase
      .from("profiles")
      .select("id, workspace_code, full_name, business_name, website_url, business_description")
      .eq("id", userId)
      .maybeSingle();

    diagnostics.profileByIdResult = profileById;
    diagnostics.profileByIdError = profileByIdError
      ? { message: profileByIdError.message, code: profileByIdError.code, details: profileByIdError.details, hint: profileByIdError.hint }
      : null;
    console.log("[cron-fix] Profile by id:", JSON.stringify(profileById), "error:", JSON.stringify(profileByIdError));

    // ── Diagnostic: query by workspace_code as fallback ──
    const { data: profileByWs, error: profileByWsError } = await supabase
      .from("profiles")
      .select("id, workspace_code, full_name, business_name, website_url, business_description")
      .eq("workspace_code", "UTR-G2X9Q2")
      .maybeSingle();

    diagnostics.profileByWorkspaceResult = profileByWs;
    diagnostics.profileByWorkspaceError = profileByWsError
      ? { message: profileByWsError.message, code: profileByWsError.code, details: profileByWsError.details, hint: profileByWsError.hint }
      : null;
    console.log("[cron-fix] Profile by workspace_code:", JSON.stringify(profileByWs), "error:", JSON.stringify(profileByWsError));

    // Use whichever query returned data
    const profile = profileById || profileByWs;
    const profileError = profileById ? null : (profileByIdError || profileByWsError);

    // ── Step 1: Find all agents for this user with existing cronJobIds ──
    const { data: agents, error: agentsError } = await supabase
      .from("agents")
      .select("id, name, agent_type, config")
      .eq("user_id", userId);

    if (agentsError) {
      console.error("[cron-fix] Agents query failed:", agentsError.message);
      return Response.json({ error: agentsError.message, diagnostics }, { status: 500 });
    }

    diagnostics.agentCount = (agents || []).length;
    diagnostics.agentNames = (agents || []).map((a: { name: string }) => a.name);
    console.log("[cron-fix] Found", (agents || []).length, "agents");

    const deleteResults: Array<{ jobId: string; agent: string; action: string; error?: string }> = [];

    // ── Step 2: Delete any existing cron jobs and clear cronJobId ──
    for (const agent of agents || []) {
      const config = (agent.config || {}) as Record<string, string>;
      if (!config.cronJobId) continue;

      try {
        console.log(`[cron-fix] Deleting job ${config.cronJobId} for ${agent.name}`);
        await deleteCronJob(config.cronJobId);
        deleteResults.push({ jobId: config.cronJobId, agent: agent.name, action: "deleted" });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[cron-fix] Delete failed for ${config.cronJobId}:`, msg);
        deleteResults.push({ jobId: config.cronJobId, agent: agent.name, action: "delete_failed", error: msg });
      }

      // Clear cronJobId regardless (job may already be gone)
      const cleanedConfig = Object.fromEntries(
        Object.entries(config).filter(([k]) => k !== "cronJobId")
      );
      await supabase
        .from("agents")
        .update({ config: cleanedConfig, updated_at: new Date().toISOString() })
        .eq("id", agent.id);
    }

    // ── Step 3: Check profile result ──
    if (profileError && !profile) {
      return Response.json({
        ok: false,
        phase: "profile_lookup",
        deleteResults,
        diagnostics,
        error: `Profile query failed: ${profileError.message} (code: ${profileError.code})`,
      }, { status: 500 });
    }

    if (!profile || !profile.workspace_code) {
      return Response.json({
        ok: false,
        phase: "profile_lookup",
        deleteResults,
        diagnostics,
        error: "Profile not found or workspace_code is null — see diagnostics",
      }, { status: 404 });
    }

    console.log("[cron-fix] Profile loaded. workspace:", profile.workspace_code);

    // ── Step 4: Re-read agents (config was updated above) and recreate cron jobs ──
    const { data: freshAgents } = await supabase
      .from("agents")
      .select("id, name, agent_type, config")
      .eq("user_id", userId);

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
        console.log(`[cron-fix] Creating cron for ${agent.name}: schedule=${schedule}, model=${cronModel}`);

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
          model: cronModel,
          message,
        });

        const jobRaw = job as Record<string, unknown>;
        const jobId = (jobRaw.jobId || jobRaw.id) as string | undefined;

        if (jobId) {
          await supabase
            .from("agents")
            .update({
              config: { ...config, cronJobId: jobId },
              updated_at: new Date().toISOString(),
            })
            .eq("id", agent.id);
          console.log(`[cron-fix] SUCCESS: ${agent.name} → jobId=${jobId}`);
          createResults.push({ agent: agent.name, action: "created", jobId });
        } else {
          console.error(`[cron-fix] No jobId in response for ${agent.name}:`, JSON.stringify(job));
          createResults.push({ agent: agent.name, action: "error", error: "No jobId in response" });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[cron-fix] Failed to create cron for ${agent.name}:`, msg);
        createResults.push({ agent: agent.name, action: "error", error: msg });
      }
    }

    const created = createResults.filter(r => r.action === "created").length;
    console.log(`[cron-fix] === Done. Deleted: ${deleteResults.length}, Created: ${created} ===`);

    return Response.json({
      ok: true,
      message: `Deleted ${deleteResults.length} old jobs, created ${created} new jobs with model ${cronModel}`,
      deleteResults,
      createResults,
      diagnostics,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-fix] EXCEPTION:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
