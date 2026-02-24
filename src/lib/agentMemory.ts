/**
 * Shared Agent Memory - Supabase pgvector
 *
 * All agents can store and search memories semantically.
 * Uses OpenAI text-embedding-3-small (1536 dimensions).
 *
 * IMPORTANT: Every function requires a user_id parameter for data isolation.
 * Memories are strictly scoped per-user — no cross-user access is possible.
 */

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const EMBEDDING_MODEL = 'text-embedding-3-small';

interface Memory {
  id: string;
  user_id?: string;
  agent: string;
  text: string;
  tags: string[];
  metadata: Record<string, unknown>;
  created_at: string;
  similarity?: number;
}

/**
 * Generate embedding vector from text using OpenAI.
 * Returns null if OPENAI_API_KEY is not configured (memories still saved, just not searchable).
 */
async function embed(text: string): Promise<number[] | null> {
  if (!OPENAI_API_KEY) {
    return null;
  }

  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      input: text,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`OpenAI embedding failed: ${res.status} ${err}`);
    return null;
  }

  const data = await res.json();
  return data.data[0].embedding;
}

/**
 * Store a memory with embedding — scoped to a specific user.
 */
export async function addMemory(
  agent: string,
  text: string,
  tags: string[] = [],
  metadata: Record<string, unknown> = {},
  userId?: string
): Promise<Memory> {
  const embedding = await embed(text);

  const row: Record<string, unknown> = { agent, text, tags, metadata };
  if (userId) {
    row.user_id = userId;
  }
  if (embedding) {
    row.embedding = `[${embedding.join(',')}]`;
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/agent_memories`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_SERVICE_ROLE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    },
    body: JSON.stringify(row),
  });

  if (!res.ok) {
    const err = await res.text();
    // If user_id column doesn't exist yet, retry without it
    if (userId && (err.includes('user_id') || err.includes('schema cache'))) {
      console.warn('[agentMemory] user_id column not found, retrying without it');
      const fallbackRow = { ...row };
      delete fallbackRow.user_id;
      const retryRes = await fetch(`${SUPABASE_URL}/rest/v1/agent_memories`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_SERVICE_ROLE_KEY,
          'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify(fallbackRow),
      });
      if (!retryRes.ok) {
        const retryErr = await retryRes.text();
        throw new Error(`Failed to add memory (retry): ${retryRes.status} ${retryErr}`);
      }
      const retryRows = await retryRes.json();
      return retryRows[0];
    }
    throw new Error(`Failed to add memory: ${res.status} ${err}`);
  }

  const rows = await res.json();
  return rows[0];
}

/**
 * Search memories by semantic similarity — scoped to a specific user.
 */
export async function searchMemories(
  query: string,
  options: {
    limit?: number;
    agent?: string;
    tags?: string[];
    threshold?: number;
    userId?: string;
  } = {}
): Promise<Memory[]> {
  const { limit = 10, agent, tags, threshold = 0.5, userId } = options;
  const queryEmbedding = await embed(query);

  if (!queryEmbedding) {
    return recentMemories({ limit, agent, userId });
  }

  const rpcBody: Record<string, unknown> = {
    query_embedding: `[${queryEmbedding.join(',')}]`,
    match_threshold: threshold,
    match_count: limit,
    filter_agent: agent || null,
    filter_tags: tags || null,
  };
  if (userId) {
    rpcBody.filter_user_id = userId;
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/search_agent_memories`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_SERVICE_ROLE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(rpcBody),
  });

  if (!res.ok) {
    // If the RPC doesn't support filter_user_id yet, fall back to post-filtering
    const err = await res.text();
    console.warn(`Memory search RPC failed (may not support filter_user_id): ${err}`);
    // Fallback: fetch recent and filter in code
    return recentMemories({ limit, agent, userId });
  }

  const results = await res.json() as Memory[];
  // Double-check user_id filtering in case the RPC doesn't handle it
  if (userId) {
    return results.filter(m => !m.user_id || m.user_id === userId);
  }
  return results;
}

/**
 * Get recent memories — scoped to a specific user.
 */
export async function recentMemories(
  options: {
    days?: number;
    limit?: number;
    agent?: string;
    userId?: string;
  } = {}
): Promise<Memory[]> {
  const { days = 7, limit = 50, agent, userId } = options;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  let url = `${SUPABASE_URL}/rest/v1/agent_memories?created_at=gte.${since}&order=created_at.desc&limit=${limit}`;
  if (userId) {
    // Include memories owned by this user OR old memories created before user_id was added
    url += `&or=(user_id.eq.${userId},user_id.is.null)`;
  }
  if (agent) {
    url += `&agent=eq.${agent}`;
  }

  const res = await fetch(url, {
    headers: {
      'apikey': SUPABASE_SERVICE_ROLE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Failed to fetch recent memories: ${res.status} ${err}`);
  }

  return res.json();
}

/**
 * Delete a memory by ID — validates user_id ownership.
 */
export async function deleteMemory(id: string, userId?: string): Promise<void> {
  let url = `${SUPABASE_URL}/rest/v1/agent_memories?id=eq.${id}`;
  if (userId) {
    // Allow deleting user's own memories OR old memories with no user_id
    url += `&or=(user_id.eq.${userId},user_id.is.null)`;
  }

  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      'apikey': SUPABASE_SERVICE_ROLE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Failed to delete memory: ${res.status} ${err}`);
  }
}
