import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getSystemPrompt, Department } from "@/lib/skills";
import { streamChat } from "@/lib/openclaw";
import { NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const FREE_PREVIEW_CHAR_LIMIT = 500;
const FREE_ALLOWED_DEPARTMENTS: Department[] = ["creates"];

const UPSELL_MESSAGE =
  "\n\n---\n\n**You've reached the Free plan preview limit.** Upgrade to Pro to unlock full AI responses, all 5 skills (Sales, Creates, Builds), lead tables, campaigns, and agent deployments.\n\n[Upgrade to Pro](/dashboard/settings)";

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

    // Stream response via OpenClaw gateway
    const openClawStream = await streamChat(systemPrompt, chatMessages);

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

              if (isFree && fullResponse.length > FREE_PREVIEW_CHAR_LIMIT) {
                // Truncate: send only up to the limit
                const overshoot = fullResponse.length - FREE_PREVIEW_CHAR_LIMIT;
                const remaining = text.slice(0, text.length - overshoot);
                if (remaining) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ text: remaining })}\n\n`)
                  );
                }
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ text: UPSELL_MESSAGE })}\n\n`)
                );

                // Save truncated response
                const savedContent =
                  fullResponse.slice(0, FREE_PREVIEW_CHAR_LIMIT) + UPSELL_MESSAGE;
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
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
