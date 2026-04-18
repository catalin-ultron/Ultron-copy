create table if not exists public.investor_commitments (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  full_name             text not null,
  email                 text not null,
  amount_usd            integer not null,
  is_standard_tier      boolean not null default false,
  status                text not null default 'pending'
                          check (status in ('pending', 'paid', 'failed', 'refunded')),
  stripe_session_id     text,
  stripe_payment_intent text,
  paid_at               timestamptz
);

alter table public.investor_commitments enable row level security;

-- Service role (API routes) has full access via bypassing RLS.
-- No public policies needed — this table is write-only via the checkout API.
