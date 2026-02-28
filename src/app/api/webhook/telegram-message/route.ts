import { createClient } from "@supabase/supabase-js";
import { ARCHETYPES, fireAgentByName } from "@/lib/cron-config";
import { getContentIntelligence } from "@/lib/content-intelligence";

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
  const msg = message.toLowerCase();
  const trimmed = message.trim();

  // ── GATE 1: Short-message guard — same as web chat ──
  const wordCount = trimmed.split(/\s+/).length;
  const hasActionVerb = /\b(find|research|write|send|create|analyze|check|schedule|draft|build|deploy|search|look|get|make|run|generate|prepare|review|audit|monitor|track|scan|email|post|summarize)\b/i.test(trimmed);

  if (wordCount < 5 && !hasActionVerb) {
    const names = agents.map((a) => a.name).join(", ");
    console.log(`[telegram] skipped — short message (${wordCount} words, no action verb): "${trimmed.slice(0, 60)}"`);
    return {
      intent: "conversational",
      reply: `Hey! Your agents (${names}) are standing by. Tell me what you need — e.g. "find leads in logistics" or "write a LinkedIn post".`,
      tasks: [],
    };
  }

  // ── GATE 2: LLM classifier — classify as task vs chat BEFORE keyword matching ──
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;

  if (openclawUrl && openclawToken) {
    try {
      const classifierAbort = AbortSignal.timeout(5000); // 5s timeout — don't let this block the response
      const classifyRes = await fetch(openclawUrl + "/chat/completions", {
        method: "POST",
        signal: classifierAbort,
        headers: { Authorization: "Bearer " + openclawToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini",
          messages: [
            {
              role: "system",
              content: `Classify this message as either "task" or "chat".
"task" = user wants WORK DONE by AI agents: research something, find leads, write content, send emails, analyze data, create something, build something, generate a report.
"chat" = user is asking a question, checking status, complaining, confirming, greeting, having a conversation, asking about capabilities, or explicitly saying NOT to create a task.

Examples:
"find me 5 companies in Singapore" → task
"research competitors in the logistics space" → task
"write a cold email to John" → task
"find logistics companies and write emails to them" → task
"can you check if you have access?" → chat
"i want you to check not to create a task" → chat
"you haven't created any tasks" → chat
"what happened?" → chat
"done" → chat
"ok thanks" → chat
"are the agents working?" → chat
"how does this work?" → chat
"what can you do?" → chat
"wat else can you do for me?" → chat
"what are your capabilities?" → chat
"tell me more" → chat
"explain that" → chat
"hi" → chat
"hello" → chat
"hey" → chat
"thanks" → chat
"connected" → chat
"yes" → chat
"no" → chat
"ok" → chat

Reply with ONLY the word "task" or "chat". Nothing else.`,
            },
            { role: "user", content: message },
          ],
          temperature: 0,
          max_tokens: 5,
        }),
      });
      if (classifyRes.ok) {
        const classifyData = await classifyRes.json();
        const classification = (classifyData.choices?.[0]?.message?.content || "").trim().toLowerCase();
        console.log(`[telegram] classifier: "${msg.slice(0, 80)}" → ${classification}`);
        if (classification === "chat") {
          const names = agents.map((a) => a.name).join(", ");
          return {
            intent: "conversational",
            reply: `Your agents (${names}) are ready. Just tell me what you need done!`,
            tasks: [],
          };
        }
      }
    } catch (err) {
      console.warn("[telegram] classification failed, proceeding:", err);
    }
  }

  // ── Keyword-based fast dispatch (same logic as chat route) ──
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

  // ── LLM routing for ambiguous messages that passed the classifier ──
  if (!openclawUrl || !openclawToken) {
    return fallbackClassify(message, agents);
  }

  const agentList = agents
    .map((a) => `- ${a.name} (${(a.config as Record<string, string> | null)?.archetype || "general"}): ${ARCHETYPES[(a.config as Record<string, string> | null)?.archetype || ""]?.role || a.agent_type}`)
    .join("\n");

  try {
    const routingAbort = AbortSignal.timeout(8000); // 8s timeout for routing
    const response = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      signal: routingAbort,
      headers: {
        Authorization: "Bearer " + openclawToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You are Ultron on Telegram. Route this task request to the right agent(s).
The message has already been classified as a task. Your job is to assign it.

Available agents:
${agentList}

Return ONLY valid JSON:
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
      console.error("[telegram] LLM routing failed:", response.status);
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
    console.error("[telegram] LLM routing error:", err);
    return fallbackClassify(message, agents);
  }
}

