import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";
import { canExecuteAgentWork } from "@/lib/plan-guard";
import { ARCHETYPES, fireAgentCronJobs } from "@/lib/cron-config";

export const runtime = "edge";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    // ── Plan / credit gate ────────────────────────────────────────────
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan, credit_balance")
      .eq("id", userId)
      .single();

    const creditBalance = profile?.credit_balance ?? 0;

    // FREE PLAN GUARD — check plan before calling fireAgentByName (task creation)
    const agentGuard = await canExecuteAgentWork(userId, supabase);
    if (!agentGuard.allowed) {
      return Response.json(
        { error: "Task creation requires a Max plan.", code: "FREE_PLAN" },
        { status: 403, headers: corsHeaders }
      );
    }

    if (creditBalance <= 0) {
      return Response.json(
        { error: "AI credits exhausted. Top up in Settings to continue.", code: "NO_CREDITS" },
        { status: 402, headers: corsHeaders }
      );
    }

    // ── Create task ──────────────────────────────────────────────────
    const { title, status, assignee, priority, description } = body as {
      title: string;
      status: string;
      assignee: string;
      priority: string;
      description?: string;
    };

    if (!title || !status || !assignee || !priority) {
      return Response.json(
        { error: "title, status, assignee, and priority are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Normalize assignee to lowercase archetype for consistent matching
    const archetype = assignee.toLowerCase();
    const normalizedAssignee = ARCHETYPES[archetype] ? archetype : assignee.toLowerCase();

    const { error: insertError } = await supabase.from("mc_tasks").insert({
      user_id: userId,
      title,
      status,
      assignee: normalizedAssignee,
      priority,
      description: description ?? null,
    });

    if (insertError) {
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    // Fire the assigned agent immediately (same as chat dispatch)
    if (ARCHETYPES[archetype]) {
      fireAgentCronJobs([archetype]);
    }

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
