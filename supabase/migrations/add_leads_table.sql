-- Add leads table (CRM) for Mission Control
-- Run this in Supabase SQL Editor if you already ran mission_control_full.sql
-- before the leads table was added.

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

drop policy if exists "Service role full access leads" on public.leads;
create policy "Service role full access leads" on public.leads
  for all using (true) with check (true);

-- If the table already exists but is missing defaults, fix the columns:
alter table public.leads alter column score set default 0;
alter table public.leads alter column status set default 'new';
alter table public.leads alter column enrichment_data set default '{}'::jsonb;
alter table public.leads alter column outreach_history set default '[]'::jsonb;

notify pgrst, 'reload schema';