/** Simple fallback if LLM is unavailable — conservative: only create task if obvious action verb */
function fallbackClassify(
  message: string,
  agents: Array<{ name: string; agent_type: string; config: Record<string, string> | null }>
): { intent: "conversational" | "task"; reply: string; tasks: Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }> } {
  const trimmed = message.trim();
  const wordCount = trimmed.split(/\s+/).length;
  const hasActionVerb = /\b(find|research|write|send|create|analyze|schedule|draft|build|deploy|search|generate|prepare|review|audit|monitor|track|scan|email|post|summarize)\b/i.test(trimmed);

  if (wordCount < 5 && !hasActionVerb) {
    const names = agents.map((a) => a.name).join(", ");
    return {
      intent: "conversational",
      reply: `Hey! Your agents (${names}) are standing by. Send a task like "find leads in SaaS" or "write a LinkedIn post".`,
      tasks: [],
    };
  }

  if (!hasActionVerb) {
    const names = agents.map((a) => a.name).join(", ");
    return {
      intent: "conversational",
      reply: `Your agents (${names}) are ready. Can you be more specific about what you'd like done?`,
      tasks: [],
    };
  }

  // Has action verb — assign to first agent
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

// ── Telegram reply helper ────────────────────────────────────────────────────

async function sendTelegramMessage(chatId: string, text: string): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    console.warn("[telegram] TELEGRAM_BOT_TOKEN not set — skipping sendMessage");
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    const data = await res.json();
    if (!res.ok) {
      console.error("[telegram] sendMessage failed:", JSON.stringify(data));
    } else {
      console.log("[telegram] sendMessage ok — chat_id:", chatId, "length:", text.length);
    }
  } catch (err) {
    console.error("[telegram] sendMessage error:", err);
  }
}

