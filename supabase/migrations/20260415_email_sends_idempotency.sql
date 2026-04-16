-- Add idempotency_key to email_sends so the gmail_send_email tool can dedupe
-- retries within a short window. Key = sha256(user_id|to|subject|body).
--
-- Without this, a chat-loop retry (or a model that re-plans after a soft
-- error) sends the same email twice. The v2 chat route already wraps tool
-- execution in a way that avoids most retries, but this is defense in depth:
-- the tool refuses to re-send the exact same message within 5 minutes.
--
-- Safe to run multiple times — column is added conditionally and the partial
-- index only covers non-null keys.

alter table public.email_sends
  add column if not exists idempotency_key text;

-- Partial index so dedupe lookups are fast without bloating the index for
-- rows that never set a key (e.g. webhook-created rows).
create index if not exists idx_email_sends_idempotency
  on public.email_sends (user_id, idempotency_key, created_at desc)
  where idempotency_key is not null;
