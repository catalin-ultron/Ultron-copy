-- Brain files table - tracks uploaded files and their processing status
CREATE TABLE IF NOT EXISTS brain_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  size bigint NOT NULL,
  type text NOT NULL,
  storage_path text NOT NULL,
  status text DEFAULT 'uploaded' NOT NULL,
  error_message text,
  chunks_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now() NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS bf_user_id_idx ON brain_files USING btree (user_id);
CREATE INDEX IF NOT EXISTS bf_user_status_idx ON brain_files USING btree (user_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS bf_user_path_idx ON brain_files USING btree (user_id, storage_path);

-- RLS policies for brain_files
ALTER TABLE brain_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own brain files" ON brain_files
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own brain files" ON brain_files
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own brain files" ON brain_files
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own brain files" ON brain_files
  FOR DELETE USING (auth.uid() = user_id);

-- RLS policies for file_embeddings
ALTER TABLE file_embeddings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own embeddings" ON file_embeddings
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own embeddings" ON file_embeddings
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own embeddings" ON file_embeddings
  FOR DELETE USING (auth.uid() = user_id);

COMMENT ON TABLE brain_files IS 'Tracks uploaded brain files and their processing status';