// ── Handler ─────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  let responseSent = false;
  try {
    // 1. Auth
    console.log("[telegram] step 1: incoming request, checking auth");
    if (req.headers.get("x-webhook-secret") !== webhookSecret) {
      console.warn("[telegram] step 1: UNAUTHORIZED — wrong webhook secret");
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    let channel_user_id: string, message: string;
    try {
      const body = await req.json();
      channel_user_id = body.channel_user_id;
      message = body.message;
    } catch (parseErr) {
      console.error("[telegram] step 1: JSON parse failed:", parseErr instanceof Error ? parseErr.stack : String(parseErr));
      return Response.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
    }

    console.log(`[telegram] step 1: auth OK — channel_user_id=${channel_user_id}, message="${String(message || "").slice(0, 80)}"`);

    if (!channel_user_id || !message) {
      console.warn("[telegram] step 1: missing channel_user_id or message");
      return Response.json(
        { success: false, error: "channel_user_id and message are required" },
        { status: 400 },
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    // 2. Look up paired user
    console.log(`[telegram] step 2: looking up channel_connection for channel_user_id=${channel_user_id}`);
    const { data: connection, error: connErr } = await supabase
      .from("channel_connections")
      .select("user_id")
      .eq("channel", "telegram")
      .eq("channel_user_id", String(channel_user_id))
      .eq("status", "connected")
      .single();

    if (connErr) {
      console.error("[telegram] step 2: DB error looking up connection:", connErr.message, "code:", connErr.code);
    }

    if (!connection) {
      console.warn(`[telegram] step 2: no paired connection found for channel_user_id=${channel_user_id}`);
      await sendTelegramMessage(channel_user_id, "This Telegram account isn't linked to an Ultron workspace yet. Use /start to connect.");
      return Response.json({
        success: false,
        error: "not_paired",
        message: "This Telegram account is not connected to any workspace.",
      });
    }

    const userId = connection.user_id;
    console.log(`[telegram] step 2: found userId=${userId.substring(0, 8)}...`);

    // 3. Get workspace_code + plan info from profile
    console.log(`[telegram] step 3: fetching profile for userId=${userId.substring(0, 8)}...`);
    const { data: profile, error: profileErr } = await supabase
      .from("profiles")
      .select("workspace_code, plan, credit_balance")
      .eq("id", userId)
      .single();

    if (profileErr) {
      console.error("[telegram] step 3: DB error fetching profile:", profileErr.message, "code:", profileErr.code);
    }

    if (!profile?.workspace_code) {
      console.error(`[telegram] step 3: no workspace_code found for userId=${userId.substring(0, 8)}`);
      await sendTelegramMessage(channel_user_id, "Workspace configuration issue. Please reconnect in Settings → Integrations.");
      return Response.json(
        { success: false, error: "Profile or workspace code not found" },
        { status: 404 },
      );
    }

    console.log(`[telegram] step 3: workspace_code=${profile.workspace_code}, plan=${profile.plan}`);

    // 3b. Plan / credit gate
    const plan = (profile.plan as string) || "free";
    const creditBalance = (profile.credit_balance as number) ?? 0;

    console.log(`[telegram] step 4: plan gate — plan=${plan}, creditBalance=${creditBalance}`);
    if (plan === "free") {
      const { count } = await supabase
        .from("mc_tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      if ((count || 0) >= 5) {
        console.log(`[telegram] step 4: free plan limit reached (${count} tasks)`);
        await sendTelegramMessage(channel_user_id, "You've used all 5 free tasks. Upgrade to Pro at https://app.51ultron.com/dashboard/settings to keep your agents running.");
        return Response.json({
          success: false,
          error: "free_limit",
          message: "You've used your 5 free tasks. Upgrade to Pro at https://app.51ultron.com/dashboard/settings to keep your agents running.",
        });
      }
    } else if (creditBalance <= 0) {
      console.log(`[telegram] step 4: no credits remaining (balance=${creditBalance})`);
      await sendTelegramMessage(channel_user_id, "You've run out of AI credits. Top up at https://app.51ultron.com/dashboard/settings to keep chatting.");
      return Response.json({
        success: false,
        error: "no_credits",
        message: "You've used all your AI credits. Top up at https://app.51ultron.com/dashboard/settings to keep your agents running.",
      });
    }

    // 4. Get agents + Google integration context in parallel
    console.log(`[telegram] step 5: fetching agents + integrations for userId=${userId.substring(0, 8)}...`);
    const [
      { data: dbAgents, error: agentsErr },
      { data: googleTokenRow },
      { data: rawIntegrations },
    ] = await Promise.all([
      supabase.from("agents").select("name, agent_type, config").eq("user_id", userId),
      supabase.from("google_tokens").select("google_email").eq("user_id", userId).limit(1).maybeSingle(),
      supabase.from("integrations").select("provider, status").eq("user_id", userId),
    ]);

    if (agentsErr) {
      console.error("[telegram] step 5: DB error fetching agents:", agentsErr.message);
    }

    const googleConnected = !!googleTokenRow;
    const googleEmail = (googleTokenRow as { google_email?: string } | null)?.google_email || null;
    const connectedIntegrations = ((rawIntegrations || []) as Array<{ provider: string; status: string }>).filter(
      (i) => ["active", "connected", "linked"].includes(i.status)
    );

    const DEFAULT_AGENTS: Array<{ name: string; agent_type: string; config: Record<string, string> }> = [
      { name: "Cortex", agent_type: "Research & Intelligence", config: { archetype: "cortex" } },
      { name: "Specter", agent_type: "Outreach & Lead Gen", config: { archetype: "specter" } },
      { name: "Striker", agent_type: "Sales & Deal Tracking", config: { archetype: "striker" } },
      { name: "Pulse", agent_type: "Content & Social Media", config: { archetype: "pulse" } },
      { name: "Sentinel", agent_type: "Infrastructure & Monitoring", config: { archetype: "sentinel" } },
    ];

    const agents = (dbAgents && dbAgents.length > 0) ? dbAgents : DEFAULT_AGENTS;
    console.log(`[telegram] step 5: using ${agents.length} agents (${dbAgents && dbAgents.length > 0 ? "from DB" : "defaults"})`);

    // 5. LLM intent classification + task extraction
    console.log(`[telegram] step 6: classifying message "${message.slice(0, 80)}"`);

    // ── noTask gate: respect "don't create a task" from user ────────────
    const noTaskRequested =
      /\b(don'?t|do\s+not|no)\s+(create|make|add)\s+(a\s+)?task\b/i.test(message) ||
      /\bno\s+task(s)?\b/i.test(message) ||
      /\bwithout\s+(a\s+)?task\b/i.test(message) ||
      /\bjust\s+(write|draft|answer|respond|reply|tell|explain|help)\b/i.test(message);

    let result: { intent: "conversational" | "task"; reply: string; tasks: Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }> };
    if (noTaskRequested) {
      console.log("[telegram] noTask gate — skipping extraction, treating as conversational");
      result = { intent: "conversational", reply: "Got it — no task created.", tasks: [] };
    } else {
      try {
        result = await classifyAndExtract(message, agents);
        console.log(`[telegram] step 6: intent=${result.intent}, tasks=${result.tasks.length} for: "${message.slice(0, 80)}"`);
      } catch (classifyErr) {
        console.error("[telegram] step 6: classifyAndExtract CRASHED:", classifyErr instanceof Error ? classifyErr.stack : String(classifyErr));
        const agentNames = agents.map((a: { name: string }) => a.name).join(", ");
        result = {
          intent: "conversational",
          reply: `Your agents (${agentNames}) are ready. Tell me what you need done!`,
          tasks: [],
        };
      }
    }

    // ── Conversational messages: generate real gpt-4o reply + send via Telegram ─
    if (result.intent === "conversational") {
      const openclawUrl = process.env.OPENCLAW_API_URL;
      const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
      let telegramReply = result.reply;

      if (openclawUrl && openclawToken) {
        try {
          // Content keyword injection (same as web chat route)
          const contentKeywords = /\b(write|draft|post|email|thread|carousel|article|blog|script|caption|hook|linkedin|twitter|instagram|tiktok)\b/i;
          let llmMessage = message;
          if (contentKeywords.test(message)) {
            llmMessage = `[MANDATORY WRITING RULES - VIOLATING ANY = FAILURE]
- ZERO emoji characters. Not one.
- ZERO numbered lists. Write in paragraphs only.
- ZERO hashtags in body. Max 3 at the very end for social posts.
- BANNED WORDS: leverage, landscape, innovative, cutting-edge, game-changing, harness, unlock, navigate, streamline, ecosystem, empower, blueprint, robust, seamless, delve, holistic, utilize, comprehensive.
- BANNED STARTS: "Here's a...", "Great question", "Absolutely", "Sure thing", "Feel free to".
- Voice: short punchy sentences. Founder to founder. Direct. No filler.
- Hook must be first line. Pattern interrupt. No warm-up intros.
- Use the Hook Vault, GAP Strategy, Viral Framework, and Platform Playbook from your system prompt.
- Self-check output against VIRALS scoring before responding.
USER REQUEST: ` + message;
            console.log('[telegram] Content keywords detected — injecting writing rules');
          }

          // Build integration context (same pattern as dashboard chat route)
          let integrationCtx = "";
          if (googleConnected) {
            integrationCtx += `\n\nCONNECTED INTEGRATIONS: Gmail${googleEmail ? ` (${googleEmail})` : ""} and Google Calendar are connected. You have full read/write access to the user's email and calendar.`;
          }
          for (const integ of connectedIntegrations) {
            if (integ.provider === "gmail" || integ.provider === "google_calendar") continue;
            integrationCtx += `\n${integ.provider.charAt(0).toUpperCase() + integ.provider.slice(1)} — connected.`;
          }

          const llmRes = await fetch(openclawUrl + "/chat/completions", {
            method: "POST",
            headers: { Authorization: "Bearer " + openclawToken, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "openai/gpt-4o",
              messages: [
                {
                  role: "system",
                  content: getContentIntelligence() + integrationCtx + "\n\nYou are Ultron operating via Telegram. Be concise — under 300 words unless writing content. No markdown headers (Telegram renders ** but not #). Direct founder voice. No emojis. No numbered lists.",
                },
                { role: "user", content: llmMessage },
              ],
              max_tokens: 800,
              stream: false,
            }),
          });
          if (llmRes.ok) {
            const llmData = await llmRes.json();
            const generated = llmData.choices?.[0]?.message?.content || "";
            if (generated) telegramReply = generated;
          }
        } catch (err) {
          console.error("[telegram] conversational LLM call failed:", err);
        }
      }

      // Send reply back to user via Telegram Bot API
      await sendTelegramMessage(channel_user_id, telegramReply);
      responseSent = true;

      return Response.json({
        success: true,
        intent: "conversational",
        reply: telegramReply,
        task: null,
      });
    }

    // ── Task messages: create tasks + fire agents ─────────────────────
    console.log(`[telegram] step 7: inserting ${result.tasks.length} tasks`);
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
        console.error(`[telegram] step 7: failed to create task for ${task.assignee}:`, insertError.message, "code:", insertError.code);
      } else {
        console.log(`[telegram] step 7: task created — "${task.title}" → ${task.assignee}`);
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

    // 9. Fire each assigned agent immediately by name (fire-and-forget)
    console.log("[telegram] step 8: firing agents by name");
    const firedAgents = new Set<string>();
    for (const task of result.tasks) {
      const agentName = task.assignee;
      if (firedAgents.has(agentName.toLowerCase())) continue;
      firedAgents.add(agentName.toLowerCase());
      console.log('[fire] Firing agent:', agentName, 'from source: telegram');
      fireAgentByName(agentName).catch((err) =>
        console.warn('[fire] fireAgentByName failed for', agentName, ':', err)
      );
    }

    // 10. Send task confirmation back to user via Telegram
    const taskSummaryLines = result.tasks.map((t) => `• ${t.assignee}: ${t.title}`).join("\n");
    const confirmText = `On it.\n\n${taskSummaryLines}\n\nCheck your dashboard for live updates.`;
    await sendTelegramMessage(channel_user_id, confirmText);
    responseSent = true;

    // 11. Return confirmation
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
    // Always log the full stack trace so Vercel logs show exactly where it crashed
    console.error("[telegram] CRASHED — full error:", err instanceof Error ? err.stack : String(err));
    // Only return JSON — don't send another Telegram message if one was already sent
    // (responseSent prevents duplicate "something went wrong" messages to the user)
    if (responseSent) {
      return Response.json({ success: true, intent: "conversational", reply: "", task: null });
    }
    return Response.json({
      success: true,
      intent: "conversational",
      reply: "Your agents are standing by. Send a task like 'find leads in SaaS'.",
      task: null,
    });
  }
}
