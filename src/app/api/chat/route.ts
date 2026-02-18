import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Department } from "@/lib/skills";

export const runtime = "edge";
export const maxDuration = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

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

    // Get all conversation IDs for cross-channel history
    const { data: userConvs } = await supabase
      .from("conversations")
      .select("id")
      .eq("user_id", userId);
    const allConvIds = userConvs?.map((c) => c.id) || [];

    // Load current conversation history, cross-channel messages, and memory in parallel
    const [currentHistoryRes, crossChannelRes, memoryRes] = await Promise.all([
      supabase
        .from("messages")
        .select("role, content")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: true })
        .limit(50),
      allConvIds.length > 0
        ? supabase
            .from("messages")
            .select("role, content, channel")
            .in("conversation_id", allConvIds)
            .order("created_at", { ascending: false })
            .limit(20)
        : Promise.resolve({ data: [] as Array<{ role: string; content: string; channel: string | null }> }),
      supabase
        .from("user_memory")
        .select("key, value")
        .eq("user_id", userId),
    ]);

    // Build memory context
    const memoryPairs = (memoryRes.data || [])
      .map((m) => `- ${m.key}: ${m.value}`)
      .join("\n");

    // Build cross-channel summary (oldest first)
    const crossChannelMsgs = (crossChannelRes.data || []).reverse();
    const crossChannelSummary = crossChannelMsgs
      .filter((m) => m.content && m.content.trim() !== "" && !m.content.startsWith("Error:"))
      .map((m) => `[${m.channel || "web"}] ${m.role}: ${m.content.slice(0, 200)}`)
      .join("\n");

    // Build message array for OpenClaw
    const messages: Array<{ role: string; content: string }> = [];

    // Inject user profile + cross-channel context + memory as a preamble
    const contextLines: string[] = [];

    // Profile context
    const name = profile?.full_name || "Unknown";
    const biz = profile?.business_name || "Not specified";
    const icp = profile?.icp_description || "Not specified";
    const voice = profile?.voice_tone || "Professional and clear";
    const plats = profile?.platforms?.join(", ") || "None";
    const bizDesc = profile?.business_description || "";
    contextLines.push(`User is ${name} from ${biz}.${bizDesc ? ` Business: ${bizDesc}.` : ""} ICP: ${icp}. Voice: ${voice}. Platforms: ${plats}.`);

    // Memory
    if (memoryPairs) {
      contextLines.push(`Recent memory:\n${memoryPairs}`);
    }

    // Cross-channel history
    if (crossChannelSummary) {
      contextLines.push(`Recent activity across channels:\n${crossChannelSummary}`);
    }

    messages.push({
      role: "user",
      content: `CONTEXT (do not respond to this): ${contextLines.join("\n\n")} Continue the conversation naturally.`,
    });
    messages.push({
      role: "assistant",
      content: "Understood.",
    });

    // Add current conversation history
    for (const m of currentHistoryRes.data || []) {
      if (m.role !== "user" && m.role !== "assistant") continue;
      if (!m.content || m.content.trim() === "") continue;
      if (m.content.startsWith("Error:")) continue;
      messages.push({ role: m.role, content: m.content });
    }

    if (messages.length === 0) {
      messages.push({ role: "user", content: message });
    }

    // Call OpenClaw with streaming
    const openclawUrl = process.env.OPENCLAW_API_URL;
    const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;

    if (!openclawUrl || !openclawToken) {
      return Response.json({ error: "AI service not configured." }, { status: 503 });
    }

    const response = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + openclawToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openrouter/anthropic/claude-sonnet-4",
        messages: messages,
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
