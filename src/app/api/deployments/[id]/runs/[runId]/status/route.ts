export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

type RouteContext = { params: Promise<{ id: string; runId: string }> };

// POST /api/deployments/[id]/runs/[runId]/status — webhook from agent
export async function POST(req: Request, context: RouteContext) {
  try {
    // Webhook auth only — called by Claude Code, not browser
    const secret = req.headers.get("x-webhook-secret");
    if (!safeCompare(secret, webhookSecret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id, runId } = await context.params;
    const body = await req.json();
    const { status, error: runError, input_tokens, output_tokens } = body as {
      status: "completed" | "failed";
      error?: string;
      input_tokens?: number;
      output_tokens?: number;
    };

    if (!["completed", "failed"].includes(status)) {
      return Response.json({ error: "Invalid status" }, { status: 400 });
    }

    const db = createClient(supabaseUrl, supabaseServiceKey);
    const now = new Date().toISOString();

    // Verify run belongs to deployment
    const { data: run } = await db
      .from("deployment_runs")
      .select("id, deployment_id, user_id")
      .eq("id", runId)
      .eq("deployment_id", id)
      .single();

    if (!run) {
      return Response.json({ error: "Run not found" }, { status: 404 });
    }

    // Update run
    const runUpdate: Record<string, unknown> = {
      status,
      completed_at: now,
    };
    if (runError) runUpdate.error = runError;

    // Calculate credits: use token counts if provided, otherwise default to 5
    let credits = 5;
    if (
      status === "completed" &&
      typeof input_tokens === "number" &&
      typeof output_tokens === "number" &&
      input_tokens > 0 &&
      output_tokens > 0
    ) {
      const costUsd = (input_tokens * 0.000003) + (output_tokens * 0.000015);
      credits = Math.max(1, Math.ceil(costUsd / 0.01));
    }

    if (status === "completed") runUpdate.credits_used = credits;

    await db.from("deployment_runs").update(runUpdate).eq("id", runId);

    // If completed, increment deployment credits_used
    if (status === "completed") {
      const { data: dep } = await db
        .from("deployments")
        .select("credits_used, credits_allocated")
        .eq("id", id)
        .single();

      if (dep) {
        const newUsed = dep.credits_used + credits;
        const depUpdate: Record<string, unknown> = {
          credits_used: newUsed,
          updated_at: now,
        };

        // Check if depleted
        if (dep.credits_allocated > 0 && newUsed >= dep.credits_allocated) {
          depUpdate.status = "depleted";
          depUpdate.depleted_at = now;
        }

        await db.from("deployments").update(depUpdate).eq("id", id);
      }
    }

    // Log activity
    await db.from("deployment_activity").insert({
      user_id: run.user_id,
      deployment_id: id,
      actor_type: "agent",
      action: status === "completed" ? "run.completed" : "run.failed",
      entity_type: "deployment_run",
      entity_id: runId,
      detail: status === "completed"
        ? "Agent run completed"
        : `Agent run failed: ${runError || "unknown error"}`,
      metadata: {},
      client_visible: true,
    });

    return Response.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Run Status POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
