-- Outreach Pipeline Tables
-- SOURCE → FILTER → RESEARCH → SYNTHESIZE → ACTIVATE

-- ── Pipeline Campaigns ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS outreach_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft, sourcing, researching, ready, active, paused, completed
  icp_criteria JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- { industry, employee_range, revenue_range, tech_stack, geo, keywords, exclusions }
  source_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- { type: "brave"|"apollo"|"manual", query, filters, max_leads }
  sender_context TEXT, -- company pitch / value prop for Gemma outreach gen
  sequence_id UUID REFERENCES crm_sequences(id) ON DELETE SET NULL,
  stats JSONB NOT NULL DEFAULT '{"sourced":0,"filtered":0,"researched":0,"scored":0,"activated":0}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outreach_campaigns_user ON outreach_campaigns(user_id);

ALTER TABLE outreach_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS outreach_campaigns_user ON outreach_campaigns;
CREATE POLICY outreach_campaigns_user ON outreach_campaigns FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS outreach_campaigns_service ON outreach_campaigns;
CREATE POLICY outreach_campaigns_service ON outreach_campaigns FOR ALL USING (true) WITH CHECK (true);

-- ── Pipeline Leads (leads in a campaign pipeline) ───────────────────────────

CREATE TABLE IF NOT EXISTS outreach_pipeline_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES outreach_campaigns(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  -- Raw sourced data (before lead record exists)
  company_name TEXT,
  company_url TEXT,
  contact_name TEXT,
  contact_email TEXT,
  contact_title TEXT,
  contact_linkedin TEXT,
  -- Pipeline stage
  stage TEXT NOT NULL DEFAULT 'sourced', -- sourced, filtered, researching, researched, scored, generating, ready, activated, skipped
  -- Research & scoring
  raw_research JSONB,       -- full Apify actor output
  dossier JSONB,            -- extracted structured dossier (from Gemma)
  score INTEGER,            -- 0-100 lead score
  score_breakdown JSONB,    -- { industry_fit, size_fit, tech_fit, intent_signals }
  tier TEXT,                 -- A, B, C, D
  -- Generated outreach
  outreach_content JSONB,   -- { emails[], linkedin_note, talking_points, objection_handlers }
  -- Tracking
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pipeline_leads_campaign ON outreach_pipeline_leads(campaign_id, stage);
CREATE INDEX IF NOT EXISTS idx_pipeline_leads_user ON outreach_pipeline_leads(user_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_leads_stage ON outreach_pipeline_leads(stage)
  WHERE stage IN ('sourced', 'filtered', 'researched', 'scored');

ALTER TABLE outreach_pipeline_leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pipeline_leads_user ON outreach_pipeline_leads;
CREATE POLICY pipeline_leads_user ON outreach_pipeline_leads FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS pipeline_leads_service ON outreach_pipeline_leads;
CREATE POLICY pipeline_leads_service ON outreach_pipeline_leads FOR ALL USING (true) WITH CHECK (true);

-- ── Pipeline Runs (execution log) ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS outreach_pipeline_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES outreach_campaigns(id) ON DELETE CASCADE,
  phase TEXT NOT NULL, -- source, filter, research, score, extract, generate, activate
  status TEXT NOT NULL DEFAULT 'running', -- running, completed, failed
  input_count INTEGER NOT NULL DEFAULT 0,
  output_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_pipeline_runs_campaign ON outreach_pipeline_runs(campaign_id, started_at DESC);

ALTER TABLE outreach_pipeline_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pipeline_runs_user ON outreach_pipeline_runs;
CREATE POLICY pipeline_runs_user ON outreach_pipeline_runs FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS pipeline_runs_service ON outreach_pipeline_runs;
CREATE POLICY pipeline_runs_service ON outreach_pipeline_runs FOR ALL USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
