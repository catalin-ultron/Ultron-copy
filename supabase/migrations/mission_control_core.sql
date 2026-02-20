-- Mission Control Core Tables
-- Run this in your Supabase SQL Editor

-- Tasks (Kanban board items)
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

create index idx_mc_tasks_user_status on public.mc_tasks (user_id, status);
create index idx_mc_tasks_user_priority on public.mc_tasks (user_id, priority);
alter table public.mc_tasks enable row level security;
create policy "Users can manage own tasks" on public.mc_tasks
  for all using (auth.uid() = user_id);

-- Action Logs (agent action tracking with verification)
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

create index idx_mc_action_logs_user on public.mc_action_logs (user_id, created_at desc);
create index idx_mc_action_logs_status on public.mc_action_logs (user_id, status);
create index idx_mc_action_logs_agent on public.mc_action_logs (user_id, agent);
create index idx_mc_action_logs_category on public.mc_action_logs (user_id, category);
alter table public.mc_action_logs enable row level security;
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

create unique index idx_mc_build_queue_source on public.mc_build_queue (user_id, source_id);
create index idx_mc_build_queue_user_status on public.mc_build_queue (user_id, status);
alter table public.mc_build_queue enable row level security;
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

create unique index idx_mc_metrics_user_key on public.mc_metrics (user_id, key);
alter table public.mc_metrics enable row level security;
create policy "Users can manage own metrics" on public.mc_metrics
  for all using (auth.uid() = user_id);

-- Notify PostgREST to reload schema cache
notify pgrst, 'reload schema';
