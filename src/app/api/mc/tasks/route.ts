import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "edge";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * GET /api/mc/tasks — return tasks for the authenticated workspace.
 * Agents call this to see what's assigned to them.
 *
 * Query params (optional):
 *   assignee — filter by assignee name
 *   status   — filter by status (pending, in_progress, done)
 */
export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    const { assignee, status } = (body || {}) as {
      assignee?: string;
      status?: string;
    };

    // Auto-expire tasks older than 48 hours that are still inbox/in_progress
    // This prevents ghost tasks from being picked up repeatedly by agents
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    try {
      await supabase
        .from("mc_tasks")
        .update({ status: "expired" })
        .eq("user_id", userId)
        .in("status", ["inbox", "in_progress"])
        .lt("created_at", cutoff);
    } catch (expireErr) {
      // Non-fatal — log and continue
      console.warn("MC tasks auto-expire error:", expireErr instanceof Error ? expireErr.message : String(expireErr));
    }

    let query = supabase
      .from("mc_tasks")
      .select("id, title, description, status, assignee, priority, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50)
      // Only return tasks created within the last 48 hours — skip ghost tasks
      .gte("created_at", cutoff);

    if (assignee) query = query.ilike("assignee", assignee);
    if (status) query = query.eq("status", status);

    const { data, error } = await query;

    if (error) {
      return Response.json({ error: error.message }, { status: 500, headers: corsHeaders });
    }

    return Response.json({ ok: true, tasks: data || [] }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC tasks error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
