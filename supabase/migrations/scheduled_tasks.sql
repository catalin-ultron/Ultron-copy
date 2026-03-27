-- Scheduled Tasks table
-- Used by /api/scheduled-tasks and /api/cron/run-scheduled

CREATE TABLE IF NOT EXISTS scheduled_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  prompt TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'general',
  frequency TEXT NOT NULL DEFAULT 'daily', -- hourly, daily, weekly, monthly
  time TEXT NOT NULL DEFAULT '09:00',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  day_of_week INTEGER, -- 0=Sun, 1=Mon, etc (for weekly)
  enabled BOOLEAN NOT NULL DEFAULT true,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  last_result TEXT,
  run_count INTEGER NOT NULL DEFAULT 0,
  integrations TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_user ON scheduled_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_next_run ON scheduled_tasks(enabled, next_run_at);

ALTER TABLE scheduled_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY scheduled_tasks_select ON scheduled_tasks FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY scheduled_tasks_insert ON scheduled_tasks FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY scheduled_tasks_update ON scheduled_tasks FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY scheduled_tasks_delete ON scheduled_tasks FOR DELETE USING (auth.uid() = user_id);
