import { createClient } from "@supabase/supabase-js";
import { ARCHETYPES, fireAgentCronJobs } from "@/lib/cron-config";

export const runtime = "edge";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * POST /api/mc/fire-agent
 * Creates a task (optional) and fires a single agent cron job immediately.
 * Called from client-side after user clicks "Create Task" in chat dispatch card
 * or after Quick Task creation.
 * Auth: Supabase session (Bearer token or cookie).
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      assignee?: string;
      task?: { title: string; assignee: string; priority?: string; description?: string };
    };
    const assignee = body.assignee || body.task?.assignee;
    if (!assignee) {
      return Response.json({ error: "assignee required" }, { status: 400 });
    }

    // Authenticate via Bearer token or cookie
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");
    const cookie = req.headers.get("cookie") || "";

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: accessToken
          ? { Authorization: `Bearer ${accessToken}` }
          : { cookie },
      },
    });

    const { data: { user } } = accessToken
      ? await supabase.auth.getUser(accessToken)
      : await supabase.auth.getUser();

    if (!user) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    // Plan guard — only Max users can fire agents
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);
    const { data: profile } = await adminDb
      .from("profiles")
      .select("plan")
      .eq("id", user.id)
      .single();

    if (profile?.plan === "free") {
      return Response.json(
        { error: "Upgrade to Max to run agents.", code: "FREE_PLAN" },
        { status: 403 }
      );
    }

    // Create task if provided
    if (body.task) {
      const { title, assignee: taskAssignee, priority, description } = body.task;
      console.error(`[TASK-INSERT] task data: ${JSON.stringify(body.task)}`);

      const { data: insertData, error: insertError } = await adminDb
        .from("mc_tasks")
        .insert({
          user_id: user.id,
          title,
          status: "inbox",
          assignee: taskAssignee,
          priority: priority || "P1",
          description: description || null,
        })
        .select("id")
        .single();

      if (insertError) {
        console.error(`[TASK-INSERT] error: ${JSON.stringify(insertError)}`);
        return Response.json({ error: insertError.message }, { status: 500 });
      }
      console.error(`[TASK-INSERT] result: ${JSON.stringify(insertData)}`);
    }

    // Fire the agent
    const archetype = assignee.toLowerCase();
    if (ARCHETYPES[archetype]) {
      fireAgentCronJobs([archetype]);
    }

    return Response.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[fire-agent] Error:", msg);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
