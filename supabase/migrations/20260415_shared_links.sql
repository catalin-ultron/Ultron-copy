-- Shared links system (ported from papermark, minimum viable)
-- Generic resource-agnostic sharing: files, notes, chats, agreements, deals, etc.

CREATE TABLE IF NOT EXISTS shared_links (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Resource being shared
  resource_type text NOT NULL CHECK (resource_type IN ('file','note','chat','agreement','deal','document','canvas','custom')),
  resource_id   text NOT NULL,                -- not a FK (polymorphic); validate in app layer
  -- URL + naming
  slug          text UNIQUE NOT NULL,
  name          text,                         -- optional friendly label
  -- Access controls
  password_hash text,                         -- bcrypt / sha256+salt
  expires_at    timestamptz,
  email_protected  boolean NOT NULL DEFAULT false,
  email_verified   boolean NOT NULL DEFAULT false,  -- require OTP (vs just-collect)
  allow_list    text[] NOT NULL DEFAULT '{}', -- full emails OR domains like "@acme.com"
  deny_list     text[] NOT NULL DEFAULT '{}',
  allow_download   boolean NOT NULL DEFAULT true,
  -- Features
  enable_notification boolean NOT NULL DEFAULT true,  -- email owner on view
  enable_watermark    boolean NOT NULL DEFAULT false,
  watermark_config    jsonb,                  -- { text, opacity, rotation, tile, position }
  enable_agreement    boolean NOT NULL DEFAULT false,
  agreement_id        uuid,                   -- links into agreements table if set
  -- Limits
  max_views     integer,                      -- null = unlimited
  view_count    integer NOT NULL DEFAULT 0,
  -- Lifecycle
  is_archived   boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sl_user_idx ON shared_links(user_id);
CREATE INDEX IF NOT EXISTS sl_slug_active_idx ON shared_links(slug) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS sl_resource_idx ON shared_links(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS sl_expires_idx ON shared_links(expires_at) WHERE expires_at IS NOT NULL;

-- View log: one row per viewing session
CREATE TABLE IF NOT EXISTS shared_link_views (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id      uuid NOT NULL REFERENCES shared_links(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL,                 -- denormalized (link.user_id) for fast owner queries
  viewer_email text,
  viewer_name  text,
  verified     boolean NOT NULL DEFAULT false,  -- passed OTP/email gate
  ip_hash      text,                          -- hashed IP for GDPR
  user_agent   text,
  country      text,
  city         text,
  referer      text,
  duration_ms  integer,
  downloaded_at timestamptz,
  viewed_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS slv_link_idx ON shared_link_views(link_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS slv_owner_idx ON shared_link_views(user_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS slv_viewer_email_idx ON shared_link_views(link_id, viewer_email);

-- Email verification tokens (for emailProtected links)
CREATE TABLE IF NOT EXISTS shared_link_verifications (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id      uuid NOT NULL REFERENCES shared_links(id) ON DELETE CASCADE,
  email        text NOT NULL,
  code_hash    text NOT NULL,                 -- hashed OTP
  expires_at   timestamptz NOT NULL,
  verified_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS slvr_link_email_idx ON shared_link_verifications(link_id, email);
CREATE INDEX IF NOT EXISTS slvr_cleanup_idx ON shared_link_verifications(expires_at);

-- RLS
ALTER TABLE shared_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_link_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_link_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own shared links" ON shared_links;
CREATE POLICY "Users manage own shared links" ON shared_links
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own share views" ON shared_link_views;
CREATE POLICY "Users read own share views" ON shared_link_views
  FOR SELECT USING (auth.uid() = user_id);

-- Verifications read by service role only — no end-user RLS (admin client writes/reads them)

-- Updated_at trigger
CREATE OR REPLACE FUNCTION shared_links_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS shared_links_touch ON shared_links;
CREATE TRIGGER shared_links_touch
  BEFORE UPDATE ON shared_links
  FOR EACH ROW EXECUTE FUNCTION shared_links_set_updated_at();

COMMENT ON TABLE shared_links IS 'Generic sharing — mint a public URL for any resource (file/note/chat/etc)';
COMMENT ON TABLE shared_link_views IS 'View log per share link (analytics + notifications)';
COMMENT ON TABLE shared_link_verifications IS 'OTP records for email-gated links';
