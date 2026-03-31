-- user_integrations
-- Stores API keys / OAuth tokens for each user's connected MCP services.
-- One row per user per service.

create table if not exists public.user_integrations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  service       text not null,
  access_token  text not null,
  refresh_token text,
  expires_at    timestamptz,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now(),
  unique(user_id, service)
);

alter table public.user_integrations enable row level security;

create policy "Users manage own integrations"
  on public.user_integrations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists user_integrations_user_id_idx
  on public.user_integrations(user_id);
