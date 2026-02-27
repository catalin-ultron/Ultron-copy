/**
 * SECURITY FIX: Returns the RLS migration SQL to apply in Supabase dashboard.
 *
 * Usage:
 *   curl https://app.51ultron.com/api/ops/fix-chat-rls \
 *     -H "x-webhook-secret: <WEBHOOK_SECRET>"
 *
 * Copy the sql field from the response and paste it into:
 *   Supabase Dashboard → SQL Editor → New query → Run
 */

const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RLS_SQL = `
-- CRITICAL SECURITY FIX: RLS for conversations and messages tables
-- Paste this into Supabase Dashboard → SQL Editor and run it.

-- conversations: only the owning user can see/modify their conversations
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own conversations" ON public.conversations;
CREATE POLICY "Users can manage own conversations" ON public.conversations
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Service role full access conversations" ON public.conversations;
CREATE POLICY "Service role full access conversations" ON public.conversations
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- messages: a user can only see messages in conversations they own
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own messages" ON public.messages;
CREATE POLICY "Users can manage own messages" ON public.messages
  FOR ALL
  USING (
    conversation_id IN (
      SELECT id FROM public.conversations WHERE user_id = auth.uid()
    )
  )
  WITH CHECK (
    conversation_id IN (
      SELECT id FROM public.conversations WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Service role full access messages" ON public.messages;
CREATE POLICY "Service role full access messages" ON public.messages
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);
`.trim();

export async function GET(req: Request) {
  if (req.headers.get("x-webhook-secret") !== webhookSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({
    instructions: "Paste the sql field into Supabase Dashboard → SQL Editor → Run",
    sql: RLS_SQL,
  });
}
