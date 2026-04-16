/**
 * POST /api/cron/pipeline
 *
 * Outreach pipeline cron — runs every 15 minutes.
 * Processes active campaigns through the pipeline stages.
 *
 * Auth: CRON_SECRET or WEBHOOK_SECRET header
 */

import { createClient } from "@supabase/supabase-js";
import {
  runPipeline,
  type Campaign,
} from "@/lib/outreach/pipeline";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function getDb() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

export async function POST(req: Request) {
  // Auth
  const authHeader = req.headers.get("authorization")?.replace("Bearer ", "") || "";
  const cronSecret = process.env.CRON_SECRET || process.env.WEBHOOK_SECRET || "";

  if (!authHeader || authHeader !== cronSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();

  try {
    // Find active campaigns that need processing
    const { data: campaigns, error } = await db
      .from("outreach_campaigns")
      .select("*")
      .in("status", ["sourcing", "researching", "ready", "active"])
      .order("updated_at", { ascending: true })
      .limit(5); // Process max 5 campaigns per run

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }

    if (!campaigns?.length) {
      return Response.json({ ok: true, message: "No active campaigns", campaigns_processed: 0 });
    }

    const results: Array<{
      campaign_id: string;
      campaign_name: string;
      summary: string;
    }> = [];

    for (const campaignRow of campaigns) {
      const campaign = campaignRow as Campaign;

      // Log the pipeline run
      const { data: run } = await db
        .from("outreach_pipeline_runs")
        .insert({
          user_id: campaign.user_id,
          campaign_id: campaign.id,
          phase: "full",
          status: "running",
        })
        .select("id")
        .single();

      try {
        const { phases, summary } = await runPipeline(db, campaign);

        // Complete the run log
        if (run) {
          const totalProcessed = Object.values(phases).reduce((s, p) => s + p.processed, 0);
          const totalSucceeded = Object.values(phases).reduce((s, p) => s + p.succeeded, 0);
          const totalFailed = Object.values(phases).reduce((s, p) => s + p.failed, 0);

          await db
            .from("outreach_pipeline_runs")
            .update({
              status: "completed",
              input_count: totalProcessed,
              output_count: totalSucceeded,
              error_count: totalFailed,
              metadata: phases,
              completed_at: new Date().toISOString(),
            })
            .eq("id", run.id);
        }

        results.push({
          campaign_id: campaign.id,
          campaign_name: campaign.name,
          summary,
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);

        if (run) {
          await db
            .from("outreach_pipeline_runs")
            .update({
              status: "failed",
              metadata: { error: errMsg },
              completed_at: new Date().toISOString(),
            })
            .eq("id", run.id);
        }

        results.push({
          campaign_id: campaign.id,
          campaign_name: campaign.name,
          summary: `ERROR: ${errMsg}`,
        });
      }
    }

    return Response.json({
      ok: true,
      campaigns_processed: results.length,
      results,
    });
  } catch (err) {
    console.error("[Pipeline Cron] Error:", err);
    return Response.json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    }, { status: 500 });
  }
}
