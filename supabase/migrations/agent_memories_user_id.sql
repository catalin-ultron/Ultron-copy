-- Add user_id column to agent_memories for data isolation
ALTER TABLE agent_memories ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id);

-- Index for filtering by user_id
CREATE INDEX IF NOT EXISTS idx_agent_memories_user_id ON agent_memories(user_id);
