-- Brevo email system tables
-- Run this in Supabase SQL Editor

-- ── brevo_domains: tracks verified sending domains per user ──

create table if not exists public.brevo_domains (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,

  domain text not null,
  brevo_domain_id integer,
  status text not null default 'pending',  -- pending, verified, failed
  dns_records jsonb not null default '[]'::jsonb,
  verified_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_brevo_domains_user_domain
  on public.brevo_domains (user_id, domain);
create index if not exists idx_brevo_domains_user_id
  on public.brevo_domains (user_id);

alter table public.brevo_domains enable row level security;

create policy "Users can manage own brevo domains" on public.brevo_domains
  for all using (auth.uid() = user_id);
create policy "Service role full access brevo domains" on public.brevo_domains
  for all using (true) with check (true);


-- ── email_sends: tracks every email sent through the system ──

create table if not exists public.email_sends (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,

  provider text not null,  -- 'gmail' or 'brevo'
  to_address text not null,
  subject text,
  message_id text,         -- provider's message ID for webhook matching
  status text not null default 'sent',  -- sent, delivered, opened, clicked, bounced, spam, unsubscribed, blocked
  tags text[] not null default '{}',
  event_data jsonb,        -- latest webhook event data

  -- Optional link to lead/deal
  lead_id uuid references public.leads(id) on delete set null,
  deal_id uuid,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_email_sends_user_id
  on public.email_sends (user_id, created_at desc);
create index if not exists idx_email_sends_message_id
  on public.email_sends (message_id);
create index if not exists idx_email_sends_lead_id
  on public.email_sends (lead_id);
create index if not exists idx_email_sends_status
  on public.email_sends (user_id, status);

alter table public.email_sends enable row level security;

create policy "Users can view own email sends" on public.email_sends
  for select using (auth.uid() = user_id);
create policy "Service role full access email sends" on public.email_sends
  for all using (true) with check (true);

-- ── Supabase Storage bucket for canvas exports ──
-- Run this separately if storage buckets can't be created via SQL:
--   Go to Supabase Dashboard → Storage → Create bucket "canvas-exports"
--   Set it to private (not public)
-- Or create via API:
insert into storage.buckets (id, name, public)
values ('canvas-exports', 'canvas-exports', false)
on conflict (id) do nothing;

-- Storage policy: users can upload to their own folder
create policy "Users can upload own canvas exports" on storage.objects
  for insert with check (
    bucket_id = 'canvas-exports'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can read own canvas exports" on storage.objects
  for select using (
    bucket_id = 'canvas-exports'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Service role full access canvas exports" on storage.objects
  for all using (bucket_id = 'canvas-exports') with check (bucket_id = 'canvas-exports');

notify pgrst, 'reload schema';
