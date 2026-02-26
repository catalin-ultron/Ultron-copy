import { createClient } from "@supabase/supabase-js";
import { listCronJobs, deleteCronJob, createCronJob, setCronJobTimeout } from "@/lib/openclaw";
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
 * Brute-force deletion: try to delete every known job name pattern.
 * This works even if listCronJobs() returns 0 (parser issue).
 */
async function bruteForceDeleteKnownJobs(): Promise<{
  deleted: string[];
  failed: string[];
}> {
  const deleted: string[] = [];
  const failed: string[] = [];

  // All possible job name patterns — current + old naming conventions
  const knownNames: string[] = [];
  for (const archetype of Object.keys(ARCHETYPES)) {
    knownNames.push(globalJobName(archetype));               // "Ultron Cron — sentinel"
    knownNames.push(`ultron-cron-${archetype}`);             // old kebab-case
    knownNames.push(`Ultron Cron - ${archetype}`);           // dash instead of em-dash
    knownNames.push(`ultron_cron_${archetype}`);             // underscore variant
    knownNames.push(`Ultron Cron — ${archetype.charAt(0).toUpperCase() + archetype.slice(1)}`); // capitalized
  }

  console.log(`[cron-fix] Brute-force deleting ${knownNames.length} known job name patterns...`);

  for (const name of knownNames) {
    try {
      await deleteCronJob(name);
      deleted.push(name);
      console.log(`[cron-fix] Brute-force DELETED: "${name}"`);
    } catch {
      // Expected — most patterns won't exist
      failed.push(name);
    }
  }

  console.log(`[cron-fix] Brute-force: ${deleted.length} deleted, ${failed.length} not found`);
  return { deleted, failed };
}

/**
 * Delete ALL cron jobs — three strategies:
 *
 * 1. BRUTE-FORCE: Delete all known job name patterns (works even if list is broken)
 * 2. LIST+DELETE: List remaining jobs from bridge, delete each one
 * 3. REPEAT: Loop list+delete up to maxPasses times for stragglers
 *
 * Returns total number of jobs deleted across all strategies.
 */
async function deleteAllJobs(maxPasses = 3): Promise<{
  totalDeleted: number;
  details: Array<{ name: string; jobId: string; action: string; error?: string }>;
  rawListResponse?: string;
  bruteForceDeleted: string[];
}> {
  const details: Array<{ name: string; jobId: string; action: string; error?: string }> = [];
  let totalDeleted = 0;
  let rawListResponse: string | undefined;

  // ── Strategy 1: Brute-force delete all known names ──
  const bf = await bruteForceDeleteKnownJobs();
  totalDeleted += bf.deleted.length;
  for (const name of bf.deleted) {
    details.push({ name, jobId: name, action: "brute_force_deleted" });
  }

  // ── Strategy 2+3: List remaining jobs and delete them ──
  for (let pass = 0; pass < maxPasses; pass++) {
    let jobs: Array<{ id: string; name: string }> = [];
    try {
      const listed = await listCronJobs();
      jobs = listed.jobs;
      if (pass === 0) {
        rawListResponse = (listed._rawResponseText as string) || JSON.stringify(listed);
      }
      console.log(`[cron-fix] List pass ${pass + 1}: found ${jobs.length} jobs`);
      if (jobs.length > 0) {
        console.log(`[cron-fix] Jobs:`, jobs.map(j => `"${j.name}" (id=${j.id})`).join(", "));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[cron-fix] List pass ${pass + 1} failed: ${msg}`);
      // Don't throw — brute-force already ran, so some cleanup happened
      break;
    }

    if (jobs.length === 0) {
      console.log(`[cron-fix] List pass ${pass + 1}: empty — all jobs deleted`);
      break;
    }

    for (const job of jobs) {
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

  return { totalDeleted, details, rawListResponse, bruteForceDeleted: bf.deleted };
}

/**
 * Nuclear reset: delete ALL existing cron jobs on the bridge, then
 * recreate the 5 global dispatch-first jobs.
 *
 * Also cleans up stale `cronJobId` fields from agent configs left
 * behind by the old per-user architecture.
 */
async function runCronFix() {
  // ── Step 1: Delete ALL existing cron jobs (brute-force + list) ──────
  const { totalDeleted, details: deleteResults, rawListResponse, bruteForceDeleted } = await deleteAllJobs();
  console.log(`[cron-fix] Step 1 complete: deleted ${totalDeleted} jobs total (${bruteForceDeleted.length} by brute-force)`);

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

      console.log(`[cron-fix] ${archetype.toUpperCase()} PAYLOAD FIRST 300 CHARS:`, message.substring(0, 300));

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
        await setCronJobTimeout(jobId, 1800000); // belt-and-suspenders — bridge may not set it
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
    message: `Deleted ${totalDeleted} old jobs (${bruteForceDeleted.length} brute-force), cleaned ${cleanedAgents} agent configs, created ${created}/5 new jobs`,
    deleteResults,
    createResults,
    cleanedAgents,
    bruteForceDeleted,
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
