-- Fundraising orchestration jobs tracked by the CF Worker
create table if not exists public.fundraising_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued',
  sources text[] not null default '{}',
  config jsonb not null default '{}'::jsonb,
  leads_pulled int not null default 0,
  leads_scored int not null default 0,
  leads_enrolled int not null default 0,
  webhooks_received int not null default 0,
  sequence_id uuid references public.crm_sequences(id) on delete set null,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists fundraising_jobs_user_id_idx on public.fundraising_jobs(user_id);
create index if not exists fundraising_jobs_status_idx on public.fundraising_jobs(status);
create index if not exists fundraising_jobs_created_at_idx on public.fundraising_jobs(created_at desc);

alter table public.fundraising_jobs enable row level security;

create policy "users read own fundraising jobs"
  on public.fundraising_jobs for select
  using (auth.uid() = user_id);

create policy "users insert own fundraising jobs"
  on public.fundraising_jobs for insert
  with check (auth.uid() = user_id);

create policy "service role full access"
  on public.fundraising_jobs for all
  using (auth.jwt() ->> 'role' = 'service_role')
  with check (auth.jwt() ->> 'role' = 'service_role');
