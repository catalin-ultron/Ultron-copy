import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "edge";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * POST /api/cron/task-update — Updates task status.
 * Used by cron agents to mark tasks as in_progress, done, blocked, etc.
 *
 * Body: { workspace_code, task_id?, title, status, result?, assignee? }
 */
export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    const { task_id, title, status, result, assignee } = body as {
      task_id?: string;
      title: string;
      status: string;
      result?: string;
      assignee?: string;
    };

    console.log(`[cron/task-update] workspace: ${body.workspace_code}, task_id: ${task_id || "none"}, title: "${title}", status: ${status}`);

    if (!status || (!task_id && !title)) {
      return Response.json(
        { error: "status and either task_id or title are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const updatePayload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (result !== undefined) updatePayload.description = result;
    if (assignee !== undefined) updatePayload.assignee = assignee;

    // Prefer task_id (exact match) over title (may match duplicates)
    let query = supabase
      .from("mc_tasks")
      .update(updatePayload)
      .eq("user_id", userId);

    if (task_id) {
      query = query.eq("id", task_id);
    } else {
      query = query.eq("title", title);
    }

    const { error: updateError, count } = await query;

    if (updateError) {
      console.error(`[cron/task-update] update error:`, updateError.message);
      return Response.json(
        { error: updateError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    console.log(`[cron/task-update] updated ${count ?? "?"} tasks: ${task_id ? `id=${task_id}` : `title="${title}"`} → ${status}`);
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron/task-update] Error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
