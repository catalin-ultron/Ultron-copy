import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

export const runtime = "edge";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export async function GET(req: Request) {
  try {
    // Auth: verify webhook secret
    if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const channel = url.searchParams.get("channel");
    const channelUserId = url.searchParams.get("channel_user_id");

    if (!channel || !channelUserId) {
      return Response.json(
        { error: "channel and channel_user_id query params are required" },
        { status: 400 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Look up user from channel_connections
    const { data: connection } = await supabase
      .from("channel_connections")
      .select("user_id")
      .eq("channel", channel)
      .eq("channel_user_id", channelUserId)
      .eq("status", "connected")
      .single();

    if (!connection) {
      return Response.json({ error: "not_connected" });
    }

    const userId = connection.user_id;

    // Fetch profile, recent messages, integrations, and memory in parallel
    const [profileRes, messagesRes, integrationsRes, memoryRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, business_name, business_description, icp_description, voice_tone, platforms")
        .eq("id", userId)
        .single(),

      // Last 20 messages across all channels for this user
      supabase
        .from("messages")
        .select("role, content, channel, created_at, conversation_id")
        .in(
          "conversation_id",
          // Subquery: all conversation IDs for this user
          (await supabase.from("conversations").select("id").eq("user_id", userId)).data?.map(
            (c) => c.id
          ) || []
        )
        .order("created_at", { ascending: false })
        .limit(20),

      supabase
        .from("integrations")
        .select("provider")
        .eq("user_id", userId)
        .eq("status", "active"),

      supabase
        .from("user_memory")
        .select("key, value")
        .eq("user_id", userId),
    ]);

    // Build memory object as key-value pairs
    const memory: Record<string, string> = {};
    for (const m of memoryRes.data || []) {
      memory[m.key] = m.value;
    }

    // Reverse messages so they're chronological (oldest first)
    const recentMessages = (messagesRes.data || []).reverse().map((m) => ({
      role: m.role,
      content: m.content,
      channel: m.channel,
      created_at: m.created_at,
    }));

    // Build integrations with connection status and credential endpoint info
    const activeProviders = (integrationsRes.data || []).map((i: { provider: string }) => i.provider);
    const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

    return Response.json({
      user_id: userId,
      profile: profileRes.data || {},
      recent_messages: recentMessages,
      integrations: activeProviders,
      integration_details: {
        connected: activeProviders,
        credential_endpoint: `${appBaseUrl}/api/integrations/credentials`,
        usage: "POST with { workspace_code, provider, action, params } to execute integration actions. Never ask for raw API keys — use this endpoint.",
      },
      memory,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Context API error:", msg);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
