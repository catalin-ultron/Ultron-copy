-- Brain <-> Chat integration
--
-- 1. Add content_hash to brain_files so we can dedupe uploads across chat drops.
--    When a user drops the same PDF into two different chats, we reuse the
--    existing brain_files row instead of re-parsing + re-embedding.
-- 2. Add metadata jsonb to messages so we can persist which brain_files were
--    referenced by a given chat turn ({ brain_file_ids: ["uuid", ...] }).

-- ── brain_files: content hash for dedupe ──────────────────────────────────
ALTER TABLE brain_files
  ADD COLUMN IF NOT EXISTS content_hash text;

-- Non-unique because historical rows will not have a hash computed.
-- We enforce uniqueness per user only when hash is present, so new duplicate
-- uploads are caught but legacy rows are left alone.
CREATE UNIQUE INDEX IF NOT EXISTS bf_user_hash_uidx
  ON brain_files (user_id, content_hash)
  WHERE content_hash IS NOT NULL;

COMMENT ON COLUMN brain_files.content_hash IS
  'SHA-256 of raw file bytes. Used to dedupe uploads by content across chat/brain drops.';

-- ── messages: metadata for brain_file references ─────────────────────────
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS metadata jsonb;

COMMENT ON COLUMN messages.metadata IS
  'Per-message metadata. Known keys: brain_file_ids (uuid[]) — brain files attached to this turn.';

CREATE INDEX IF NOT EXISTS messages_brain_files_gin_idx
  ON messages USING gin ((metadata -> 'brain_file_ids'));
