-- Add tool_events JSONB column to messages table for persisting tool activity across refreshes
ALTER TABLE messages ADD COLUMN IF NOT EXISTS tool_events JSONB DEFAULT NULL;
