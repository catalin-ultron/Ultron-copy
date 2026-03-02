import { createClient } from "@supabase/supabase-js";
import { fireAgentByName } from "@/lib/cron-config";

/**
 * Sanitize a task title or description field.
 * Strips characters that could be used for shell injection while preserving
 * normal punctuation. Max 500 characters.
 */
function sanitizeTaskField(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value
    .slice(0, maxLength)
    .replace(/`/g, "")             // strip backticks
    .replace(/\$\([^)]*\)/g, "")   // strip $() command substitution
    .replace(/\|/g, "")            // strip pipe
    .replace(/[<>]/g, "")          // strip angle brackets
    .trim();
}

export const runtime = "nodejs";
export const maxDuration = 30;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * POST /api/chat/tasks
 *
 * Called when the user confirms a suggested task from the chat UI.
 * Creates the tasks in mc_tasks and fires the assigned agents.
 *
 * Body: { tasks: Array<{ title: string; assignee: string; priority: string }> }
 */
export async function POST(req: Request) {
  try {
    // Auth: Bearer token
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");

    if (!accessToken) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const anonClient = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(accessToken);

    if (authError || !user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = user.id;

    const body = await req.json();
    const tasks = body.tasks as Array<{ title: string; assignee: string; priority: string }>;

    if (!Array.isArray(tasks) || tasks.length === 0) {
      return Response.json({ error: "tasks array is required" }, { status: 400 });
    }

    // Use service role to bypass RLS on mc_tasks and profiles
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminDb = createClient<any>(supabaseUrl, supabaseServiceKey);

    // Credit gate — free users are not charged; paid users must have balance > 0
    const { data: profile } = await adminDb
      .from("profiles")
      .select("plan, credit_balance")
      .eq("id", userId)
      .single();

    const userPlan = (profile?.plan as string) || "free";
    const creditBalance: number = profile?.credit_balance ?? 0;

    // Free plan users cannot execute agents — chat works, execution requires Max
    if (userPlan === "free") {
      return Response.json(
        { error: "Agent execution requires a Max plan. Upgrade in Settings to put agents to work." },
        { status: 403 }
      );
    }

    if (creditBalance <= 0) {
      return Response.json(
        { error: "Insufficient credits to run agents. Top up in Settings to continue." },
        { status: 402 }
      );
    }

    await Promise.all(
      tasks.map((task) =>
        adminDb.from("mc_tasks").insert({
          user_id: userId,
          title: sanitizeTaskField(task.title),
          description: `Task confirmed from chat`,
          status: "inbox",
          assignee: task.assignee,
          priority: task.priority || "P1",
        })
      )
    );

    // Fire each unique assigned agent — must be awaited before returning,
    // otherwise Vercel kills the function and the fetch never completes.
    const firedAgents = new Set<string>();
    for (const task of tasks) {
      const agentName = task.assignee;
      if (firedAgents.has(agentName.toLowerCase())) continue;
      firedAgents.add(agentName.toLowerCase());
      console.log(`[fire] Firing ${agentName} task: ${task.title}`);
      await fireAgentByName(agentName);
    }

    // Deduct $0.10 per unique agent run from paid users
    if (userPlan !== "free" && firedAgents.size > 0) {
      const agentRunCost = 0.10 * firedAgents.size;
      const newBalance = creditBalance - agentRunCost;

      await adminDb
        .from("profiles")
        .update({ credit_balance: newBalance })
        .eq("id", userId);

      await Promise.all(
        Array.from(firedAgents).map((agentName) =>
          adminDb.from("credit_transactions").insert({
            user_id: userId,
            amount: -0.10,
            type: "agent_run",
            description: `Agent run: ${agentName}`,
          })
        )
      );
    }

    return Response.json({ ok: true, created: tasks.length });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[chat/tasks] Error:", msg);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
