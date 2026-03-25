import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

export const runtime = "edge";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export async function POST(req: Request) {
  try {
    // Auth: verify webhook secret
    if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { channel, channel_user_id, user_message, assistant_response, department } =
      await req.json();

    if (!channel || !channel_user_id || !user_message || !assistant_response) {
      return Response.json(
        { error: "channel, channel_user_id, user_message, and assistant_response are required" },
        { status: 400 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Look up user from channel_connections
    const { data: connection } = await supabase
      .from("channel_connections")
      .select("user_id")
      .eq("channel", channel)
      .eq("channel_user_id", channel_user_id)
      .eq("status", "connected")
      .single();

    if (!connection) {
      // User hasn't linked their account yet - silently ignore
      return Response.json({ success: true, skipped: true });
    }

    const userId = connection.user_id;
    const dept = department || "sales";

    // Find or create conversation for this user + department
    const { data: existingConv } = await supabase
      .from("conversations")
      .select("id")
      .eq("user_id", userId)
      .eq("department", dept)
      .order("updated_at", { ascending: false })
      .limit(1)
      .single();

    let convId: string;

    if (existingConv) {
      convId = existingConv.id;
    } else {
      const { data: newConv } = await supabase
        .from("conversations")
        .insert({
          user_id: userId,
          title: user_message.slice(0, 100),
          department: dept,
          skill_type: dept,
        })
        .select("id")
        .single();

      if (!newConv) {
        return Response.json({ error: "Failed to create conversation" }, { status: 500 });
      }
      convId = newConv.id;
    }

    // Save user message
    await supabase.from("messages").insert({
      conversation_id: convId,
      role: "user",
      content: user_message,
      channel,
    });

    // Save assistant response
    await supabase.from("messages").insert({
      conversation_id: convId,
      role: "assistant",
      content: assistant_response,
      channel,
    });

    // Update conversation timestamp
    await supabase
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", convId);

    return Response.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("OpenClaw webhook error:", msg);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
