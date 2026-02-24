import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "edge";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * POST /api/cron/task-update — Updates task status.
 * Used by cron agents to mark tasks as in_progress, done, blocked, etc.
 *
 * Body: { workspace_code, title, status, result? }
 */
export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    const { title, status, result, assignee } = body as {
      title: string;
      status: string;
      result?: string;
      assignee?: string;
    };

    console.log(`[cron/task-update] workspace: ${body.workspace_code}, title: "${title}", status: ${status}`);

    if (!title || !status) {
      return Response.json(
        { error: "title and status are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const updatePayload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (result !== undefined) updatePayload.description = result;
    if (assignee !== undefined) updatePayload.assignee = assignee;

    const { error: updateError, count } = await supabase
      .from("mc_tasks")
      .update(updatePayload)
      .eq("user_id", userId)
      .eq("title", title);

    if (updateError) {
      console.error(`[cron/task-update] update error:`, updateError.message);
      return Response.json(
        { error: updateError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    console.log(`[cron/task-update] updated ${count ?? "?"} tasks: "${title}" → ${status}`);
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[cron/task-update] Error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
