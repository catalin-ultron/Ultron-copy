import { createClient } from "@supabase/supabase-js";
import { listCronJobs, updateCronJob, deleteCronJob, createCronJob } from "@/lib/openclaw";
import {
  CRON_MODEL,
  globalJobName,
  buildGlobalCronMessage,
} from "@/lib/cron-config";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 55;

function getSupabase() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// Hardcoded job IDs — current OpenClaw state (5 jobs with empty payloads)
const KNOWN_JOB_IDS: Record<string, string> = {
  sentinel: "2718e584-c871-4d36-b00b-97c9b987051c",
  cortex:   "cdffef53-4d10-4d5f-8b92-6aef7a4c9776",
  specter:  "15edefa2-d2a9-4a02-bae6-703fa5c4ff4b",
  striker:  "9868eb12-ee5d-4ec2-a61a-14447ad51c83",
  pulse:    "bddf94ba-0fa9-4352-8bce-5ed3aeea944c",
};

/**
 * Payload-only update: update the message on the 5 known jobs.
 * Skips delete entirely when ≤ 5 jobs exist on the bridge (avoids timeout).
 * Does NOT create new jobs or change schedules.
 */
async function runCronFix() {
  // ── Step 1: Count jobs — skip delete if ≤ 5 ─────────────────────────
  let jobCount = 0;
  try {
    const listed = await listCronJobs();
    jobCount = listed.jobs.length;
  } catch (err) {
    console.warn("[cron-fix] Could not list jobs:", err instanceof Error ? err.message : String(err));
  }

  const skipDelete = jobCount <= 5;
  console.log(`[cron-fix] ${jobCount} job(s) on bridge — delete step ${skipDelete ? "SKIPPED (≤5)" : "SKIPPED (payload-only mode)"}`);

  // ── Step 2: Update payloads on the 5 known jobs ──────────────────────
  const updateResults: Array<{ archetype: string; jobId: string; action: string; error?: string }> = [];

  for (const [archetype, jobId] of Object.entries(KNOWN_JOB_IDS)) {
    try {
      const message = buildGlobalCronMessage(archetype);
      console.log(`[cron-fix] Updating ${archetype} (${jobId}) — payload[0:200]: ${message.slice(0, 200)}`);
      await updateCronJob(jobId, message, CRON_MODEL);
      console.log(`[cron-fix] SUCCESS: ${archetype} updated`);
      updateResults.push({ archetype, jobId, action: "updated" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[cron-fix] FAILED to update ${archetype}: ${msg}`);
      updateResults.push({ archetype, jobId, action: "error", error: msg });
    }
  }

  const updated = updateResults.filter((r) => r.action === "updated").length;

  // ── Step 3: Upsert archetype → job_id into cron_jobs table ──────────
  try {
    const supabase = getSupabase();
    for (const [archetype, jobId] of Object.entries(KNOWN_JOB_IDS)) {
      await supabase
        .from("cron_jobs")
        .upsert(
          {
            archetype,
            job_id: jobId,
            job_name: globalJobName(archetype),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "archetype" }
        );
    }
    console.log(`[cron-fix] Upserted ${Object.keys(KNOWN_JOB_IDS).length} cron_jobs mappings`);
  } catch (err) {
    console.error("[cron-fix] cron_jobs upsert error:", err);
    // Non-fatal — continue
  }

  return {
    ok: updated === 5,
    model: CRON_MODEL,
    jobCount,
    deleteStep: "skipped (payload-only update mode)",
    message: `Updated ${updated}/5 job payloads`,
    results: updateResults,
  };
}

const RECREATE_ARCHETYPES = ["sentinel", "cortex", "specter", "striker", "pulse"] as const;
const RECREATE_SCHEDULE = "0 0 1 1 *";

/**
 * Delete all 5 known jobs, then create 5 fresh ones with the full payload.
 * Returns new job IDs and upserts them into the cron_jobs table.
 */
async function runCronRecreate() {
  // ── Step 1: Delete existing jobs ─────────────────────────────────────
  const deleteResults: Array<{ archetype: string; jobId: string; action: string; error?: string }> = [];

  for (const [archetype, jobId] of Object.entries(KNOWN_JOB_IDS)) {
    try {
      await deleteCronJob(jobId);
      console.log(`[cron-fix] Deleted ${archetype} (${jobId})`);
      deleteResults.push({ archetype, jobId, action: "deleted" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[cron-fix] Failed to delete ${archetype} (${jobId}): ${msg}`);
      deleteResults.push({ archetype, jobId, action: "delete_error", error: msg });
    }
  }

  // ── Step 2: Create 5 new jobs ─────────────────────────────────────────
  const createResults: Array<{ archetype: string; newJobId: string; action: string; error?: string }> = [];
  const newJobIds: Record<string, string> = {};

  for (const archetype of RECREATE_ARCHETYPES) {
    try {
      const message = buildGlobalCronMessage(archetype);
      const result = await createCronJob({
        name: globalJobName(archetype),
        schedule: RECREATE_SCHEDULE,
        model: CRON_MODEL,
        message,
      });
      console.log(`[cron-fix] Created ${archetype}: ${result.jobId}`);
      newJobIds[archetype] = result.jobId;
      createResults.push({ archetype, newJobId: result.jobId, action: "created" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[cron-fix] Failed to create ${archetype}: ${msg}`);
      createResults.push({ archetype, newJobId: "", action: "create_error", error: msg });
    }
  }

  // ── Step 3: Upsert new job IDs into cron_jobs table ──────────────────
  try {
    const supabase = getSupabase();
    for (const [archetype, jobId] of Object.entries(newJobIds)) {
      await supabase
        .from("cron_jobs")
        .upsert(
          {
            archetype,
            job_id: jobId,
            job_name: globalJobName(archetype),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "archetype" }
        );
    }
    console.log(`[cron-fix] Upserted ${Object.keys(newJobIds).length} new cron_jobs mappings`);
  } catch (err) {
    console.error("[cron-fix] cron_jobs upsert error:", err);
  }

  const deleted = deleteResults.filter((r) => r.action === "deleted").length;
  const created = createResults.filter((r) => r.action === "created").length;

  return {
    ok: created === 5,
    mode: "recreate",
    model: CRON_MODEL,
    schedule: RECREATE_SCHEDULE,
    message: `Deleted ${deleted}/5, created ${created}/5 new jobs`,
    newJobIds,
    deleteResults,
    createResults,
  };
}

/**
 * GET /api/ops/cron-fix?secret=<webhook_secret>[&mode=recreate]
 *
 * Default: updates the payload on the 5 known cron jobs (no delete/create).
 * mode=recreate: deletes all 5 known jobs and creates 5 fresh ones with the
 *   full payload, model openai/gpt-4o, and schedule "0 0 1 1 *".
 *   Returns the new job IDs.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const secret = url.searchParams.get("secret");

    if (secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const mode = url.searchParams.get("mode");

    if (mode === "recreate") {
      console.log("[cron-fix] GET trigger — recreate mode (delete all + create fresh)");
      const result = await runCronRecreate();
      return Response.json(result, { status: result.ok ? 200 : 500 });
    }

    console.log("[cron-fix] GET trigger — payload update");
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
 * Updates the payload on the 5 known cron jobs. Does not delete or create jobs.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body.webhook_secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    console.log("[cron-fix] POST trigger — payload update");
    const result = await runCronFix();
    return Response.json(result, { status: result.ok ? 200 : 500 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-fix] POST error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
