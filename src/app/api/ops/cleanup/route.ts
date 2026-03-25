import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function getSupabase() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * POST /api/ops/cleanup
 *
 * Wipe all test data for a specific user while preserving their
 * profile and agent configuration.
 *
 * Body: { webhook_secret, user_id }
 *
 * Tables cleared:
 *   - leads
 *   - activity_feed
 *   - mc_action_logs
 *   - mc_tasks
 *   - agent_memories (global — no user_id, wipe all)
 *   - content (content drops)
 *   - agents: reset status to "idle", clear last_heartbeat
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (!safeCompare(body.webhook_secret as string, webhookSecret)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const userId = body.user_id;
    if (!userId) {
      return Response.json({ error: "user_id is required" }, { status: 400 });
    }

    const supabase = getSupabase();
    const results: Record<string, string> = {};

    // Leads
    const { error: e1, count: c1 } = await supabase
      .from("leads")
      .delete({ count: "exact" })
      .eq("user_id", userId);
    results.leads = e1 ? `error: ${e1.message}` : `deleted ${c1 ?? 0}`;

    // Activity feed
    const { error: e2, count: c2 } = await supabase
      .from("activity_feed")
      .delete({ count: "exact" })
      .eq("user_id", userId);
    results.activity_feed = e2 ? `error: ${e2.message}` : `deleted ${c2 ?? 0}`;

    // Action logs
    const { error: e3, count: c3 } = await supabase
      .from("mc_action_logs")
      .delete({ count: "exact" })
      .eq("user_id", userId);
    results.mc_action_logs = e3 ? `error: ${e3.message}` : `deleted ${c3 ?? 0}`;

    // Tasks
    const { error: e4, count: c4 } = await supabase
      .from("mc_tasks")
      .delete({ count: "exact" })
      .eq("user_id", userId);
    results.mc_tasks = e4 ? `error: ${e4.message}` : `deleted ${c4 ?? 0}`;

    // Agent memories (global table — no user_id column, wipe all for clean slate)
    const { error: e5, count: c5 } = await supabase
      .from("agent_memories")
      .delete({ count: "exact" })
      .neq("id", "00000000-0000-0000-0000-000000000000"); // delete all rows
    results.agent_memories = e5 ? `error: ${e5.message}` : `deleted ${c5 ?? 0}`;

    // Content drops
    const { error: e6, count: c6 } = await supabase
      .from("content")
      .delete({ count: "exact" })
      .eq("user_id", userId);
    results.content = e6 ? `error: ${e6.message}` : `deleted ${c6 ?? 0}`;

    // Reset agent heartbeats — keep agents but set idle + clear activity
    const { error: e7, count: c7 } = await supabase
      .from("agents")
      .update({
        status: "idle",
        last_active: null,
        tasks_completed: 0,
        tasks_assigned: 0,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId);
    results.agents_reset = e7 ? `error: ${e7.message}` : `reset ${c7 ?? "all"}`;

    // Also clear mc_build_queue and mc_metrics for this user if they exist
    const { error: e8 } = await supabase
      .from("mc_build_queue")
      .delete()
      .eq("user_id", userId);
    results.mc_build_queue = e8 ? `error: ${e8.message}` : "cleared";

    const { error: e9 } = await supabase
      .from("mc_metrics")
      .delete()
      .eq("user_id", userId);
    results.mc_metrics = e9 ? `error: ${e9.message}` : "cleared";

    console.log(`[cleanup] User ${userId} data wiped:`, results);

    return Response.json({
      ok: true,
      userId,
      message: "Test data cleared — profile and agent config preserved",
      results,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cleanup] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
