-- Social Content Platform Schema
-- Supports: scheduling, multi-platform publishing, analytics, automations

-- ============================================================
-- 1. Social Accounts (connected platforms via OAuth)
-- ============================================================
CREATE TABLE IF NOT EXISTS social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,  -- instagram, linkedin, x, tiktok, facebook, youtube, reddit, pinterest, threads, bluesky, mastodon, discord
  provider_account_id TEXT NOT NULL,
  display_name TEXT,
  username TEXT,
  avatar_url TEXT,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  scopes TEXT[],
  metadata JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',  -- active, expired, revoked, error
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, provider, provider_account_id)
);

-- ============================================================
-- 2. Social Posts (scheduled/published content)
-- ============================================================
CREATE TABLE IF NOT EXISTS social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT,
  body JSONB NOT NULL DEFAULT '{}',  -- Tiptap JSON content
  plain_text TEXT,                     -- plain text fallback for preview
  media_urls TEXT[] DEFAULT '{}',
  platforms TEXT[] NOT NULL DEFAULT '{}',
  platform_variants JSONB DEFAULT '{}',  -- per-platform overrides { "linkedin": { "body": "...", "hashtags": [...] } }
  status TEXT NOT NULL DEFAULT 'draft',  -- draft, scheduled, publishing, published, failed, cancelled
  scheduled_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  publish_results JSONB DEFAULT '{}',  -- per-platform publish IDs and URLs
  tags TEXT[] DEFAULT '{}',
  set_id UUID,  -- grouping posts into sets/campaigns
  repeat_rule JSONB,  -- { "type": "weekly", "days": [1,3,5], "until": "2026-06-01" }
  approval_status TEXT DEFAULT 'approved',  -- approved, pending, rejected (for team workflows)
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 3. Post Analytics (engagement metrics per post per platform)
-- ============================================================
CREATE TABLE IF NOT EXISTS post_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  platform_post_id TEXT,
  impressions INTEGER DEFAULT 0,
  reach INTEGER DEFAULT 0,
  likes INTEGER DEFAULT 0,
  comments INTEGER DEFAULT 0,
  shares INTEGER DEFAULT 0,
  saves INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  engagement_rate NUMERIC(6,4) DEFAULT 0,
  followers_gained INTEGER DEFAULT 0,
  extra_metrics JSONB DEFAULT '{}',  -- platform-specific metrics
  measured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 4. Account Analytics (aggregate platform-level metrics over time)
-- ============================================================
CREATE TABLE IF NOT EXISTS account_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  social_account_id UUID NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  followers INTEGER DEFAULT 0,
  following INTEGER DEFAULT 0,
  posts_count INTEGER DEFAULT 0,
  impressions INTEGER DEFAULT 0,
  engagement INTEGER DEFAULT 0,
  profile_views INTEGER DEFAULT 0,
  extra_metrics JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(social_account_id, date)
);

-- ============================================================
-- 5. Automation Rules (triggers + actions)
-- ============================================================
CREATE TABLE IF NOT EXISTS automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  trigger_type TEXT NOT NULL,  -- post_published, engagement_threshold, schedule, new_follower, keyword_mention
  trigger_config JSONB NOT NULL DEFAULT '{}',  -- { "threshold": 50, "metric": "likes", "platform": "linkedin" }
  action_type TEXT NOT NULL,  -- auto_reply, repost, notify, webhook, create_post
  action_config JSONB NOT NULL DEFAULT '{}',  -- { "message": "Thanks!", "webhook_url": "..." }
  platforms TEXT[] DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_triggered_at TIMESTAMPTZ,
  trigger_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 6. Content Sets / Campaigns (grouping posts)
-- ============================================================
CREATE TABLE IF NOT EXISTS content_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#DA4E24',
  post_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 7. Media Library
-- ============================================================
CREATE TABLE IF NOT EXISTS media_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL,  -- image, video, gif, document
  mime_type TEXT,
  file_size INTEGER,
  width INTEGER,
  height INTEGER,
  thumbnail_url TEXT,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_social_accounts_user ON social_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_social_posts_user ON social_posts(user_id);
CREATE INDEX IF NOT EXISTS idx_social_posts_status ON social_posts(user_id, status);
CREATE INDEX IF NOT EXISTS idx_social_posts_scheduled ON social_posts(user_id, scheduled_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_post_analytics_post ON post_analytics(post_id);
CREATE INDEX IF NOT EXISTS idx_account_analytics_account ON account_analytics(social_account_id, date);
CREATE INDEX IF NOT EXISTS idx_automation_rules_user ON automation_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_content_sets_user ON content_sets(user_id);
CREATE INDEX IF NOT EXISTS idx_media_library_user ON media_library(user_id);

-- ============================================================
-- RLS Policies
-- ============================================================
ALTER TABLE social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_library ENABLE ROW LEVEL SECURITY;

-- Social Accounts
CREATE POLICY social_accounts_select ON social_accounts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY social_accounts_insert ON social_accounts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY social_accounts_update ON social_accounts FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY social_accounts_delete ON social_accounts FOR DELETE USING (auth.uid() = user_id);

-- Social Posts
CREATE POLICY social_posts_select ON social_posts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY social_posts_insert ON social_posts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY social_posts_update ON social_posts FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY social_posts_delete ON social_posts FOR DELETE USING (auth.uid() = user_id);

-- Post Analytics
CREATE POLICY post_analytics_select ON post_analytics FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY post_analytics_insert ON post_analytics FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Account Analytics
CREATE POLICY account_analytics_select ON account_analytics FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY account_analytics_insert ON account_analytics FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Automation Rules
CREATE POLICY automation_rules_select ON automation_rules FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY automation_rules_insert ON automation_rules FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY automation_rules_update ON automation_rules FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY automation_rules_delete ON automation_rules FOR DELETE USING (auth.uid() = user_id);

-- Content Sets
CREATE POLICY content_sets_select ON content_sets FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY content_sets_insert ON content_sets FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY content_sets_update ON content_sets FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY content_sets_delete ON content_sets FOR DELETE USING (auth.uid() = user_id);

-- Media Library
CREATE POLICY media_library_select ON media_library FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY media_library_insert ON media_library FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY media_library_delete ON media_library FOR DELETE USING (auth.uid() = user_id);
