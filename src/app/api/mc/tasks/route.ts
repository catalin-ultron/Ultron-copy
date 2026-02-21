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

    let query = supabase
      .from("mc_tasks")
      .select("id, title, description, status, assignee, priority, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);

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
