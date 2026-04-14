-- Email automation primitives (ported from inbox-zero, minimum viable)
--
-- What this gives you:
--   sender_groups           = categorize senders (newsletters, cold_emails, vendors, etc.)
--   sender_group_items      = matching rules (by email / domain / regex)
--   executed_rules          = history log of what automations ran and why
--   scheduled_actions       = pending approval queue + delayed/scheduled executions
--
-- These tables are email-provider agnostic — works with Gmail, Brevo, anything.
-- Consumers (e.g. Gmail webhook handlers, cron jobs) read/write these as needed.

-- ── Sender Groups ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sender_groups (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        text NOT NULL,                -- "Newsletters", "Cold emails", "Vendors", etc.
  description text,
  color       text,                         -- optional hex for UI tagging
  kind        text NOT NULL DEFAULT 'custom' CHECK (kind IN (
    'custom','newsletter','cold_email','receipt','notification','vendor','internal','auto'
  )),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sg_user_idx ON sender_groups(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS sg_user_name_idx ON sender_groups(user_id, lower(name));

CREATE TABLE IF NOT EXISTS sender_group_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id    uuid NOT NULL REFERENCES sender_groups(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  match_type  text NOT NULL CHECK (match_type IN ('email','domain','pattern','subject')),
  value       text NOT NULL,                -- "foo@bar.com" | "bar.com" | regex | subject substring
  exclude     boolean NOT NULL DEFAULT false,  -- if true, this item EXCLUDES the sender
  source      text NOT NULL DEFAULT 'manual' CHECK (source IN (
    'manual','ai','unsubscribe_header','imported','inferred'
  )),
  reason      text,                          -- why this was added (e.g. "AI categorized as newsletter")
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sgi_group_idx ON sender_group_items(group_id);
CREATE INDEX IF NOT EXISTS sgi_user_idx ON sender_group_items(user_id);
CREATE INDEX IF NOT EXISTS sgi_match_idx ON sender_group_items(user_id, match_type, value);
CREATE UNIQUE INDEX IF NOT EXISTS sgi_unique_match ON sender_group_items(group_id, match_type, lower(value));

-- ── Executed Rules / Automation History Log ───────────────────────────────
CREATE TABLE IF NOT EXISTS executed_rules (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- What rule ran
  rule_id          uuid,                    -- optional FK to user-defined rule (none yet, future)
  rule_name        text NOT NULL,           -- snapshot of rule name at execution time
  rule_snapshot    jsonb,                   -- full rule config at execution (audit)
  -- Trigger context
  trigger_type     text NOT NULL CHECK (trigger_type IN (
    'email_received','email_sent','schedule','manual','webhook','ai_classify'
  )),
  subject_kind     text,                    -- 'email' | 'thread' | 'contact' | etc.
  subject_id       text,                    -- provider-specific id (gmail message id, etc.)
  subject_summary  text,                    -- "Email from foo@bar.com: 'Re: Q4 planning'"
  -- Matching metadata (why this rule fired)
  match_metadata   jsonb,                   -- { matched_group_id, matched_conditions, ai_reason }
  -- Actions taken (or queued)
  actions          jsonb NOT NULL,          -- [{type:'archive',...},{type:'label',value:'x'}]
  -- Status
  status           text NOT NULL DEFAULT 'executed' CHECK (status IN (
    'pending_approval','approved','executed','error','skipped','rolled_back'
  )),
  error_message    text,
  executed_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS er_user_idx ON executed_rules(user_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS er_status_idx ON executed_rules(user_id, status);
CREATE INDEX IF NOT EXISTS er_subject_idx ON executed_rules(user_id, subject_kind, subject_id);
CREATE INDEX IF NOT EXISTS er_rule_idx ON executed_rules(rule_id) WHERE rule_id IS NOT NULL;

-- ── Scheduled / Pending Actions Queue ─────────────────────────────────────
-- Dual-purpose: (a) pending approval queue, (b) delayed/scheduled execution
CREATE TABLE IF NOT EXISTS scheduled_actions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- What to do
  action_type     text NOT NULL,            -- 'send_email','archive','label','unsubscribe','delete','custom', etc.
  action_payload  jsonb NOT NULL,           -- provider-specific payload
  -- Context
  source_rule_id         uuid,              -- if spawned by an automation rule
  source_executed_rule_id uuid REFERENCES executed_rules(id) ON DELETE SET NULL,
  subject_kind    text,
  subject_id      text,
  description     text,                     -- "Archive newsletter from Substack"
  -- Timing
  scheduled_for   timestamptz,              -- null = immediate (still needs approval if pending)
  -- Status
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending','approved','executing','executed','cancelled','error'
  )),
  requires_approval boolean NOT NULL DEFAULT false,
  approved_at     timestamptz,
  executed_at     timestamptz,
  error_message   text,
  retries         int NOT NULL DEFAULT 0,
  max_retries     int NOT NULL DEFAULT 3,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sa_user_status_idx ON scheduled_actions(user_id, status);
CREATE INDEX IF NOT EXISTS sa_due_idx ON scheduled_actions(scheduled_for)
  WHERE status IN ('pending','approved') AND scheduled_for IS NOT NULL;
CREATE INDEX IF NOT EXISTS sa_approval_idx ON scheduled_actions(user_id)
  WHERE status = 'pending' AND requires_approval = true;

-- ── Updated_at trigger ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION email_automation_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sender_groups_touch ON sender_groups;
CREATE TRIGGER sender_groups_touch BEFORE UPDATE ON sender_groups
  FOR EACH ROW EXECUTE FUNCTION email_automation_set_updated_at();

DROP TRIGGER IF EXISTS scheduled_actions_touch ON scheduled_actions;
CREATE TRIGGER scheduled_actions_touch BEFORE UPDATE ON scheduled_actions
  FOR EACH ROW EXECUTE FUNCTION email_automation_set_updated_at();

-- ── RLS ──────────────────────────────────────────────────────────────────
ALTER TABLE sender_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE sender_group_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE executed_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheduled_actions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users own sender_groups" ON sender_groups;
CREATE POLICY "Users own sender_groups" ON sender_groups
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users own sender_group_items" ON sender_group_items;
CREATE POLICY "Users own sender_group_items" ON sender_group_items
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users own executed_rules" ON executed_rules;
CREATE POLICY "Users own executed_rules" ON executed_rules
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users own scheduled_actions" ON scheduled_actions;
CREATE POLICY "Users own scheduled_actions" ON scheduled_actions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE sender_groups IS 'Ported from inbox-zero — categorize senders (newsletters, cold, vendors, etc.)';
COMMENT ON TABLE sender_group_items IS 'Match rules (email/domain/pattern/subject) for sender_groups';
COMMENT ON TABLE executed_rules IS 'Audit log of every automation rule execution';
COMMENT ON TABLE scheduled_actions IS 'Queue: pending approvals + scheduled/delayed actions';
