-- Enable pgvector extension (already available in Supabase)
CREATE EXTENSION IF NOT EXISTS vector;

-- File embeddings table
-- Stores parsed + chunked + embedded file content for semantic search
CREATE TABLE IF NOT EXISTS file_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_type text NOT NULL,
  file_size bigint,
  chunk_index integer NOT NULL,
  chunk_hash text,
  content text NOT NULL,
  content_length integer NOT NULL,
  token_count integer NOT NULL,
  embedding vector(1536) NOT NULL,
  metadata jsonb DEFAULT '{}' NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL,
  
  CONSTRAINT embedding_not_null CHECK (embedding IS NOT NULL)
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS fe_user_id_idx ON file_embeddings USING btree (user_id);
CREATE INDEX IF NOT EXISTS fe_user_file_idx ON file_embeddings USING btree (user_id, file_name);
CREATE UNIQUE INDEX IF NOT EXISTS fe_user_file_chunk_idx ON file_embeddings USING btree (user_id, file_name, chunk_index);

-- HNSW vector index for fast similarity search
CREATE INDEX IF NOT EXISTS fe_embedding_hnsw_idx ON file_embeddings 
  USING hnsw (embedding vector_cosine_ops) 
  WITH (m = 16, ef_construction = 64);

-- Full-text search support
ALTER TABLE file_embeddings ADD COLUMN IF NOT EXISTS content_tsv tsvector 
  GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;
CREATE INDEX IF NOT EXISTS fe_content_fts_idx ON file_embeddings USING gin (content_tsv);

-- GIN index for metadata queries
CREATE INDEX IF NOT EXISTS fe_metadata_gin_idx ON file_embeddings USING gin (metadata);

-- Performance: set fillfactor for append-heavy table
ALTER TABLE file_embeddings SET (fillfactor = 85);

COMMENT ON TABLE file_embeddings IS 'Stores vector embeddings of parsed file chunks for semantic search';
COMMENT ON COLUMN file_embeddings.embedding IS '1536-dim vector from text-embedding-3-small, indexed with HNSW for cosine similarity';

-- RPC function for vector similarity search
CREATE OR REPLACE FUNCTION search_file_embeddings(
  query_embedding vector(1536),
  match_user_id uuid,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  id uuid,
  file_name text,
  file_type text,
  chunk_index integer,
  content text,
  content_length integer,
  token_count integer,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    fe.id,
    fe.file_name,
    fe.file_type,
    fe.chunk_index,
    fe.content,
    fe.content_length,
    fe.token_count,
    fe.metadata,
    1 - (fe.embedding <=> query_embedding) AS similarity
  FROM file_embeddings fe
  WHERE fe.user_id = match_user_id
  ORDER BY fe.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
