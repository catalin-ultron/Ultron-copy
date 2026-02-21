-- ============================================================
-- MISSION CONTROL — FULL MIGRATION
-- Run this ONCE in Supabase SQL Editor (Dashboard → SQL Editor)
-- ============================================================

-- ============================================================
-- PART 1: MC Core Tables (tasks, actions, build queue, metrics)
-- ============================================================

create table if not exists public.mc_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'inbox'
    check (status in ('inbox', 'in_progress', 'review', 'done', 'blocked')),
  assignee text,
  priority text not null default 'P1'
    check (priority in ('P0', 'P1', 'P2')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mc_tasks_user_status on public.mc_tasks (user_id, status);
create index if not exists idx_mc_tasks_user_priority on public.mc_tasks (user_id, priority);
alter table public.mc_tasks enable row level security;
drop policy if exists "Users can manage own tasks" on public.mc_tasks;
create policy "Users can manage own tasks" on public.mc_tasks
  for all using (auth.uid() = user_id);

-- Action Logs (agent action tracking with prediction verification)
create table if not exists public.mc_action_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  agent text not null,
  action text not null,
  prediction text,
  category text not null default 'other'
    check (category in ('outreach', 'content', 'code', 'research', 'other')),
  status text not null default 'pending'
    check (status in ('pending', 'success', 'failure', 'partial', 'unknown')),
  outcome text,
  lessons_learned text,
  verified_at timestamptz,
  auto_verify jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_mc_action_logs_user on public.mc_action_logs (user_id, created_at desc);
create index if not exists idx_mc_action_logs_status on public.mc_action_logs (user_id, status);
create index if not exists idx_mc_action_logs_agent on public.mc_action_logs (user_id, agent);
create index if not exists idx_mc_action_logs_category on public.mc_action_logs (user_id, category);
alter table public.mc_action_logs enable row level security;
drop policy if exists "Users can manage own action logs" on public.mc_action_logs;
create policy "Users can manage own action logs" on public.mc_action_logs
  for all using (auth.uid() = user_id);

-- Build Queue Items
create table if not exists public.mc_build_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id text not null,
  title text not null,
  description text not null default '',
  priority text not null default 'P1'
    check (priority in ('P0', 'P1', 'P2')),
  status text not null default 'queued'
    check (status in ('queued', 'in_progress', 'shipped')),
  sort_order integer not null default 0,
  source_section text,
  priority_overridden boolean not null default false,
  status_overridden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_mc_build_queue_source on public.mc_build_queue (user_id, source_id);
create index if not exists idx_mc_build_queue_user_status on public.mc_build_queue (user_id, status);
alter table public.mc_build_queue enable row level security;
drop policy if exists "Users can manage own build queue" on public.mc_build_queue;
create policy "Users can manage own build queue" on public.mc_build_queue
  for all using (auth.uid() = user_id);

-- Metrics (key-value operational metrics)
create table if not exists public.mc_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value numeric not null default 0,
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_mc_metrics_user_key on public.mc_metrics (user_id, key);
alter table public.mc_metrics enable row level security;
drop policy if exists "Users can manage own metrics" on public.mc_metrics;
create policy "Users can manage own metrics" on public.mc_metrics
  for all using (auth.uid() = user_id);

-- ============================================================
-- PART 2: Leads Table (CRM)
-- ============================================================

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,

  -- Core lead info
  name text not null,
  email text,
  title text,
  company text,
  company_domain text,
  linkedin_url text,
  company_size text,
  industry text,
  location text,

  -- Lead scoring and tracking
  score numeric not null default 0,
  status text not null default 'new',
  source text not null,

  -- Outreach data
  research_summary text,
  enrichment_data jsonb not null default '{}'::jsonb,
  outreach_history jsonb not null default '[]'::jsonb,
  notes text,

  -- Timestamps
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_user_id on public.leads (user_id);
create index if not exists idx_leads_user_status on public.leads (user_id, status);
create index if not exists idx_leads_user_score on public.leads (user_id, score desc);
create index if not exists idx_leads_created_at on public.leads (user_id, created_at desc);

alter table public.leads enable row level security;
drop policy if exists "Users can manage own leads" on public.leads;
create policy "Users can manage own leads" on public.leads
  for all using (auth.uid() = user_id);

-- ============================================================
-- PART 3: MC Revenue Table (Stripe sync)
-- ============================================================

create table if not exists public.mc_revenue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  stripe_payment_id text,
  amount integer not null default 0,
  currency text not null default 'usd',
  status text not null default 'succeeded',
  customer_id text,
  description text,
  product text,
  source text,
  charge_date timestamptz,
  date text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_mc_revenue_stripe_id on public.mc_revenue (user_id, stripe_payment_id)
  where stripe_payment_id is not null;
create index if not exists idx_mc_revenue_user_date on public.mc_revenue (user_id, charge_date desc);
alter table public.mc_revenue enable row level security;
drop policy if exists "Users can manage own revenue" on public.mc_revenue;
create policy "Users can manage own revenue" on public.mc_revenue
  for all using (auth.uid() = user_id);

-- ============================================================
-- PART 3: Ops Kernel Tables (autonomous workflow engine)
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.ops_policy (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.ops_proposals (
  id uuid primary key default gen_random_uuid(),
  trigger text not null,
  agent text not null default 'ops_kernel',
  title text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  risk_level text not null default 'low'
    check (risk_level in ('low', 'medium', 'high')),
  payload jsonb not null default '{}'::jsonb,
  reason_rejected text,
  created_at timestamptz not null default now()
);

create table if not exists public.ops_missions (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.ops_proposals(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed')),
  created_by text not null default 'ops_kernel',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create table if not exists public.ops_steps (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.ops_missions(id) on delete cascade,
  proposal_id uuid references public.ops_proposals(id) on delete set null,
  kind text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create table if not exists public.ops_events (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid references public.ops_missions(id) on delete set null,
  step_id uuid references public.ops_steps(id) on delete set null,
  proposal_id uuid references public.ops_proposals(id) on delete set null,
  agent text not null default 'ops_kernel',
  kind text not null,
  title text not null,
  summary text not null default '',
  tags text[] not null default '{}'::text[],
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_ops_missions_proposal on public.ops_missions (proposal_id);
create index if not exists idx_ops_proposals_created_at on public.ops_proposals (created_at desc);
create index if not exists idx_ops_proposals_status_created_at on public.ops_proposals (status, created_at desc);
create index if not exists idx_ops_proposals_trigger_created_at on public.ops_proposals (trigger, created_at desc);
create index if not exists idx_ops_missions_status_created_at on public.ops_missions (status, created_at desc);
create index if not exists idx_ops_steps_status_created_at on public.ops_steps (status, created_at asc);
create index if not exists idx_ops_steps_kind_created_at on public.ops_steps (kind, created_at desc);
create index if not exists idx_ops_steps_mission_id on public.ops_steps (mission_id);
create index if not exists idx_ops_steps_started_at_running on public.ops_steps (started_at) where status = 'running';
create index if not exists idx_ops_events_created_at on public.ops_events (created_at desc);
create index if not exists idx_ops_events_kind_created_at on public.ops_events (kind, created_at desc);

-- ============================================================
-- PART 4: Agent Shared Memory (pgvector semantic search)
-- ============================================================

create extension if not exists vector;

create table if not exists public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  agent text not null,
  text text not null,
  embedding vector(1536),
  tags text[] default '{}',
  metadata jsonb default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_memories_agent on public.agent_memories (agent);
create index if not exists idx_agent_memories_created_at on public.agent_memories (created_at desc);
create index if not exists idx_agent_memories_tags on public.agent_memories using gin (tags);

comment on table public.agent_memories is 'Shared semantic memory across all agents';

-- Vector similarity search RPC
create or replace function search_agent_memories(
  query_embedding vector(1536),
  match_threshold float default 0.5,
  match_count int default 10,
  filter_agent text default null,
  filter_tags text[] default null
)
returns table (
  id uuid,
  agent text,
  text text,
  tags text[],
  metadata jsonb,
  created_at timestamptz,
  similarity float
)
language sql stable
as $$
  select
    am.id,
    am.agent,
    am.text,
    am.tags,
    am.metadata,
    am.created_at,
    1 - (am.embedding <=> query_embedding) as similarity
  from agent_memories am
  where
    1 - (am.embedding <=> query_embedding) > match_threshold
    and (filter_agent is null or am.agent = filter_agent)
    and (filter_tags is null or am.tags && filter_tags)
  order by am.embedding <=> query_embedding
  limit match_count;
$$;

-- ============================================================
-- PART 5: Enable realtime for MC tables
-- ============================================================

alter publication supabase_realtime add table public.mc_tasks;
alter publication supabase_realtime add table public.mc_action_logs;
alter publication supabase_realtime add table public.mc_build_queue;
alter publication supabase_realtime add table public.mc_metrics;
alter publication supabase_realtime add table public.mc_revenue;

-- ============================================================
-- PART 6: Service role policies for API routes
-- These allow the service_role key (used by API routes) to
-- bypass RLS when inserting on behalf of users
-- ============================================================

-- mc_tasks: service role can insert/update for any user
drop policy if exists "Service role full access mc_tasks" on public.mc_tasks;
create policy "Service role full access mc_tasks" on public.mc_tasks
  for all using (true) with check (true);

drop policy if exists "Service role full access mc_action_logs" on public.mc_action_logs;
create policy "Service role full access mc_action_logs" on public.mc_action_logs
  for all using (true) with check (true);

drop policy if exists "Service role full access mc_build_queue" on public.mc_build_queue;
create policy "Service role full access mc_build_queue" on public.mc_build_queue
  for all using (true) with check (true);

drop policy if exists "Service role full access mc_metrics" on public.mc_metrics;
create policy "Service role full access mc_metrics" on public.mc_metrics
  for all using (true) with check (true);

drop policy if exists "Service role full access mc_revenue" on public.mc_revenue;
create policy "Service role full access mc_revenue" on public.mc_revenue
  for all using (true) with check (true);

drop policy if exists "Service role full access leads" on public.leads;
create policy "Service role full access leads" on public.leads
  for all using (true) with check (true);

-- Reload PostgREST schema cache
notify pgrst, 'reload schema';

-- ============================================================
-- DONE. You can now use Mission Control.
-- ============================================================
