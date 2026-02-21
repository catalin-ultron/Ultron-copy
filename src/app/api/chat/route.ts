import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Department, getSystemPrompt } from "@/lib/skills";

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
    const creditBalance = profile?.credit_balance ?? 0;

    // Credit check: count total messages across all conversations for free trial threshold
    const { data: userConvs } = await supabase
      .from("conversations")
      .select("id")
      .eq("user_id", userId);

    let totalUserMessages = 0;
    if (userConvs && userConvs.length > 0) {
      const convIds = userConvs.map((c: { id: string }) => c.id);
      const { count } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .in("conversation_id", convIds)
        .eq("role", "user");
      totalUserMessages = count || 0;
    }

    const isFreeTrial = creditBalance <= 0 && totalUserMessages < 5;
    const needsCredits = creditBalance <= 0 && totalUserMessages >= 5;

    if (needsCredits) {
      return Response.json(
        { error: "You're out of AI credits. Add more in Settings to keep chatting." },
        { status: 402 }
      );
    }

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

    // Load FULL conversation history — this IS the memory.
    // OpenClaw is stateless; it only remembers what we send.
    const { data: history, error: historyError } = await supabase
      .from("messages")
      .select("role, content")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true });

    if (historyError) {
      console.error("[Chat] Failed to load history:", historyError.message);
    }

    // Build message array — every user + assistant message in chronological order
    const messages: Array<{ role: string; content: string }> = [];
    for (const m of history || []) {
      if (m.role !== "user" && m.role !== "assistant") continue;
      if (!m.content || m.content.trim() === "") continue;
      if (m.content.startsWith("Error:")) continue;
      messages.push({ role: m.role, content: m.content });
    }

    // Fallback: if history query failed or returned nothing, at least send current message
    if (messages.length === 0) {
      messages.push({ role: "user", content: message });
    }

    // Build system prompt with Ultron personality + user business context
    const systemPrompt = getSystemPrompt(department as Department, {
      full_name: profile?.full_name,
      business_name: profile?.business_name,
      business_description: profile?.business_description,
      icp_description: profile?.icp_description,
      platforms: profile?.platforms,
      voice_tone: profile?.voice_tone,
      voice_samples: profile?.voice_samples,
      business_profile: profile?.business_profile,
    });

    const fullMessages = [
      { role: "system", content: systemPrompt },
      ...messages,
    ];

    console.log(`[Chat] conversation=${convId} sending ${fullMessages.length} messages to OpenClaw (${messages.length} history + system prompt)`);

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
