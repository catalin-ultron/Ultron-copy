-- cron_jobs: maps archetype names to bridge job IDs/names
-- Global table (not per-user) — one row per archetype
CREATE TABLE IF NOT EXISTS cron_jobs (
  archetype TEXT PRIMARY KEY,
  job_id TEXT NOT NULL DEFAULT '',
  job_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
