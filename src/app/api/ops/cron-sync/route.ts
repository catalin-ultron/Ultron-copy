import { createCronJob, listCronJobs } from "@/lib/openclaw";
import {
  ARCHETYPES,
  CRON_MODEL,
  globalJobName,
  GLOBAL_JOB_PREFIX,
  buildGlobalCronMessage,
} from "@/lib/cron-config";

const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/ops/cron-sync
 *
 * Ensure the 5 global cron jobs exist (one per archetype).
 * Idempotent — safe to call multiple times.
 *
 * Each global job calls POST /api/cron/dispatch to discover ALL active
 * users for its archetype, then loops through each user and executes
 * the full agent run pattern. No workspace codes are hardcoded.
 *
 * Body: { webhook_secret?: string }  (user_id accepted for backwards compat but ignored)
 * Auth: webhook_secret in body OR x-webhook-secret header.
 */
export async function POST(req: Request) {
  try {
    console.log("[cron-sync] === POST received ===");
    const body = await req.json().catch(() => ({}));

    // Auth: webhook_secret via body or header
    const secret =
      (body as Record<string, unknown>).webhook_secret ||
      req.headers.get("x-webhook-secret");
    if (secret && secret !== webhookSecret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    console.log("[cron-sync] Cron model:", CRON_MODEL);

    // ── List existing jobs from the bridge ──────────────────────────────
    let existingJobs: Array<{ id: string; name: string }> = [];
    try {
      const listed = await listCronJobs();
      existingJobs = (listed.jobs || []) as Array<{ id: string; name: string }>;
      console.log(
        `[cron-sync] Found ${existingJobs.length} existing cron jobs on bridge`
      );
    } catch (err) {
      console.error("[cron-sync] Failed to list jobs:", err);
      // Continue — we'll try to create all 5
    }

    // ── Determine which archetypes already have a global job ────────────
    const existingArchetypes = new Set<string>();
    for (const job of existingJobs) {
      const jobName = typeof job === "object" ? job.name : String(job);
      if (!jobName?.startsWith(GLOBAL_JOB_PREFIX)) continue;
      for (const archetype of Object.keys(ARCHETYPES)) {
        if (jobName === globalJobName(archetype)) {
          existingArchetypes.add(archetype);
        }
      }
    }

    // ── Create missing global jobs ──────────────────────────────────────
    const results: Array<{
      archetype: string;
      action: string;
      jobId?: string;
      error?: string;
    }> = [];

    for (const [archetype, { schedule }] of Object.entries(ARCHETYPES)) {
      if (existingArchetypes.has(archetype)) {
        console.log(`[cron-sync] ${archetype}: already exists`);
        results.push({ archetype, action: "exists" });
        continue;
      }

      try {
        const name = globalJobName(archetype);
        const message = buildGlobalCronMessage(archetype);

        console.log(
          `[cron-sync] Creating global job: ${name} (schedule=${schedule}, model=${CRON_MODEL})`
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
          console.log(`[cron-sync] SUCCESS: ${name} → ${jobId}`);
          results.push({ archetype, action: "created", jobId });
        } else {
          console.error(
            `[cron-sync] No jobId in response for ${name}:`,
            JSON.stringify(job).slice(0, 300)
          );
          results.push({
            archetype,
            action: "error",
            error: "No jobId in OpenClaw response",
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[cron-sync] FAILED to create ${archetype}: ${msg}`);
        results.push({ archetype, action: "error", error: msg });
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
 * With global cron architecture, removing a user's agents does NOT
 * affect cron jobs. The 5 global jobs remain — dispatch simply stops
 * returning agents that no longer exist in the database.
 *
 * This endpoint is kept for backwards compatibility with AgentManager.
 */
export async function DELETE() {
  return Response.json({
    ok: true,
    message:
      "Global cron jobs are not affected by agent removal. " +
      "Dispatch handles tenant discovery automatically.",
  });
}
