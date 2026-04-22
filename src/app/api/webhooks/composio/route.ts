export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { verifyWebhookSignature } from "@/lib/composio";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function toolkitToProvider(slug: string | undefined): string | null {
  if (!slug) return null;
  if (slug === "gmail") return "gmail";
  if (slug === "googlecalendar") return "google_calendar";
  return null;
}

export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-composio-signature") || req.headers.get("X-Composio-Signature");

  if (!verifyWebhookSignature(raw, sig)) {
    console.warn("[Composio Webhook] Invalid signature");
    return new Response("invalid signature", { status: 401 });
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const type = (event.type as string) || (event.event as string) || "";
  const data = (event.data as Record<string, unknown>) || {};
  console.log("[Composio Webhook]", type, Object.keys(data));

  try {
    if (type === "composio.connected_account.expired" || type === "connected_account.expired") {
      const userId = (data.user_id as string) || (data.userId as string);
      const toolkitSlug =
        ((data.toolkit as Record<string, unknown>)?.slug as string) ||
        (data.toolkit_slug as string);
      const provider = toolkitToProvider(toolkitSlug);
      if (!userId || !provider) {
        console.warn("[Composio Webhook] Missing user_id or provider for expiry event");
        return Response.json({ ok: true, handled: false });
      }
      const db = createClient(supabaseUrl, supabaseServiceKey);
      const { data: profile } = await db
        .from("profiles")
        .select("id")
        .eq("workspace_code", userId)
        .single();
      if (!profile) {
        console.warn("[Composio Webhook] No profile for workspace_code:", userId);
        return Response.json({ ok: true, handled: false });
      }
      await db
        .from("integrations")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("user_id", profile.id)
        .eq("provider", provider);
      console.log("[Composio Webhook] Marked expired", { user: profile.id.slice(0, 8), provider });
      return Response.json({ ok: true, handled: true });
    }
  } catch (err) {
    console.error(
      "[Composio Webhook] Handler error:",
      err instanceof Error ? err.message : err
    );
  }

  return Response.json({ ok: true, handled: false });
}
