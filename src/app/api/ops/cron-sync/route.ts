import { createCronJob, listCronJobs } from "@/lib/openclaw";
import {
  ARCHETYPES,
  CRON_MODEL,
  globalJobName,
  GLOBAL_JOB_PREFIX,
  buildGlobalCronMessage,
} from "@/lib/cron-config";
import { safeCompare } from "@/lib/security";

const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Shared helper: list jobs from the bridge and determine which of the 5
 * global archetypes are already present.
 *
 * Returns the raw job list plus a Set of matched archetype names.
 * Throws on bridge errors so callers can handle them explicitly.
 */
async function checkExistingJobs(): Promise<{
  existingJobs: Array<{ id: string; name: string }>;
  presentArchetypes: Set<string>;
}> {
  const listed = await listCronJobs();
  const existingJobs = Array.isArray(listed.jobs) ? listed.jobs : [];

  console.log(
    `[cron-sync] Found ${existingJobs.length} existing cron jobs on bridge`
  );

  const presentArchetypes = new Set<string>();
  for (const job of existingJobs) {
    const jobName = typeof job === "object" ? job.name : String(job);
    if (!jobName?.startsWith(GLOBAL_JOB_PREFIX)) continue;
    for (const archetype of Object.keys(ARCHETYPES)) {
      if (jobName === globalJobName(archetype)) {
        presentArchetypes.add(archetype);
      }
    }
  }

  return { existingJobs, presentArchetypes };
}

/**
 * GET /api/ops/cron-sync
 *
 * Check-only — lists jobs on the bridge and reports which of the 5
 * global archetypes already exist.  Does NOT create anything.
 * Used by the Deploy Squad button to decide whether POST is needed.
 */
export async function GET() {
  try {
    const { existingJobs, presentArchetypes } = await checkExistingJobs();
    const allArchetypes = Object.keys(ARCHETYPES);
    const missing = allArchetypes.filter((a) => !presentArchetypes.has(a));

    return Response.json({
      ok: true,
      allExist: missing.length === 0,
      jobCount: existingJobs.length,
      present: Array.from(presentArchetypes),
      missing,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-sync] GET check failed:", msg);
    return Response.json({ ok: false, error: msg }, { status: 503 });
  }
}

/**
 * POST /api/ops/cron-sync
 *
 * Ensure the 5 global cron jobs exist (one per archetype).
 * Idempotent — safe to call multiple times.
 *
 * IMPORTANT: If we cannot list existing jobs from the bridge, we return
 * an error instead of blindly creating all 5 (which caused duplicates).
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
      String((body as Record<string, unknown>).webhook_secret || "") ||
      req.headers.get("x-webhook-secret");
    if (secret && !safeCompare(secret, webhookSecret)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    console.log("[cron-sync] Cron model:", CRON_MODEL);

    // ── List existing jobs — MUST succeed or we abort ────────────────────
    let presentArchetypes: Set<string>;
    try {
      const check = await checkExistingJobs();
      presentArchetypes = check.presentArchetypes;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[cron-sync] Cannot list jobs — aborting to prevent duplicates:", msg);
      return Response.json(
        { ok: false, error: `Bridge unreachable — aborting to prevent duplicates: ${msg}` },
        { status: 503 }
      );
    }

    // ── If all 5 exist, return immediately — no creation needed ─────────
    const allArchetypes = Object.keys(ARCHETYPES);
    if (allArchetypes.every((a) => presentArchetypes.has(a))) {
      console.log("[cron-sync] All 5 global jobs already exist — nothing to do");
      const results = allArchetypes.map((archetype) => ({
        archetype,
        action: "exists",
      }));
      return Response.json({ ok: true, allExist: true, results });
    }

    // ── Create only missing global jobs ─────────────────────────────────
    const results: Array<{
      archetype: string;
      action: string;
      jobId?: string;
      error?: string;
    }> = [];

    for (const [archetype, { schedule }] of Object.entries(ARCHETYPES)) {
      if (presentArchetypes.has(archetype)) {
        console.log(`[cron-sync] ${archetype}: already exists — skipping`);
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
