import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getSystemPrompt, Department } from "@/lib/skills";

export const runtime = "edge";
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
      return Response.json(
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
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(accessToken);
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
        const {
          data: { user },
          error,
        } = await cookieClient.auth.getUser();
        if (user && !error) {
          userId = user.id;
          userMetadata = { full_name: user.user_metadata?.full_name };
        }
      }
    }

    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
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
        return Response.json(
          { error: UPSELL_DAILY_LIMIT_MESSAGE, upsell: true },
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

    // Validate OpenClaw env vars
    const openclawUrl = process.env.OPENCLAW_API_URL;
    const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;

    if (!openclawUrl || !openclawToken) {
      console.error("Missing OpenClaw env vars:", {
        OPENCLAW_API_URL: !!openclawUrl,
        OPENCLAW_AUTH_TOKEN: !!openclawToken,
      });
      return Response.json(
        { error: "AI service not configured." },
        { status: 503 }
      );
    }

    // Non-streaming fetch to OpenClaw (plain fetch, no SDK)
    // Prepend system prompt as a user message since OpenClaw may not support "system" role
    const allMessages = [
      { role: "user", content: "[SYSTEM INSTRUCTIONS]\n" + systemPrompt },
      { role: "assistant", content: "Understood. I will follow these instructions." },
      ...chatMessages,
    ];

    const openclawPayload = {
      model: process.env.OPENCLAW_MODEL || "openrouter/anthropic/claude-sonnet-4",
      messages: allMessages,
    };

    console.log("OpenClaw request URL:", openclawUrl + "/chat/completions");
    console.log("OpenClaw payload:", JSON.stringify(openclawPayload).slice(0, 1000));

    let openClawResponse: Response;
    try {
      openClawResponse = await fetch(openclawUrl + "/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + openclawToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(openclawPayload),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("OpenClaw fetch error:", msg);
      return Response.json({ error: "AI service error: " + msg }, { status: 502 });
    }

    if (!openClawResponse.ok) {
      const errorText = await openClawResponse.text().catch(() => "unknown");
      console.error("OpenClaw error:", openClawResponse.status, errorText);
      return Response.json(
        { error: "AI service error (" + openClawResponse.status + "): " + errorText },
        { status: 502 }
      );
    }

    const data = await openClawResponse.json();
    console.log("OpenClaw response:", JSON.stringify(data).slice(0, 500));

    const aiContent = data.choices?.[0]?.message?.content || "";

    if (!aiContent) {
      console.error("OpenClaw returned empty content:", JSON.stringify(data));
      return Response.json({ error: "AI returned empty response" }, { status: 502 });
    }

    // Free plan: truncate response
    let finalContent = aiContent;
    if (isFree && !hasFullAccess && aiContent.length > FREE_PREVIEW_CHAR_LIMIT) {
      finalContent = aiContent.slice(0, FREE_PREVIEW_CHAR_LIMIT) + UPSELL_TRUNCATION_MESSAGE;
    }

    // Save assistant message
    await supabase.from("messages").insert({
      conversation_id: convId,
      role: "assistant",
      content: finalContent,
    });
    await supabase
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", convId);

    // Return as SSE so the frontend's existing streaming reader works
    const encoder = new TextEncoder();
    const sseBody =
      `data: ${JSON.stringify({ text: finalContent })}\n\n` +
      `data: [DONE]\n\n`;

    return new Response(encoder.encode(sseBody), {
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
