export const dynamic = 'force-dynamic';

import { createClient } from "@supabase/supabase-js";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const token = authHeader.replace("Bearer ", "");
    const userClient = createClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { conversationId, userMessage, assistantMessage } = await req.json();
    if (!conversationId || !userMessage) {
      return Response.json({ error: "Missing conversationId or userMessage" }, { status: 400 });
    }

    // Verify conversation belongs to user
    const { data: conv } = await supabase
      .from("conversations")
      .select("id, user_id")
      .eq("id", conversationId)
      .eq("user_id", user.id)
      .single();
    if (!conv) return Response.json({ error: "Not found" }, { status: 404 });

    // Generate title using Haiku (fast + cheap)
    const response = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY!,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 30,
        messages: [
          {
            role: "user",
            content: `Generate a short tab title (max 5 words, no quotes) for this conversation:\n\nUser: ${userMessage.slice(0, 300)}${assistantMessage ? `\n\nAssistant: ${assistantMessage.slice(0, 200)}` : ""}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error("[Title API] Anthropic error:", response.status);
      return Response.json({ error: "Title generation failed" }, { status: 500 });
    }

    const result = await response.json();
    const title = (result.content?.[0]?.text || "").trim().replace(/^["']|["']$/g, "").slice(0, 60);

    if (title) {
      await supabase
        .from("conversations")
        .update({ title })
        .eq("id", conversationId);
    }

    // Bill the title generation call (Haiku — small but should be tracked)
    if (result.usage && user.id) {
      try {
        const inputCost = (result.usage.input_tokens || 0) * (0.8 / 1_000_000);
        const outputCost = (result.usage.output_tokens || 0) * (4 / 1_000_000);
        const totalCost = Math.max(inputCost + outputCost, 0.0001);

        // Check if user is on paid plan before deducting
        const { data: profile } = await supabase
          .from("profiles")
          .select("plan, credit_balance")
          .eq("id", user.id)
          .single();

        if (profile && profile.plan !== "free" && (profile.credit_balance || 0) > 0) {
          await supabase.rpc("decrement_credits", { p_user_id: user.id, p_amount: totalCost });
          await supabase.from("credit_transactions").insert({
            user_id: user.id, amount: -totalCost, type: "usage",
            description: "Title generation (Haiku)",
          });
        }
      } catch { /* best-effort billing */ }
    }

    return Response.json({ title });
  } catch (err) {
    console.error("[Title API] Error:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
