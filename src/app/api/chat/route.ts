import { createClient } from "@supabase/supabase-js";
import { getSystemPrompt, Department } from "@/lib/skills";
import { streamChatResponse } from "@/lib/claude";
import { NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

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

    // Get user profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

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

    // Create a tee'd stream - one for the client, one for saving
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

          // Update conversation timestamp
          await supabase
            .from("conversations")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", convId);
        }
      } catch (err) {
        console.error("Failed to save assistant message:", err);
      }
    })();

    const response = new Response(clientStream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Conversation-Id": convId || "",
      },
    });

    return response;
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
