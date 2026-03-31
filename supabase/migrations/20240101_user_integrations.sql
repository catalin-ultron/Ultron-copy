-- User integrations table for storing encrypted MCP / API credentials
-- Used by the Complex Execution Engine to inject per-user MCP servers
-- into E2B sandboxes (GitHub, Linear, Stripe, Notion, etc.)

create table if not exists public.user_integrations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  provider    text not null,                -- e.g. 'anthropic', 'github', 'linear', 'stripe', 'notion'
  encrypted_key text not null,              -- AES-encrypted credential blob
  metadata    jsonb default '{}'::jsonb,    -- extra provider-specific config (scopes, org, etc.)
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),

  unique (user_id, provider)
);

-- RLS: users can only manage their own integrations
alter table public.user_integrations enable row level security;

create policy "Users manage own integrations"
  on public.user_integrations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Service role bypass for API routes
create policy "Service role full access"
  on public.user_integrations
  for all
  using (true)
  with check (true);

-- Index for fast lookups by user + provider
create index if not exists idx_user_integrations_user_provider
  on public.user_integrations (user_id, provider);
