-- CRM Sequences & Enrollments
-- Used by /api/cron/sequences and crm_email_sequences chat tool

-- ── Sequences (email sequence templates) ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS crm_sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- steps: [{ order, type: "email"|"wait", subject, body, delay_days, send_via, attachments }]
  status TEXT NOT NULL DEFAULT 'draft', -- draft, active, paused, archived
  enrolled_count INTEGER NOT NULL DEFAULT 0,
  reply_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crm_sequences_user ON crm_sequences(user_id);

ALTER TABLE crm_sequences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_sequences_user ON crm_sequences;
CREATE POLICY crm_sequences_user ON crm_sequences FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS crm_sequences_service ON crm_sequences;
CREATE POLICY crm_sequences_service ON crm_sequences FOR ALL USING (true) WITH CHECK (true);

-- ── Enrollments (leads enrolled in sequences) ────────────────────────────────

CREATE TABLE IF NOT EXISTS crm_sequence_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sequence_id UUID NOT NULL REFERENCES crm_sequences(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active', -- active, paused, completed, bounced
  current_step INTEGER NOT NULL DEFAULT 0,
  next_send_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(sequence_id, lead_id)
);

CREATE INDEX IF NOT EXISTS idx_crm_enrollments_user ON crm_sequence_enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_crm_enrollments_due ON crm_sequence_enrollments(status, next_send_at)
  WHERE status = 'active';

ALTER TABLE crm_sequence_enrollments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_enrollments_user ON crm_sequence_enrollments;
CREATE POLICY crm_enrollments_user ON crm_sequence_enrollments FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS crm_enrollments_service ON crm_sequence_enrollments;
CREATE POLICY crm_enrollments_service ON crm_sequence_enrollments FOR ALL USING (true) WITH CHECK (true);

-- ── Segments (dynamic lead groups) ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS crm_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  filters JSONB NOT NULL DEFAULT '[]'::jsonb,
  match_type TEXT NOT NULL DEFAULT 'all', -- all, any
  lead_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE crm_segments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_segments_user ON crm_segments;
CREATE POLICY crm_segments_user ON crm_segments FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS crm_segments_service ON crm_segments;
CREATE POLICY crm_segments_service ON crm_segments FOR ALL USING (true) WITH CHECK (true);

-- ── Workflows (automation rules) ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS crm_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- { type: "lead_created"|"lead_score_changed"|"deal_stage_changed"|..., conditions: {} }
  actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- [{ type: "update_lead"|"create_task"|"send_email"|"enroll_sequence"|..., config: {} }]
  is_active BOOLEAN NOT NULL DEFAULT true,
  trigger_count INTEGER NOT NULL DEFAULT 0,
  last_triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE crm_workflows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_workflows_user ON crm_workflows;
CREATE POLICY crm_workflows_user ON crm_workflows FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS crm_workflows_service ON crm_workflows;
CREATE POLICY crm_workflows_service ON crm_workflows FOR ALL USING (true) WITH CHECK (true);

-- ── Activities (lead interaction log) ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS crm_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  type TEXT NOT NULL, -- note, call, email, meeting, status_change, score_change
  title TEXT NOT NULL,
  description TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crm_activities_lead ON crm_activities(lead_id, created_at DESC);

ALTER TABLE crm_activities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_activities_user ON crm_activities;
CREATE POLICY crm_activities_user ON crm_activities FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS crm_activities_service ON crm_activities;
CREATE POLICY crm_activities_service ON crm_activities FOR ALL USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
