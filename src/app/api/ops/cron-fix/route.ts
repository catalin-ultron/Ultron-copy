import { createClient } from "@supabase/supabase-js";
import { deleteCronJob } from "@/lib/openclaw";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/ops/cron-fix
 *
 * One-off migration: delete cron jobs that were created with the wrong model
 * ("openrouter/openai/gpt-4o-mini") and clear their cronJobId from the agents
 * table so cron-sync can recreate them with the correct model.
 *
 * Body: { webhook_secret: string }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body.webhook_secret !== process.env.WEBHOOK_SECRET) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const badJobIds = [
      "ff09e867",
      "9635ac43",
      "92a09405",
      "3a77e2f5",
      "a3559976",
    ];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    const results: Array<{ jobId: string; action: string; error?: string }> = [];

    // 1. Delete each job on OpenClaw via the cron bridge
    for (const jobId of badJobIds) {
      try {
        console.log(`[cron-fix] Deleting job ${jobId}...`);
        await deleteCronJob(jobId);
        results.push({ jobId, action: "deleted" });
        console.log(`[cron-fix] Deleted ${jobId}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[cron-fix] Failed to delete ${jobId}:`, msg);
        results.push({ jobId, action: "delete_failed", error: msg });
      }
    }

    // 2. Clear cronJobId from any agents that reference these job IDs
    const { data: agents } = await supabase
      .from("agents")
      .select("id, name, config");

    let cleared = 0;
    for (const agent of agents || []) {
      const config = (agent.config || {}) as Record<string, string>;
      if (config.cronJobId && badJobIds.includes(config.cronJobId)) {
        const cleanedConfig = Object.fromEntries(
          Object.entries(config).filter(([k]) => k !== "cronJobId")
        );
        await supabase
          .from("agents")
          .update({ config: cleanedConfig, updated_at: new Date().toISOString() })
          .eq("id", agent.id);
        console.log(`[cron-fix] Cleared cronJobId from agent ${agent.name}`);
        cleared++;
      }
    }

    console.log(`[cron-fix] Done. Deleted: ${results.filter(r => r.action === "deleted").length}, Cleared: ${cleared}`);
    return Response.json({
      ok: true,
      message: `Deleted ${results.filter(r => r.action === "deleted").length} jobs, cleared ${cleared} agents. Run cron-sync to recreate.`,
      results,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron-fix] EXCEPTION:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
