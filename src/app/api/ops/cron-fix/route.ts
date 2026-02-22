import { createClient } from "@supabase/supabase-js";
import { listCronJobs, deleteCronJob, createCronJob } from "@/lib/openclaw";
import {
  ARCHETYPES,
  CRON_MODEL,
  globalJobName,
  buildGlobalCronMessage,
} from "@/lib/cron-config";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function getSupabase() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Nuclear reset: delete ALL existing cron jobs on the bridge, then
 * recreate the 5 global dispatch-first jobs.
 *
 * Also cleans up stale `cronJobId` fields from agent configs left
 * behind by the old per-user architecture.
 */
async function runCronFix() {
  // ── Step 1: Delete all existing cron jobs ───────────────────────────
  const deleteResults: Array<{
    name: string;
    jobId: string;
    action: string;
    error?: string;
  }> = [];

  let existingJobs: Array<{ id: string; name: string }> = [];
  try {
    const listed = await listCronJobs();
    existingJobs = (listed.jobs || []) as Array<{ id: string; name: string }>;
    console.log(
      `[cron-fix] Found ${existingJobs.length} existing cron jobs to delete`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-fix] Failed to list jobs:", msg);
    return { ok: false, error: `Failed to list cron jobs: ${msg}` };
  }

  for (const job of existingJobs) {
    const jobId =
      typeof job === "object" ? job.id : String(job);
    const jobName =
      typeof job === "object" ? job.name || jobId : String(job);

    if (!jobId) {
      deleteResults.push({
        name: jobName,
        jobId: "unknown",
        action: "skipped",
        error: "no id",
      });
      continue;
    }

    try {
      await deleteCronJob(jobId);
      deleteResults.push({ name: jobName, jobId, action: "deleted" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      deleteResults.push({
        name: jobName,
        jobId,
        action: "delete_failed",
        error: msg,
      });
    }
  }

  // ── Step 2: Clean stale cronJobId from all agent configs ────────────
  let cleanedAgents = 0;
  try {
    const supabase = getSupabase();
    const { data: agents } = await supabase
      .from("agents")
      .select("id, config");

    for (const agent of agents || []) {
      const config = (agent.config || {}) as Record<string, unknown>;
      if (!config.cronJobId) continue;

      const { cronJobId: _, ...cleanConfig } = config;
      void _; // consumed — intentionally discarded
      await supabase
        .from("agents")
        .update({
          config: cleanConfig,
          updated_at: new Date().toISOString(),
        })
        .eq("id", agent.id);
      cleanedAgents++;
    }
    console.log(
      `[cron-fix] Cleaned cronJobId from ${cleanedAgents} agent(s)`
    );
  } catch (err) {
    console.error("[cron-fix] Agent config cleanup error:", err);
    // Non-fatal — continue with job creation
  }

  // ── Step 3: Recreate 5 global dispatch-first jobs ───────────────────
  const createResults: Array<{
    archetype: string;
    action: string;
    jobId?: string;
    error?: string;
  }> = [];

  for (const [archetype, { schedule }] of Object.entries(ARCHETYPES)) {
    try {
      const name = globalJobName(archetype);
      const message = buildGlobalCronMessage(archetype);

      console.log(
        `[cron-fix] Creating global job: ${name} (schedule=${schedule}, model=${CRON_MODEL})`
      );

      const job = await createCronJob({
        name,
        schedule,
        model: CRON_MODEL,
        message,
      });

      const jobId =
        job.jobId || ((job as Record<string, unknown>).id as string);

      if (jobId) {
        console.log(`[cron-fix] SUCCESS: ${name} → ${jobId}`);
        createResults.push({ archetype, action: "created", jobId });
      } else {
        createResults.push({
          archetype,
          action: "error",
          error: "No jobId in response",
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[cron-fix] FAILED to create ${archetype}: ${msg}`);
      createResults.push({ archetype, action: "error", error: msg });
    }
  }

  const deleted = deleteResults.filter((r) => r.action === "deleted").length;
  const created = createResults.filter((r) => r.action === "created").length;

  return {
    ok: true,
    model: CRON_MODEL,
    message: `Deleted ${deleted} old jobs, cleaned ${cleanedAgents} agent configs, created ${created}/5 global jobs`,
    deleteResults,
    createResults,
    cleanedAgents,
  };
}

/**
 * GET /api/ops/cron-fix?secret=<webhook_secret>
 *
 * Easy trigger — just visit the URL. No workspace_code needed.
 * Nukes all cron jobs and recreates the 5 global dispatch-first jobs.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const secret = url.searchParams.get("secret");

    if (secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    console.log("[cron-fix] GET trigger — nuclear reset");
    const result = await runCronFix();
    return Response.json(result, { status: result.ok ? 200 : 500 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-fix] GET error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/ops/cron-fix
 *
 * Body: { webhook_secret }
 * (workspace_code and user_id accepted for backwards compat but ignored)
 *
 * Nukes all cron jobs and recreates the 5 global dispatch-first jobs.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body.webhook_secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    console.log("[cron-fix] POST trigger — nuclear reset");
    const result = await runCronFix();
    return Response.json(result, { status: result.ok ? 200 : 500 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-fix] POST error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
