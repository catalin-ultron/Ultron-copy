import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getSystemPrompt, Department } from "@/lib/skills";
import { streamChat } from "@/lib/openclaw";
import { NextResponse } from "next/server";

// Allow up to 60s for streaming AI responses (Vercel Pro/Enterprise)
export const maxDuration = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const FREE_PREVIEW_CHAR_LIMIT = 500;
const FREE_DAILY_CONVERSATION_LIMIT = 5;

const UPSELL_TRUNCATION_MESSAGE =
  "\n\n---\n\nUpgrade to Max ($19/mo) to unlock full responses, unlimited conversations, and execution capabilities. [Go to Settings to upgrade](/dashboard/settings)";

const UPSELL_DAILY_LIMIT_MESSAGE =
  "You've reached your daily limit. Upgrade to Max for unlimited access. [Go to Settings to upgrade](/dashboard/settings)";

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

    // Get user from the authorization header (Bearer token)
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

    // Fallback: try cookie-based auth
    if (!userId) {
      const cookieHeader = req.headers.get("cookie");
      if (cookieHeader) {
        const cookieClient = createClient(supabaseUrl, supabaseAnonKey, {
          global: {
            headers: { Cookie: cookieHeader },
          },
        });
        const { data: { user }, error } = await cookieClient.auth.getUser();
        if (user && !error) {
          userId = user.id;
          userMetadata = { full_name: user.user_metadata?.full_name };
        }
      }
    }

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get or create user profile
    const profile = await ensureProfile(supabase, userId, userMetadata);

    const userPlan = profile?.plan || "free";
    const isFree = userPlan === "free";
    const hasFullAccess = userPlan === "max" || userPlan === "custom";

    // Free plan: check daily conversation limit (only when starting a new conversation)
    if (isFree && !conversationId) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const { count } = await supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", todayStart.toISOString());

      if ((count ?? 0) >= FREE_DAILY_CONVERSATION_LIMIT) {
        return NextResponse.json(
          {
            error: UPSELL_DAILY_LIMIT_MESSAGE,
            upsell: true,
          },
          { status: 403 }
        );
      }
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

    // Validate OpenClaw env vars before attempting to stream
    if (!process.env.OPENCLAW_API_URL || !process.env.OPENCLAW_AUTH_TOKEN) {
      console.error("Missing OpenClaw env vars:", {
        OPENCLAW_API_URL: !!process.env.OPENCLAW_API_URL,
        OPENCLAW_AUTH_TOKEN: !!process.env.OPENCLAW_AUTH_TOKEN,
      });
      return NextResponse.json(
        { error: "AI service not configured. OPENCLAW_API_URL and OPENCLAW_AUTH_TOKEN must be set." },
        { status: 503 }
      );
    }

    // Stream response via OpenClaw gateway
    let openClawStream;
    try {
      openClawStream = await streamChat(systemPrompt, chatMessages);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("OpenClaw connection error:", msg);
      return NextResponse.json(
        { error: `AI service error: ${msg}` },
        { status: 502 }
      );
    }

    const encoder = new TextEncoder();

    // Convert OpenAI stream to our SSE format
    const sseStream = new ReadableStream({
      async start(controller) {
        let fullResponse = "";

        try {
          for await (const chunk of openClawStream) {
            const text = chunk.choices?.[0]?.delta?.content;
            if (text) {
              fullResponse += text;

              // Free plan: truncate at ~500 chars and append upsell
              if (isFree && !hasFullAccess && fullResponse.length > FREE_PREVIEW_CHAR_LIMIT) {
                const overshoot = fullResponse.length - FREE_PREVIEW_CHAR_LIMIT;
                const remaining = text.slice(0, text.length - overshoot);
                if (remaining) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ text: remaining })}\n\n`)
                  );
                }
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ text: UPSELL_TRUNCATION_MESSAGE })}\n\n`)
                );

                // Save truncated response
                const savedContent =
                  fullResponse.slice(0, FREE_PREVIEW_CHAR_LIMIT) + UPSELL_TRUNCATION_MESSAGE;
                await supabase.from("messages").insert({
                  conversation_id: convId,
                  role: "assistant",
                  content: savedContent,
                });
                await supabase
                  .from("conversations")
                  .update({ updated_at: new Date().toISOString() })
                  .eq("id", convId);

                controller.enqueue(encoder.encode("data: [DONE]\n\n"));
                controller.close();
                return;
              }

              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
              );
            }
          }

          // Stream complete: save full response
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

          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : "Unknown error";
          console.error("OpenClaw stream error:", errorMessage);
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ error: errorMessage })}\n\n`
            )
          );
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
    });

    return new Response(sseStream, {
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
    return NextResponse.json(
      { error: `Server error: ${errorDetail}` },
      { status: 500 }
    );
  }
}
