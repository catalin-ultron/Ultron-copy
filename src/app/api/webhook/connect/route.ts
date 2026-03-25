import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

export const runtime = "edge";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export async function POST(req: Request) {
  try {
    // Auth: verify webhook secret
    if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { workspace_code, channel, channel_user_id, channel_username } = await req.json();

    if (!workspace_code || !channel || !channel_user_id) {
      return Response.json(
        { success: false, message: "workspace_code, channel, and channel_user_id are required" },
        { status: 400 }
      );
    }

    // Service role key bypasses RLS — safe because we authenticate via webhook secret
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    // Look up workspace code in profiles
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("workspace_code", workspace_code)
      .single();

    if (!profile) {
      return Response.json({ success: false, message: "Invalid workspace code" });
    }

    // Check if a connection already exists for this user + channel
    const { data: existing } = await supabase
      .from("channel_connections")
      .select("id")
      .eq("user_id", profile.id)
      .eq("channel", channel)
      .limit(1)
      .maybeSingle();

    const now = new Date().toISOString();

    if (existing) {
      // Update existing connection
      const { error } = await supabase
        .from("channel_connections")
        .update({
          channel_user_id,
          channel_username: channel_username || null,
          status: "connected",
          connected_at: now,
        })
        .eq("id", existing.id);

      if (error) {
        console.error("Update channel_connections error:", error);
        return Response.json(
          { success: false, message: "Failed to connect channel" },
          { status: 500 }
        );
      }
    } else {
      // Insert new connection
      const { error } = await supabase
        .from("channel_connections")
        .insert({
          user_id: profile.id,
          channel,
          channel_user_id,
          channel_username: channel_username || null,
          status: "connected",
          connected_at: now,
        });

      if (error) {
        console.error("Insert channel_connections error:", error);
        return Response.json(
          { success: false, message: "Failed to connect channel" },
          { status: 500 }
        );
      }
    }

    return Response.json({ success: true, message: "Connected" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Connect webhook error:", msg);
    return Response.json({ success: false, message: "Server error" }, { status: 500 });
  }
}
