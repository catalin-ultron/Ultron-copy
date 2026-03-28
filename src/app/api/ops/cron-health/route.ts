import { listCronJobs, createCronJob } from "@/lib/openclaw";
import {
  ARCHETYPES,
  CRON_MODEL,
  globalJobName,
  GLOBAL_JOB_PREFIX,
  buildGlobalCronMessage,
} from "@/lib/cron-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: Request): boolean {
  const auth = req.headers.get("authorization");
  const token = auth?.replace("Bearer ", "");
  const cronSecret = process.env.CRON_SECRET;
  const webhookSecret = process.env.WEBHOOK_SECRET;
  // Accept Vercel cron header as well
  const vercelCron = req.headers.get("x-vercel-cron");
  return !!(
    (token && cronSecret && token === cronSecret) ||
    (token && webhookSecret && token === webhookSecret) ||
    vercelCron
  );
}

/**
 * GET /api/ops/cron-health
 *
 * Self-healing cron health check — called by Vercel cron every 5 minutes.
 * Auth: CRON_SECRET or WEBHOOK_SECRET bearer token, or Vercel cron header.
 */
export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const startMs = Date.now();

  try {
    // ── List existing jobs from the bridge ──────────────────────────────
    let existingJobs: Array<{ id: string; name: string }> = [];
    try {
      const listed = await listCronJobs();
      existingJobs = Array.isArray(listed.jobs) ? listed.jobs : [];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[cron-health] Bridge unreachable:", msg);
      return Response.json({
        ok: false,
        error: `Cron bridge unreachable: ${msg}`,
        duration_ms: Date.now() - startMs,
      }, { status: 503 });
    }

    // ── Determine which archetypes already have a global job ────────────
    const present = new Set<string>();
    for (const job of existingJobs) {
      const jobName = typeof job === "object" ? job.name : String(job);
      if (!jobName?.startsWith(GLOBAL_JOB_PREFIX)) continue;
      for (const archetype of Object.keys(ARCHETYPES)) {
        if (jobName === globalJobName(archetype)) {
          present.add(archetype);
        }
      }
    }

    const allArchetypes = Object.keys(ARCHETYPES);
    const missing = allArchetypes.filter((a) => !present.has(a));

    // ── If all 5 exist, report healthy and exit ────────────────────────
    if (missing.length === 0) {
      console.log("[cron-health] All 5 global cron jobs healthy");
      return Response.json({
        ok: true,
        healthy: true,
        jobs_found: existingJobs.length,
        archetypes_present: allArchetypes,
        archetypes_missing: [],
        repaired: [],
        duration_ms: Date.now() - startMs,
      });
    }

    // ── Recreate missing jobs ──────────────────────────────────────────
    console.log(`[cron-health] Missing ${missing.length} jobs: ${missing.join(", ")} — recreating`);

    const repaired: Array<{ archetype: string; jobId?: string; error?: string }> = [];

    for (const archetype of missing) {
      const schedule = ARCHETYPES[archetype].schedule;
      const name = globalJobName(archetype);
      const message = buildGlobalCronMessage(archetype);

      try {
        const job = await createCronJob({ name, schedule, model: CRON_MODEL, message });
        const jobId = job.jobId || ((job as Record<string, unknown>).id as string) || "";
        console.log(`[cron-health] Recreated ${archetype}: ${jobId}`);
        repaired.push({ archetype, jobId });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[cron-health] Failed to recreate ${archetype}: ${msg}`);
        repaired.push({ archetype, error: msg });
      }
    }

    const allRepaired = repaired.every((r) => r.jobId && !r.error);

    return Response.json({
      ok: true,
      healthy: allRepaired,
      jobs_found: existingJobs.length,
      archetypes_present: Array.from(present),
      archetypes_missing: missing,
      repaired,
      duration_ms: Date.now() - startMs,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-health] EXCEPTION:", msg);
    return Response.json({
      ok: false,
      error: msg,
      duration_ms: Date.now() - startMs,
    }, { status: 500 });
  }
}
