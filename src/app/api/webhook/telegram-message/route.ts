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

// ── Intent detection ────────────────────────────────────────────────────────

const CONVERSATIONAL_PATTERNS = [
  /^(hi|hey|hello|yo|sup|good morning|good evening|gm|gn)\b/i,
  /^(thanks|thank you|thx|ty|cheers)\b/i,
  /^(how are you|what's up|how's it going|how do you work)\b/i,
  /^(yes|no|ok|okay|sure|got it|cool|nice|great|awesome)\b/i,
  /^(status|update|report|show me|what happened)\b/i,
];

const TASK_PATTERNS = [
  /\b(find|search|scrape|generate|create|write|draft|compose|build|deploy|send|email|reach out|follow up|schedule|post)\b/i,
  /\b(run|execute|start|launch|trigger|analyze|research|investigate|monitor|track|set up|configure)\b/i,
  /\b(tell .+ to|ask .+ to|have .+ do|make .+ do)\b/i,
];

/**
 * Classify message intent:
 * - "task": user wants an agent to do something → create task
 * - "conversational": user is chatting/asking questions → reply without task
 */
function classifyIntent(message: string): "task" | "conversational" {
  const trimmed = message.trim();

  // Very short messages are usually conversational
  if (trimmed.length < 8) return "conversational";

  let taskScore = 0;
  for (const pattern of TASK_PATTERNS) {
    if (pattern.test(trimmed)) taskScore++;
  }

  let convScore = 0;
  for (const pattern of CONVERSATIONAL_PATTERNS) {
    if (pattern.test(trimmed)) convScore++;
  }

  // If mentions archetype keywords, lean toward task
  const lower = trimmed.toLowerCase();
  for (const keywords of Object.values(ARCHETYPE_KEYWORDS)) {
    for (const kw of keywords) {
      if (lower.includes(kw)) {
        taskScore += 0.5;
        break;
      }
    }
  }

  if (taskScore > convScore) return "task";
  if (convScore > 0 && taskScore === 0) return "conversational";

  // Default to task for longer messages (more likely to be instructions)
  return trimmed.length > 40 ? "task" : "conversational";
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

    // 3. Get workspace_code + plan info from profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("workspace_code, plan, credit_balance")
      .eq("id", userId)
      .single();

    if (!profile?.workspace_code) {
      return Response.json(
        { success: false, error: "Profile or workspace code not found" },
        { status: 404 },
      );
    }

    // 3b. Plan / credit gate
    const plan = (profile.plan as string) || "free";
    const creditBalance = (profile.credit_balance as number) ?? 0;

    if (plan === "free") {
      const { count } = await supabase
        .from("mc_tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      if ((count || 0) >= 5) {
        return Response.json({
          success: false,
          error: "free_limit",
          message: "You've used your 5 free tasks. Upgrade to Pro at https://app.51ultron.com/dashboard/settings to keep your agents running.",
        });
      }
    } else if (creditBalance <= 0) {
      return Response.json({
        success: false,
        error: "no_credits",
        message: "You've used all your AI credits. Top up at https://app.51ultron.com/dashboard/settings to keep your agents running.",
      });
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

    // 5. Intent detection — conversational vs task
    const intent = classifyIntent(message);
    console.log(`[telegram] Intent: ${intent} for message: "${message.slice(0, 80)}"`);

    // ── Conversational messages: reply without creating a task ─────────
    if (intent === "conversational") {
      const activeAgentNames = agents.map((a: { name: string }) => a.name).join(", ");
      return Response.json({
        success: true,
        intent: "conversational",
        reply: `Hey! Your agents (${activeAgentNames}) are standing by. Send me a task like "find leads in SaaS" or "write a LinkedIn post" and I'll route it to the right agent.`,
        task: null,
      });
    }

    // ── Task messages: route to agent + create task ───────────────────
    const lowerMsg = message.toLowerCase();
    let assignedAgent = agents.find((a: { name: string }) =>
      lowerMsg.includes(a.name.toLowerCase()),
    );

    if (!assignedAgent) {
      const targetArchetype = routeToArchetype(message);
      assignedAgent = agents.find(
        (a: { config: Record<string, string> | null }) =>
          a.config?.archetype === targetArchetype,
      );
    }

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

    // 7. Deduct credits for paid users (non-critical — never fail the request)
    try {
      if (plan !== "free" && creditBalance > 0) {
        const taskCost = 0.01;
        const newBalance = Math.max(creditBalance - taskCost, 0);
        await supabase
          .from("profiles")
          .update({ credit_balance: newBalance })
          .eq("id", userId);
        await supabase.from("credit_transactions").insert({
          user_id: userId,
          amount: taskCost,
          type: "credit_purchase",
          description: `Telegram task: ${taskTitle}`,
        });
      }
    } catch (creditErr) {
      console.error("[telegram] Credit deduction failed (non-critical):", creditErr);
    }

    // 8. Log activity (non-critical, ignore errors)
    try {
      await supabase.from("activity_feed").insert({
        user_id: userId,
        title: `[${agentName}] Task from Telegram`,
        activity_type: "agent",
        description: `Task created from Telegram: ${taskTitle} — assigned to ${agentName} (${archetype})`,
        created_at: new Date().toISOString(),
      });
    } catch { /* non-critical */ }

    // 9. Immediately trigger the agent's cron job (fire-and-forget)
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

    // 10. Return confirmation payload for the bot to relay
    const replyText = `Task created for ${agentName}: "${taskTitle}" — ${agentName} will pick this up on the next run.`;
    return Response.json({
      success: true,
      intent: "task",
      reply: replyText,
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
