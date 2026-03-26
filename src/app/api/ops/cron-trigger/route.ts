import { listCronJobs, runCronJobs } from "@/lib/openclaw";
import { GLOBAL_JOB_PREFIX } from "@/lib/cron-config";
import { safeCompare } from "@/lib/security";

const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/ops/cron-trigger
 *
 * Immediately triggers all 5 global cron jobs to run via the bridge.
 * Lists current jobs, finds the global ones, and sends them to /cron/run.
 *
 * Body: {} (auth via x-webhook-secret header or cookie session)
 */
export async function POST(req: Request) {
  try {
    // Auth: header or body
    const body = await req.json().catch(() => ({}));
    const secret =
      String((body as Record<string, unknown>).webhook_secret || "") ||
      req.headers.get("x-webhook-secret");
    if (secret && !safeCompare(secret, webhookSecret)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    // List all jobs on the bridge
    const listed = await listCronJobs();
    const globalJobs = listed.jobs.filter(
      (j) => j.name?.startsWith(GLOBAL_JOB_PREFIX)
    );

    if (globalJobs.length === 0) {
      return Response.json(
        { ok: false, error: "No global cron jobs found on bridge" },
        { status: 404 }
      );
    }

    const jobNames = globalJobs.map((j) => j.name);
    console.log(`[cron-trigger] Triggering ${jobNames.length} jobs: ${jobNames.join(", ")}`);

    const result = await runCronJobs(jobNames);

    return Response.json({
      ...result,
      ok: true,
      triggered: jobNames.length,
      jobNames,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-trigger] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
