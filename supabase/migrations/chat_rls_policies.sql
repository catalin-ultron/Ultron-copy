-- ============================================================
-- CRITICAL SECURITY FIX: RLS policies for conversations & messages
-- Users were seeing each other's chat messages (data breach).
-- Root cause: no RLS on these two tables.
-- Apply via: GET /api/ops/fix-chat-rls?secret=<WEBHOOK_SECRET>
-- ============================================================

-- ── conversations table ──────────────────────────────────────────────────────

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own conversations" ON public.conversations;
CREATE POLICY "Users can manage own conversations" ON public.conversations
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Service role full access conversations" ON public.conversations;
CREATE POLICY "Service role full access conversations" ON public.conversations
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ── messages table ───────────────────────────────────────────────────────────
-- Messages are scoped through their parent conversation's user_id.
-- A user can only see messages in conversations they own.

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
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
