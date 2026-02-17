import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getSystemPrompt, Department } from "@/lib/skills";
import { streamChatResponse } from "@/lib/claude";
import { NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const FREE_PREVIEW_CHAR_LIMIT = 500;
const FREE_ALLOWED_DEPARTMENTS: Department[] = ["creates"];

const UPSELL_MESSAGE =
  "\n\n---\n\n**You've reached the Free plan preview limit.** Upgrade to Pro to unlock full AI responses, all 5 skills (Sales, Creates, Builds), lead tables, campaigns, and agent deployments.\n\n[Upgrade to Pro →](/dashboard/settings)";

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
      return NextResponse.json(
        { error: "Message and department are required" },
        { status: 400 }
      );
    }

    // Get user session from the authorization header or cookie
    const authHeader = req.headers.get("authorization");
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: authHeader ? { Authorization: authHeader } : {},
      },
    });

    const {
      data: { session },
    } = await supabase.auth.getSession();

    // For cookie-based auth, create client with cookies
    const cookieHeader = req.headers.get("cookie");
    let userId: string | null = null;

    if (session?.user) {
      userId = session.user.id;
    } else {
      // Try to get user from cookie-based session
      const cookieClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: {
          headers: cookieHeader ? { Cookie: cookieHeader } : {},
        },
      });
      const { data } = await cookieClient.auth.getSession();
      userId = data.session?.user?.id || null;
    }

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get or create user profile
    const profile = await ensureProfile(supabase, userId, {
      full_name: session?.user?.user_metadata?.full_name,
    });

    const userPlan = profile?.plan || "free";
    const isFree = userPlan === "free";

    // Enforce department access for free users
    if (isFree && !FREE_ALLOWED_DEPARTMENTS.includes(department as Department)) {
      return NextResponse.json(
        {
          error: `The ${department === "sales" ? "Ultron Sales" : "Ultron Builds"} department requires a Pro plan. Upgrade in Settings to unlock all skills.`,
          upsell: true,
        },
        { status: 403 }
      );
    }

    // Get user's API key
    const { data: integration } = await supabase
      .from("integrations")
      .select("api_key_encrypted")
      .eq("user_id", userId)
      .in("provider", ["anthropic", "openrouter"])
      .eq("status", "active")
      .single();

    if (!integration?.api_key_encrypted) {
      return NextResponse.json(
        {
          error:
            "No AI API key configured. Go to Integrations to connect your Claude or OpenRouter API key.",
        },
        { status: 400 }
      );
    }

    // Handle conversation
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

    // Save user message
    await supabase.from("messages").insert({
      conversation_id: convId,
      role: "user",
      content: message,
    });

    // Get conversation history
    const { data: history } = await supabase
      .from("messages")
      .select("role, content")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true })
      .limit(50);

    const chatMessages = (history || []).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    // Build system prompt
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

    // Stream response
    const stream = await streamChatResponse(
      integration.api_key_encrypted,
      systemPrompt,
      chatMessages
    );

    // For free users: truncate the stream after the preview limit
    if (isFree) {
      const encoder = new TextEncoder();
      let charCount = 0;
      let truncated = false;

      const truncatedStream = new ReadableStream({
        async start(controller) {
          const reader = stream.getReader();
          const decoder = new TextDecoder();
          let fullResponse = "";

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              const chunk = decoder.decode(value, { stream: true });
              const lines = chunk.split("\n");

              for (const line of lines) {
                if (line.startsWith("data: ")) {
                  const data = line.slice(6);
                  if (data === "[DONE]") continue;
                  try {
                    const parsed = JSON.parse(data);
                    if (parsed.text) {
                      fullResponse += parsed.text;
                      charCount += parsed.text.length;

                      if (charCount <= FREE_PREVIEW_CHAR_LIMIT) {
                        controller.enqueue(
                          encoder.encode(`data: ${JSON.stringify({ text: parsed.text })}\n\n`)
                        );
                      } else if (!truncated) {
                        // Send remaining chars up to the limit
                        const overshoot = charCount - FREE_PREVIEW_CHAR_LIMIT;
                        const remaining = parsed.text.slice(0, parsed.text.length - overshoot);
                        if (remaining) {
                          controller.enqueue(
                            encoder.encode(`data: ${JSON.stringify({ text: remaining })}\n\n`)
                          );
                        }
                        // Append upsell message
                        controller.enqueue(
                          encoder.encode(`data: ${JSON.stringify({ text: UPSELL_MESSAGE })}\n\n`)
                        );
                        truncated = true;
                        reader.cancel();
                        break;
                      }
                    }
                    if (parsed.error) {
                      controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify({ error: parsed.error })}\n\n`)
                      );
                    }
                  } catch {
                    // skip
                  }
                }
              }

              if (truncated) break;
            }

            const savedContent = truncated
              ? fullResponse.slice(0, FREE_PREVIEW_CHAR_LIMIT) + UPSELL_MESSAGE
              : fullResponse;

            if (savedContent) {
              await supabase.from("messages").insert({
                conversation_id: convId,
                role: "assistant",
                content: savedContent,
              });
              await supabase
                .from("conversations")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", convId);
            }

            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
          } catch (err) {
            console.error("Free stream error:", err);
            controller.close();
          }
        },
      });

      return new Response(truncatedStream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "X-Conversation-Id": convId || "",
          "X-Plan": "free",
        },
      });
    }

    // Paid users: full streaming
    const [clientStream, saveStream] = stream.tee();

    // Save assistant response in background
    const reader = saveStream.getReader();
    const decoder = new TextDecoder();
    let fullResponse = "";

    (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split("\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;
              try {
                const parsed = JSON.parse(data);
                if (parsed.text) fullResponse += parsed.text;
              } catch {
                // skip
              }
            }
          }
        }

        if (fullResponse) {
          await supabase.from("messages").insert({
            conversation_id: convId,
            role: "assistant",
            content: fullResponse,
          });

          await supabase
            .from("conversations")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", convId);
        }
      } catch (err) {
        console.error("Failed to save assistant message:", err);
      }
    })();

    return new Response(clientStream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Conversation-Id": convId || "",
        "X-Plan": userPlan,
      },
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
