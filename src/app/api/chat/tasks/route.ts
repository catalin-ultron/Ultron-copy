import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * POST /api/chat/tasks
 *
 * Called by the frontend task-confirmation popup when the user clicks
 * [Create Task]. Enforces the free-plan gate BEFORE writing to mc_tasks
 * (the fireAgentByName equivalent).
 *
 * Returns:
 *   401 — not authenticated
 *   403 — user is on the free plan (task creation requires Max)
 *   400 — missing required fields
 *   200 — { ok: true, task }
 */
export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");
    if (!accessToken) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader! } },
    });

    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (!user || authError) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    // ── FREE PLAN GUARD ────────────────────────────────────────────────────
    // Check plan BEFORE calling fireAgentByName (task creation).
    // Free users cannot create agent tasks — they must upgrade to Max.
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", user.id)
      .single();

    const userPlan = (profile?.plan as string) || "free";

    if (userPlan === "free") {
      return Response.json(
        { error: "Task creation requires a Max plan. Upgrade to unlock agent dispatching." },
        { status: 403 }
      );
    }

    // ── Parse body ─────────────────────────────────────────────────────────
    const { title, assignee, priority } = (await req.json()) as {
      title?: string;
      assignee?: string;
      priority?: string;
    };

    if (!title || !assignee) {
      return Response.json({ error: "title and assignee are required" }, { status: 400 });
    }

    // ── fireAgentByName — insert the task ──────────────────────────────────
    const admin = createClient(supabaseUrl, supabaseServiceKey);
    const { data: task, error: taskError } = await admin
      .from("mc_tasks")
      .insert({
        user_id: user.id,
        title: String(title).slice(0, 200),
        assignee: String(assignee),
        priority: priority || "P1",
        status: "pending",
      })
      .select()
      .single();

    if (taskError) {
      return Response.json({ error: taskError.message }, { status: 500 });
    }

    return Response.json({ ok: true, task });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[chat/tasks] error:", msg);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
