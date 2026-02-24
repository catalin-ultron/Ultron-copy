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
 * List all jobs from the bridge and delete every single one.
 * Repeats up to `maxPasses` times to catch stragglers that might
 * appear if the first list response was incomplete.
 * Returns total number of jobs deleted.
 */
async function deleteAllJobs(maxPasses = 3): Promise<{
  totalDeleted: number;
  details: Array<{ name: string; jobId: string; action: string; error?: string }>;
  rawListResponse?: string;
}> {
  const details: Array<{ name: string; jobId: string; action: string; error?: string }> = [];
  let totalDeleted = 0;
  let rawListResponse: string | undefined;

  for (let pass = 0; pass < maxPasses; pass++) {
    let jobs: Array<{ id: string; name: string }> = [];
    try {
      const listed = await listCronJobs();
      jobs = listed.jobs;
      // Capture raw response for debugging
      if (pass === 0) {
        rawListResponse = (listed._rawResponseText as string) || JSON.stringify(listed);
      }
      console.log(`[cron-fix] Pass ${pass + 1}: found ${jobs.length} jobs`);
      if (jobs.length > 0) {
        console.log(`[cron-fix] Jobs found:`, jobs.map(j => `id="${j.id}" name="${j.name}"`).join(", "));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[cron-fix] Pass ${pass + 1}: list failed: ${msg}`);
      if (pass === 0) {
        // First pass must succeed or we bail
        throw new Error(`Failed to list cron jobs: ${msg}`);
      }
      break;
    }

    if (jobs.length === 0) {
      console.log(`[cron-fix] Pass ${pass + 1}: list is empty — all clean`);
      break;
    }

    for (const job of jobs) {
      // Use name first (more reliable for openclaw cron rm), then id
      const deleteKey = job.name || job.id;
      const jobName = job.name || job.id || "unknown";

      if (!deleteKey) {
        details.push({ name: jobName, jobId: "unknown", action: "skipped", error: "no id or name" });
        continue;
      }

      try {
        await deleteCronJob(deleteKey);
        details.push({ name: jobName, jobId: deleteKey, action: "deleted" });
        totalDeleted++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // If deleting by name failed and we have an id, try by id
        if (job.id && deleteKey !== job.id) {
          try {
            await deleteCronJob(job.id);
            details.push({ name: jobName, jobId: job.id, action: "deleted_by_id" });
            totalDeleted++;
            continue;
          } catch {
            // Both failed
          }
        }
        details.push({ name: jobName, jobId: deleteKey, action: "delete_failed", error: msg });
      }
    }
  }

  return { totalDeleted, details, rawListResponse };
}

/**
 * Nuclear reset: delete ALL existing cron jobs on the bridge, then
 * recreate the 5 global dispatch-first jobs.
 *
 * Also cleans up stale `cronJobId` fields from agent configs left
 * behind by the old per-user architecture.
 */
async function runCronFix() {
  // ── Step 1: Delete ALL existing cron jobs (loop until empty) ────────
  const { totalDeleted, details: deleteResults, rawListResponse } = await deleteAllJobs();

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

  const created = createResults.filter((r) => r.action === "created").length;

  // ── Step 4: Upsert archetype → job_id into cron_jobs table ──────────
  try {
    const supabase = getSupabase();
    for (const result of createResults) {
      if (result.action === "created" && result.jobId) {
        await supabase
          .from("cron_jobs")
          .upsert(
            {
              archetype: result.archetype,
              job_id: result.jobId,
              job_name: globalJobName(result.archetype),
              updated_at: new Date().toISOString(),
            },
            { onConflict: "archetype" }
          );
      }
    }
    console.log(
      `[cron-fix] Upserted ${created} cron_jobs mappings`
    );
  } catch (err) {
    console.error("[cron-fix] cron_jobs upsert error:", err);
    // Non-fatal — continue
  }

  return {
    ok: true,
    model: CRON_MODEL,
    message: `Deleted ${totalDeleted} old jobs, cleaned ${cleanedAgents} agent configs, created ${created}/5 global jobs`,
    deleteResults,
    createResults,
    cleanedAgents,
    // Include raw bridge response so we can debug list parsing issues
    _bridgeListResponse: rawListResponse ? rawListResponse.slice(0, 2000) : null,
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
