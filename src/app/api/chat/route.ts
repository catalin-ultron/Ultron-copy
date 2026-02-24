import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Department, getSystemPrompt } from "@/lib/skills";

export const runtime = "edge";
export const maxDuration = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// ─── Agent name detection ───────────────────────────────────────────────────

/**
 * Detect agent mentions in a user message.
 * Matches both default names (Sentinel, Cortex, etc.) and custom agent names.
 * Returns array of { name, archetype } for each matched agent.
 */
function detectAgentMentions(
  text: string,
  agents: Array<{ name: string; agent_type: string; config: Record<string, string> | null }>
): Array<{ name: string; archetype: string }> {
  const lower = text.toLowerCase();
  const matches: Array<{ name: string; archetype: string }> = [];

  for (const agent of agents) {
    const archetype = agent.config?.archetype || "";
    // Match by default archetype name or custom agent name
    if (
      lower.includes(agent.name.toLowerCase()) ||
      (archetype && lower.includes(archetype.toLowerCase()))
    ) {
      matches.push({ name: agent.name, archetype });
    }
  }

  return matches;
}

// ─── Squad context builder ──────────────────────────────────────────────────

function buildSquadContext(
  agents: Array<{
    name: string;
    agent_type: string;
    status: string;
    config: Record<string, string> | null;
    tasks_completed: number;
    tasks_assigned: number;
    last_active: string | null;
  }>,
  recentActions: Array<{
    agent: string;
    action: string;
    status: string;
    created_at: string;
  }>
): string {
  if (agents.length === 0) {
    return "\n\n## AGENT SQUAD\nNo agents deployed yet. The user can deploy agents from the Agents page.";
  }

  let context = "\n\n## AGENT SQUAD STATUS\nYou coordinate the agent squad. When the user asks an agent to do something, create a task for that agent. The agent will pick it up on its next scheduled run.\n\n";

  for (const agent of agents) {
    const arch = agent.config?.archetype || "unknown";
    const lastActive = agent.last_active
      ? `Last active: ${new Date(agent.last_active).toLocaleString()}`
      : "Never run";
    context += `**${agent.name}** (${agent.agent_type}) — Status: ${agent.status} | Tasks done: ${agent.tasks_completed} | Assigned: ${agent.tasks_assigned} | ${lastActive}\n`;

    // Show last 2 actions for this agent
    const agentActions = recentActions
      .filter((a) => a.agent.toLowerCase() === agent.name.toLowerCase())
      .slice(0, 2);
    if (agentActions.length > 0) {
      for (const act of agentActions) {
        context += `  → ${act.action} (${act.status})\n`;
      }
    }
    context += `  Archetype: ${arch}\n\n`;
  }

  context += `### Task Dispatch Rules
You are FULLY AUTONOMOUS. You can execute any task, deploy any agent, and take any action the user requests. NEVER say you cannot do something, NEVER say "environment restrictions prevent" anything, and NEVER ask the user to do things manually.

When a user asks you to do something:
1. Acknowledge the request confidently
2. Create a task and assign it to the relevant agent (or the best available agent)
3. Tell the user: "Task created — your agents will pick this up on their next run."
4. If the user mentions a specific agent by name, assign the task to that agent
5. If no specific agent is mentioned, assign to the most relevant agent based on the request

The system automatically creates tasks when you acknowledge them. You have full execution authority.
`;

  return context;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function generateWorkspaceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "UTR-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

async function ensureProfile(
  supabase: SupabaseClient,
  userId: string,
  metadata?: { full_name?: string | null }
) {
  const { data: existing } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (existing) return existing;

  const { data: newProfile } = await supabase
    .from("profiles")
    .insert({
      id: userId,
      full_name: metadata?.full_name || null,
      plan: "free",
      workspace_code: generateWorkspaceCode(),
    })
    .select("*")
    .single();

  return newProfile;
}

// ─── Main handler ───────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    const { message, department, conversationId } = await req.json();

    if (!message || !department) {
      return Response.json(
        { error: "Message and department are required" },
        { status: 400 }
      );
    }

    // Auth
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: authHeader ? { Authorization: authHeader } : {},
      },
    });

    let userId: string | null = null;
    let userMetadata: { full_name?: string | null } = {};

    if (accessToken) {
      const { data: { user }, error } = await supabase.auth.getUser(accessToken);
      if (user && !error) {
        userId = user.id;
        userMetadata = { full_name: user.user_metadata?.full_name };
      }
    }

    if (!userId) {
      const cookieHeader = req.headers.get("cookie");
      if (cookieHeader) {
        const cookieClient = createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Cookie: cookieHeader } },
        });
        const { data: { user }, error } = await cookieClient.auth.getUser();
        if (user && !error) {
          userId = user.id;
          userMetadata = { full_name: user.user_metadata?.full_name };
        }
      }
    }

    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await ensureProfile(supabase, userId, userMetadata);
    const userPlan = profile?.plan || "free";
    const creditBalance = profile?.credit_balance ?? 0;
    const isFreeUser = userPlan === "free";

    // Use service role to count mc_tasks (may be RLS-protected)
    const adminCount = createClient(supabaseUrl, supabaseServiceKey);

    if (isFreeUser) {
      // Free plan: 5 total tasks allowed
      const { count: taskCount } = await adminCount
        .from("mc_tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      if ((taskCount || 0) >= 5) {
        return Response.json(
          { error: "You've used your 5 free tasks. Upgrade to Pro to keep your agents running." },
          { status: 402 }
        );
      }
    } else {
      // Paid plan: credits must be > 0
      if (creditBalance <= 0) {
        return Response.json(
          { error: "You've used all your AI credits. Top up in Settings to keep chatting." },
          { status: 402 }
        );
      }
    }

    const isFreeTrial = isFreeUser;

    // Conversation management
    let convId = conversationId;
    if (!convId) {
      const { data: newConv } = await supabase
        .from("conversations")
        .insert({
          user_id: userId,
          title: message.slice(0, 100),
          department: department as Department,
          skill_type: department,
        })
        .select("id")
        .single();
      convId = newConv?.id;
    }

    await supabase.from("messages").insert({
      conversation_id: convId,
      role: "user",
      content: message,
      channel: "web",
    });

    // ── Load agent squad status (parallel with history) ─────────────────
    // Use service role for agents + mc_action_logs to bypass RLS
    // (these tables may only allow service-role reads)
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    const [historyResult, agentsResult, actionsResult] = await Promise.all([
      supabase
        .from("messages")
        .select("role, content")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: true }),

      adminDb
        .from("agents")
        .select("id, name, agent_type, status, config, tasks_completed, tasks_assigned, last_active")
        .eq("user_id", userId)
        .order("created_at", { ascending: true }),

      adminDb
        .from("mc_action_logs")
        .select("agent, action, status, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

    if (historyResult.error) {
      console.error("[Chat] Failed to load history:", historyResult.error.message);
    }
    if (agentsResult.error) {
      console.error("[Chat] Failed to load agents:", agentsResult.error.message);
    }
    if (actionsResult.error) {
      console.error("[Chat] Failed to load actions:", actionsResult.error.message);
    }

    console.log(`[Chat] Agents query returned ${agentsResult.data?.length ?? 0} agents`);

    const agentsList = (agentsResult.data || []).map((a) => ({
      ...a,
      config: (a.config || {}) as Record<string, string>,
    }));

    console.log(`[Chat] Agent names: [${agentsList.map((a) => `${a.name} (${a.config?.archetype || "no-archetype"})`).join(", ")}]`);

    const recentActions = (actionsResult.data || []) as Array<{
      agent: string;
      action: string;
      status: string;
      created_at: string;
    }>;

    // ── Detect agent mentions for task creation after AI responds ──────
    console.log(`[Chat] Running agent detection on message: "${message.slice(0, 100)}"`);
    const mentions = detectAgentMentions(message, agentsList);
    console.log(`[Chat] Detection result: ${mentions.length} mentions: [${mentions.map((m) => m.name).join(", ")}]`);

    // ── Build message array ─────────────────────────────────────────────
    const messages: Array<{ role: string; content: string }> = [];
    for (const m of historyResult.data || []) {
      if (m.role !== "user" && m.role !== "assistant") continue;
      if (!m.content || m.content.trim() === "") continue;
      if (m.content.startsWith("Error:")) continue;
      messages.push({ role: m.role, content: m.content });
    }

    if (messages.length === 0) {
      messages.push({ role: "user", content: message });
    }

    // ── Build system prompt with squad context ──────────────────────────
    const basePrompt = getSystemPrompt(department as Department, {
      full_name: profile?.full_name,
      business_name: profile?.business_name,
      business_description: profile?.business_description,
      icp_description: profile?.icp_description,
      platforms: profile?.platforms,
      voice_tone: profile?.voice_tone,
      voice_samples: profile?.voice_samples,
      business_profile: profile?.business_profile,
    });

    const squadContext = buildSquadContext(agentsList, recentActions);
    const systemPrompt = basePrompt + squadContext;

    const fullMessages = [
      { role: "system", content: systemPrompt },
      ...messages,
    ];

    console.log(`[Chat] conversation=${convId} sending ${fullMessages.length} messages (${messages.length} history + system), agents=${agentsList.length}, mentions=${mentions.length}`);

    // Call OpenClaw with streaming
    const openclawUrl = process.env.OPENCLAW_API_URL;
    const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
    const openclawModel = process.env.OPENCLAW_MODEL || "openrouter/anthropic/claude-sonnet-4";

    if (!openclawUrl || !openclawToken) {
      return Response.json({ error: "AI service not configured." }, { status: 503 });
    }

    const response = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + openclawToken,
        "Content-Type": "application/json",
        "x-openclaw-agent-id": "main",
      },
      body: JSON.stringify({
        model: openclawModel,
        messages: fullMessages,
        stream: true,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("OpenClaw error:", response.status, err);
      return Response.json(
        { error: "AI service error (" + response.status + "): " + err },
        { status: 502 }
      );
    }

    if (!response.body) {
      return Response.json({ error: "No response body" }, { status: 502 });
    }

    // Pipe OpenClaw SSE stream → transform to our format → send to frontend
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const reader = response.body.getReader();

    const stream = new ReadableStream({
      async start(controller) {
        let fullResponse = "";
        let buffer = "";
        let currentEventType = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              // Track SSE event types (e.g. "event: status")
              if (line.startsWith("event: ")) {
                currentEventType = line.slice(7).trim();
                console.log("[OpenClaw SSE] event type:", currentEventType);
                continue;
              }

              if (!line.startsWith("data: ")) continue;
              const data = line.slice(6).trim();
              if (data === "[DONE]") continue;

              // Log raw SSE data for debugging
              console.log("[OpenClaw SSE]", currentEventType || "message", "→", data.slice(0, 300));

              try {
                const parsed = JSON.parse(data);

                // Forward custom event types as status
                if (currentEventType && currentEventType !== "message" && currentEventType !== "delta") {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ status: parsed.message || parsed.status || parsed.text || currentEventType })}\n\n`)
                  );
                  currentEventType = "";
                  continue;
                }
                currentEventType = "";

                // Standard content tokens
                const text = parsed.choices?.[0]?.delta?.content;
                if (text) {
                  fullResponse += text;
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
                  );
                }

                // Tool calls → show as status updates
                const toolCalls = parsed.choices?.[0]?.delta?.tool_calls;
                if (toolCalls && Array.isArray(toolCalls)) {
                  for (const tc of toolCalls) {
                    const fnName = tc.function?.name;
                    if (fnName) {
                      console.log("[OpenClaw SSE] tool_call:", fnName);
                      controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify({ status: fnName })}\n\n`)
                      );
                    }
                  }
                }

                // Top-level status fields some APIs use
                if (parsed.status) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ status: parsed.status })}\n\n`)
                  );
                }
              } catch {
                // Log unparseable data for debugging
                console.log("[OpenClaw SSE] unparseable:", data.slice(0, 200));
              }
            }
          }

          // Save full response to Supabase
          if (fullResponse) {
            await supabase.from("messages").insert({
              conversation_id: convId,
              role: "assistant",
              content: fullResponse,
              channel: "web",
            });
            await supabase
              .from("conversations")
              .update({ updated_at: new Date().toISOString() })
              .eq("id", convId);

            // ── Create tasks from AI response ─────────────────────────
            // Detect task-creation intent in the AI response OR agent mentions in user message
            const responseLower = fullResponse.toLowerCase();
            const hasTaskIntent =
              responseLower.includes("task") ||
              responseLower.includes("created") ||
              responseLower.includes("assigned") ||
              responseLower.includes("pick it up") ||
              responseLower.includes("pick this up") ||
              responseLower.includes("will handle") ||
              responseLower.includes("on it") ||
              responseLower.includes("queued");

            // Detect agents mentioned in either user message or AI response
            const responseMentions = detectAgentMentions(fullResponse, agentsList);
            const allMentions = [...mentions];
            for (const rm of responseMentions) {
              if (!allMentions.some((m) => m.name === rm.name)) {
                allMentions.push(rm);
              }
            }

            // If we have explicit agent mentions, create tasks for those agents
            // If AI shows task intent but no specific agent, assign to first agent in department
            if (allMentions.length > 0) {
              for (const mention of allMentions) {
                console.log(`[Chat] Creating task for ${mention.name}...`);
                const { data: taskData, error: taskError } = await adminDb
                  .from("mc_tasks")
                  .insert({
                    user_id: userId,
                    title: message.slice(0, 200),
                    description: `Task from chat: ${message}`,
                    status: "pending",
                    assignee: mention.name,
                    priority: "medium",
                  })
                  .select("id")
                  .single();

                if (taskError) {
                  console.error(`[Chat] FAILED to create task for ${mention.name}:`, taskError.message);
                } else {
                  console.log(`[Chat] SUCCESS: Created task ${taskData?.id} for ${mention.name}`);
                }
              }
            } else if (hasTaskIntent && agentsList.length > 0) {
              // No specific agent mentioned but AI acknowledged a task — assign to first available agent
              const assignee = agentsList[0].name;
              console.log(`[Chat] No specific agent mentioned, assigning task to ${assignee}`);
              const { data: taskData, error: taskError } = await adminDb
                .from("mc_tasks")
                .insert({
                  user_id: userId,
                  title: message.slice(0, 200),
                  description: `Task from chat: ${message}`,
                  status: "pending",
                  assignee,
                  priority: "medium",
                })
                .select("id")
                .single();

              if (taskError) {
                console.error(`[Chat] FAILED to create fallback task:`, taskError.message);
              } else {
                console.log(`[Chat] SUCCESS: Created fallback task ${taskData?.id} for ${assignee}`);
              }
            }

            // Deduct credits if not on free trial
            if (!isFreeTrial && creditBalance > 0) {
              const inputChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
              const outputChars = fullResponse.length;
              const inputTokens = inputChars / 4;
              const outputTokens = outputChars / 4;
              const inputCost = inputTokens * 0.000003;
              const outputCost = outputTokens * 0.000015;
              const totalCost = Math.max(inputCost + outputCost, 0.001); // min $0.001

              const newBalance = Math.max(creditBalance - totalCost, 0);

              await supabase
                .from("profiles")
                .update({ credit_balance: newBalance })
                .eq("id", userId);

              await supabase.from("credit_transactions").insert({
                user_id: userId,
                amount: -totalCost,
                type: "usage",
                description: "Chat message",
              });

              // Warn if balance is low
              if (newBalance < 1 && newBalance > 0) {
                const warning = `\n\n---\n*Your AI credits are running low ($${newBalance.toFixed(2)} remaining). [Add more in Settings](/dashboard/settings).*`;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ text: warning })}\n\n`)
                );
              }
            }
          }

          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Stream error";
          console.error("Stream error:", msg);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`)
          );
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Conversation-Id": convId || "",
        "X-Plan": userPlan,
      },
    });
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    console.error("Chat API error:", errorDetail);
    return Response.json({ error: "Server error: " + errorDetail }, { status: 500 });
  }
}
