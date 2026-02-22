import { createClient } from "@supabase/supabase-js";

export const runtime = "edge";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;
const cronBridgeUrl = process.env.CRON_BRIDGE_URL || "";

// ── Keyword → archetype routing ─────────────────────────────────────────────

const ARCHETYPE_KEYWORDS: Record<string, string[]> = {
  sentinel: [
    "code", "infrastructure", "monitor", "deploy", "server", "bug", "error",
    "fix", "build", "ci", "devops", "uptime", "alert", "incident", "debug",
  ],
  cortex: [
    "research", "analyze", "competitor", "market", "data", "report", "industry",
    "investigate", "study", "trend", "insight", "benchmark", "analysis",
  ],
  specter: [
    "outreach", "lead", "prospect", "cold email", "find contacts", "email list",
    "generate leads", "scrape", "enrich", "verify email", "apollo",
  ],
  striker: [
    "deal", "sale", "crm", "pipeline", "close", "follow up", "proposal",
    "pricing", "negotiate", "contract", "revenue", "hubspot", "invoice",
  ],
  pulse: [
    "content", "post", "social media", "blog", "newsletter", "campaign",
    "linkedin", "twitter", "article", "schedule post", "copy", "caption",
  ],
};

/** Score each archetype by keyword hits. Returns best match or "cortex" as default. */
function routeToArchetype(message: string): string {
  const lower = message.toLowerCase();
  let best = "cortex";
  let bestScore = 0;

  for (const [archetype, keywords] of Object.entries(ARCHETYPE_KEYWORDS)) {
    let score = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = archetype;
    }
  }

  return best;
}

/** Truncate a message into a task title (max 120 chars). */
function toTaskTitle(message: string): string {
  const cleaned = message.replace(/\n+/g, " ").trim();
  return cleaned.length > 120 ? cleaned.slice(0, 117) + "..." : cleaned;
}

// ── Handler ─────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    // 1. Auth
    if (req.headers.get("x-webhook-secret") !== webhookSecret) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { channel_user_id, message } = await req.json();

    if (!channel_user_id || !message) {
      return Response.json(
        { success: false, error: "channel_user_id and message are required" },
        { status: 400 },
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    // 2. Look up paired user
    const { data: connection } = await supabase
      .from("channel_connections")
      .select("user_id")
      .eq("channel", "telegram")
      .eq("channel_user_id", String(channel_user_id))
      .eq("status", "connected")
      .single();

    if (!connection) {
      return Response.json({
        success: false,
        error: "not_paired",
        message: "This Telegram account is not connected to any workspace.",
      });
    }

    const userId = connection.user_id;

    // 3. Get workspace_code from profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("workspace_code")
      .eq("id", userId)
      .single();

    if (!profile?.workspace_code) {
      return Response.json(
        { success: false, error: "Profile or workspace code not found" },
        { status: 404 },
      );
    }

    // 4. Get user's deployed agents
    const { data: agents } = await supabase
      .from("agents")
      .select("name, agent_type, config")
      .eq("user_id", userId);

    if (!agents || agents.length === 0) {
      return Response.json({
        success: false,
        error: "no_agents",
        message: "You have no agents deployed yet. Deploy agents from your dashboard first.",
      });
    }

    // 5. Try explicit agent mention first, then fall back to keyword routing
    const lowerMsg = message.toLowerCase();
    let assignedAgent = agents.find((a: { name: string }) =>
      lowerMsg.includes(a.name.toLowerCase()),
    );

    if (!assignedAgent) {
      // Keyword-based archetype routing
      const targetArchetype = routeToArchetype(message);
      assignedAgent = agents.find(
        (a: { config: Record<string, string> | null }) =>
          a.config?.archetype === targetArchetype,
      );
    }

    // Final fallback: first available agent
    if (!assignedAgent) {
      assignedAgent = agents[0];
    }

    const agentName: string = assignedAgent.name;
    const agentType: string = assignedAgent.agent_type;
    const archetype: string = assignedAgent.config?.archetype || "unknown";
    const taskTitle = toTaskTitle(message);

    // 6. Create the task
    const { error: insertError } = await supabase.from("mc_tasks").insert({
      user_id: userId,
      title: taskTitle,
      description: message,
      status: "inbox",
      assignee: agentName,
      priority: "P1",
    });

    if (insertError) {
      console.error("Failed to create task:", insertError.message);
      return Response.json(
        { success: false, error: "Failed to create task" },
        { status: 500 },
      );
    }

    // 7. Log activity (non-critical, ignore errors)
    await supabase.from("mc_activity").insert({
      user_id: userId,
      agent: agentName,
      action: `Task created from Telegram: ${taskTitle}`,
      detail: `Assigned to ${agentName} (${archetype}) via Telegram message`,
      status: "ok",
    });

    // 8. Immediately trigger the agent's cron job (fire-and-forget)
    if (cronBridgeUrl && archetype !== "unknown") {
      const jobName = `Ultron Cron — ${archetype}`;
      fetch(`${cronBridgeUrl.replace(/\/+$/, "")}/cron/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": webhookSecret,
        },
        body: JSON.stringify({ job: jobName }),
      }).catch((err) =>
        console.error(`[telegram] Failed to trigger cron for ${archetype}:`, err),
      );
    }

    // 9. Return confirmation payload for the bot to relay
    return Response.json({
      success: true,
      task: {
        title: taskTitle,
        agent_name: agentName,
        agent_type: agentType,
        archetype,
        priority: "P1",
        status: "inbox",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("telegram-message webhook error:", msg);
    return Response.json(
      { success: false, error: "Server error" },
      { status: 500 },
    );
  }
}
