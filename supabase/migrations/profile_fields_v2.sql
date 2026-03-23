-- Add new profile fields for enriched Ultron profile system
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS company_size    text,
  ADD COLUMN IF NOT EXISTS company_stage   text,
  ADD COLUMN IF NOT EXISTS industry        text,
  ADD COLUMN IF NOT EXISTS strategy        text,
  ADD COLUMN IF NOT EXISTS competitors     text[],
  ADD COLUMN IF NOT EXISTS icp_template    text;
