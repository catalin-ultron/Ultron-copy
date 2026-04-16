-- Email suppression list + category tagging on email_sends.
--
-- suppressions govern whether a user receives marketing emails. Transactional
-- categories bypass suppression (receipts, agreements, share OTPs, invoices).
--
-- email_sends.category supersedes the tag-based inference we used previously —
-- it's a single column we filter on for reporting and gating, indexed for speed.

-- ── email_suppressions ───────────────────────────────────────────────────
create table if not exists public.email_suppressions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  -- "marketing" suppresses drip + lifecycle + digest.
  -- "all" suppresses everything except hard-required transactional.
  category   text not null check (category in ('marketing', 'all')),
  source     text not null default 'user_unsubscribe' check (source in (
    'user_unsubscribe', 'bounce', 'spam_complaint', 'manual', 'inactive'
  )),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_email_suppressions_user_cat
  on public.email_suppressions (user_id, category);

alter table public.email_suppressions enable row level security;

drop policy if exists "Users view own suppressions" on public.email_suppressions;
create policy "Users view own suppressions" on public.email_suppressions
  for select using (auth.uid() = user_id);

drop policy if exists "Service role full access suppressions" on public.email_suppressions;
create policy "Service role full access suppressions" on public.email_suppressions
  for all using (true) with check (true);

-- ── email_sends.category ─────────────────────────────────────────────────
alter table public.email_sends
  add column if not exists category text;

create index if not exists idx_email_sends_category
  on public.email_sends (user_id, category, created_at desc)
  where category is not null;

comment on column public.email_sends.category is
  'transactional | marketing | test — drives retention and suppression gates';
comment on table public.email_suppressions is
  'Per-user opt-out list. Marketing sends must filter through this table.';

notify pgrst, 'reload schema';
