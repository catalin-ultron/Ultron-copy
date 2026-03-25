/**
 * POST /api/chat/mission-result
 *
 * Callback endpoint for the Hetzner mission system.
 * When a mission completes, the cron bridge POSTs the synthesized
 * result here, and we save it as an assistant message in the conversation.
 *
 * Auth: x-webhook-secret header
 */

import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export async function POST(req: Request) {
  // Auth
  if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { conversation_id, mission_id, content } = await req.json();

  if (!conversation_id || !content) {
    return Response.json(
      { error: "conversation_id and content are required" },
      { status: 400 }
    );
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Save as assistant message in the conversation
  const { error: msgError } = await supabase.from("messages").insert({
    conversation_id,
    role: "assistant",
    content,
    channel: "web",
    metadata: { mission_id, source: "mission" },
  });

  if (msgError) {
    console.error("[mission-result] Failed to save message:", msgError.message);
    return Response.json({ error: msgError.message }, { status: 500 });
  }

  // Update conversation timestamp
  await supabase
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversation_id);

  console.log(
    `[mission-result] Saved mission ${mission_id} result to conversation ${conversation_id} (${content.length} chars)`
  );

  return Response.json({ ok: true });
}
