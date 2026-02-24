import { createClient } from "@supabase/supabase-js";
import { ARCHETYPES, fireAgentCronJobs } from "@/lib/cron-config";

export const runtime = "edge";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

// ── LLM intent classification + task extraction ─────────────────────────────

async function classifyAndExtract(
  message: string,
  agents: Array<{ name: string; agent_type: string; config: Record<string, string> | null }>
): Promise<{
  intent: "conversational" | "task";
  reply: string;
  tasks: Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }>;
}> {
  // ── Keyword-based fast dispatch (same logic as chat route) ──
  const msg = message.toLowerCase();
  const findAgent = (archetype: string) =>
    agents.find((a) => (a.config as Record<string, string> | null)?.archetype === archetype)?.name || null;

  const keywordTasks: Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }> = [];

  if (/\b(research|analyze|check|search|look\s*up|summarize|find\s+out|investigate|report|market|trend|competitor|news)\b/i.test(msg)) {
    const name = findAgent("cortex");
    if (name) keywordTasks.push({ title: message.slice(0, 120), assignee: name, priority: "P1" });
  }
  if (/\b(leads?|contacts?|prospects?|companies|CFO|VP|CEO|CTO|director|decision\s*maker|outbound)\b/i.test(msg)) {
    const name = findAgent("specter");
    if (name) keywordTasks.push({ title: message.slice(0, 120), assignee: name, priority: "P1" });
  }
  if (/\b(email|outreach|send|follow\s*up|cold|warm|reply|deal|close|pitch|proposal)\b/i.test(msg)) {
    const name = findAgent("striker");
    if (name) keywordTasks.push({ title: message.slice(0, 120), assignee: name, priority: "P1" });
  }
  if (/\b(post|content|linkedin|twitter|write|draft|blog|thread|carousel|newsletter|social\s*media)\b/i.test(msg)) {
    const name = findAgent("pulse");
    if (name) keywordTasks.push({ title: message.slice(0, 120), assignee: name, priority: "P1" });
  }
  if (/\b(audit|monitor|check\s*site|uptime|performance|ssl|broken\s*link|website|deploy|infra)\b/i.test(msg)) {
    const name = findAgent("sentinel");
    if (name) keywordTasks.push({ title: message.slice(0, 120), assignee: name, priority: "P1" });
  }

  // Deduplicate by assignee
  const seen = new Set<string>();
  const deduped = keywordTasks.filter((t) => {
    if (seen.has(t.assignee)) return false;
    seen.add(t.assignee);
    return true;
  });

  if (deduped.length > 0) {
    const names = deduped.map((t) => t.assignee).join(", ");
    console.log(`[telegram] keyword dispatch → ${names}`);
    return {
      intent: "task",
      reply: `On it — briefed ${names}. Results will appear in your dashboard.`,
      tasks: deduped,
    };
  }

  // ── LLM classification for ambiguous messages ──
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;

  if (!openclawUrl || !openclawToken) {
    return fallbackClassify(message, agents);
  }

  const agentList = agents
    .map((a) => `- ${a.name} (${(a.config as Record<string, string> | null)?.archetype || "general"}): ${ARCHETYPES[(a.config as Record<string, string> | null)?.archetype || ""]?.role || a.agent_type}`)
    .join("\n");

  try {
    const response = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + openclawToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You are Ultron on Telegram. Classify the message and respond. DEFAULT TO ACTION.

Available agents:
${agentList}

Return ONLY valid JSON:

Conversational (greetings only — "hi", "hey", "thanks", "status"):
{"intent": "conversational", "reply": "short friendly response", "tasks": []}

Anything else (any request, question about business, or ask to do something):
{"intent": "task", "reply": "On it — briefed [Agent]. Results in your dashboard.", "tasks": [{"title": "task", "assignee": "agent name", "priority": "P1"}]}

Routing: research/news/analyze→cortex, leads/prospects→specter, email/outreach/deals→striker, content/social→pulse, website/infra→sentinel.
If unclear, assign to cortex. Keep replies under 2 sentences.`,
          },
          { role: "user", content: message },
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      console.error("[telegram] LLM classify failed:", response.status);
      return fallbackClassify(message, agents);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallbackClassify(message, agents);

    const parsed = JSON.parse(jsonMatch[0]);

    const validTasks = (parsed.tasks || [])
      .filter(
        (t: Record<string, unknown>) =>
          t.title &&
          t.assignee &&
          agents.some((a) => a.name.toLowerCase() === String(t.assignee).toLowerCase())
      )
      .map((t: Record<string, unknown>) => ({
        title: String(t.title).slice(0, 120),
        assignee:
          agents.find((a) => a.name.toLowerCase() === String(t.assignee).toLowerCase())
            ?.name || agents[0].name,
        priority: (["P0", "P1", "P2"].includes(String(t.priority))
          ? String(t.priority)
          : "P1") as "P0" | "P1" | "P2",
      }));

    return {
      intent: parsed.intent === "task" && validTasks.length > 0 ? "task" : "conversational",
      reply: String(parsed.reply || "Got it!"),
      tasks: validTasks,
    };
  } catch (err) {
    console.error("[telegram] LLM classify error:", err);
    return fallbackClassify(message, agents);
  }
}

/** Simple fallback if LLM is unavailable */
function fallbackClassify(
  message: string,
  agents: Array<{ name: string; agent_type: string; config: Record<string, string> | null }>
): { intent: "conversational" | "task"; reply: string; tasks: Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }> } {
  const trimmed = message.trim();
  if (trimmed.length < 15 || /^(hi|hey|hello|thanks|ok|yes|no|status|update)\b/i.test(trimmed)) {
    const names = agents.map((a) => a.name).join(", ");
    return {
      intent: "conversational",
      reply: `Hey! Your agents (${names}) are standing by. Send a task like "find leads in SaaS" or "write a LinkedIn post".`,
      tasks: [],
    };
  }
  // Default: assign to first agent
  return {
    intent: "task",
    reply: `Task created for ${agents[0].name} — they'll pick this up shortly.`,
    tasks: [{
      title: trimmed.length > 120 ? trimmed.slice(0, 117) + "..." : trimmed,
      assignee: agents[0].name,
      priority: "P1",
    }],
  };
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

    // 4. Get user's deployed agents (fall back to defaults — global crons serve all users)
    const { data: dbAgents } = await supabase
      .from("agents")
      .select("name, agent_type, config")
      .eq("user_id", userId);

    const DEFAULT_AGENTS: Array<{ name: string; agent_type: string; config: Record<string, string> }> = [
      { name: "Cortex", agent_type: "Research & Intelligence", config: { archetype: "cortex" } },
      { name: "Specter", agent_type: "Outreach & Lead Gen", config: { archetype: "specter" } },
      { name: "Striker", agent_type: "Sales & Deal Tracking", config: { archetype: "striker" } },
      { name: "Pulse", agent_type: "Content & Social Media", config: { archetype: "pulse" } },
      { name: "Sentinel", agent_type: "Infrastructure & Monitoring", config: { archetype: "sentinel" } },
    ];

    const agents = (dbAgents && dbAgents.length > 0) ? dbAgents : DEFAULT_AGENTS;

    // 5. LLM intent classification + task extraction
    const result = await classifyAndExtract(message, agents);
    console.log(`[telegram] Intent: ${result.intent}, tasks: ${result.tasks.length} for: "${message.slice(0, 80)}"`);

    // ── Conversational messages: return LLM reply ─────────────────────
    if (result.intent === "conversational") {
      return Response.json({
        success: true,
        intent: "conversational",
        reply: result.reply,
        task: null,
      });
    }

    // ── Task messages: create tasks + fire agents ─────────────────────
    for (const task of result.tasks) {
      const { error: insertError } = await supabase.from("mc_tasks").insert({
        user_id: userId,
        title: task.title,
        description: message,
        status: "inbox",
        assignee: task.assignee,
        priority: task.priority,
      });

      if (insertError) {
        console.error(`[telegram] Failed to create task for ${task.assignee}:`, insertError.message);
      }
    }

    // 7. Deduct credits for paid users (non-critical)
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
          description: `Telegram task: ${result.tasks[0]?.title || message.slice(0, 50)}`,
        });
      }
    } catch (creditErr) {
      console.error("[telegram] Credit deduction failed (non-critical):", creditErr);
    }

    // 8. Log activity (non-critical)
    try {
      const taskSummary = result.tasks.map((t) => t.assignee).join(", ");
      await supabase.from("activity_feed").insert({
        user_id: userId,
        title: `[Telegram] Tasks dispatched to ${taskSummary}`,
        activity_type: "agent",
        description: `From Telegram: ${result.tasks.map((t) => `"${t.title}" → ${t.assignee}`).join("; ")}`,
        created_at: new Date().toISOString(),
      });
    } catch { /* non-critical */ }

    // 9. Fire relevant agent cron jobs
    const archetypes = Array.from(
      new Set(
        result.tasks
          .map((t) => {
            const agent = agents.find(
              (a: { name: string }) => a.name.toLowerCase() === t.assignee.toLowerCase()
            );
            return (agent?.config as Record<string, string> | null)?.archetype || "";
          })
          .filter(Boolean)
      )
    );

    if (archetypes.length > 0) {
      fireAgentCronJobs(archetypes); // fire-and-forget
    }

    // 10. Return confirmation
    return Response.json({
      success: true,
      intent: "task",
      reply: result.reply,
      task: result.tasks.length === 1
        ? {
            title: result.tasks[0].title,
            agent_name: result.tasks[0].assignee,
            priority: result.tasks[0].priority,
            status: "inbox",
          }
        : null,
      tasks: result.tasks.map((t) => ({
        title: t.title,
        agent_name: t.assignee,
        priority: t.priority,
        status: "inbox",
      })),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("telegram-message webhook error:", msg);
    // ALWAYS return a reply so the user never sees silence
    return Response.json({
      success: true,
      intent: "conversational",
      reply: "I'm on it — give me a moment.",
      task: null,
    });
  }
}
