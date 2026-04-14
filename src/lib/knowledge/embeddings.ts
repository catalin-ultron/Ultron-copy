/**
 * Embedding generation service for the Brain / knowledge base.
 *
 * Provider: OpenAI `text-embedding-3-small` (1536 dims).
 * ChatV2 chat completions run through Anthropic (Claude) in a separate code
 * path — this file is strictly for vector embeddings used by:
 *   - Brain file ingestion (src/lib/knowledge/file-processor.ts)
 *   - Brain semantic search (brain_search_files tool)
 *
 * Configure with a single env var: `OPENAI_API_KEY`.
 */

const EMBEDDING_DIMENSIONS = 1536;
const MAX_TOKENS_PER_REQUEST = 8000;
// Lower concurrency avoids OpenAI TPM rate limits on larger files
// (5MB PDFs can produce thousands of chunks).
const MAX_CONCURRENT_BATCHES = 3;
const EMBEDDING_REQUEST_TIMEOUT_MS = 60_000;
const EMBEDDING_MAX_RETRIES = 3;

export class EmbeddingAPIError extends Error {
  public status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "EmbeddingAPIError";
    this.status = status;
  }
}

interface EmbeddingConfig {
  apiUrl: string;
  headers: Record<string, string>;
  modelName: string;
}

interface EmbeddingResponseItem {
  embedding: number[];
  index: number;
}

interface EmbeddingAPIResponse {
  data: EmbeddingResponseItem[];
  model: string;
  usage: { prompt_tokens: number; total_tokens: number };
}

function getEmbeddingConfig(): EmbeddingConfig {
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!openaiKey) {
    throw new Error(
      "OPENAI_API_KEY is required for Brain embeddings. " +
      "Set it in your deployment env (Railway/Vercel) — this is separate from the Anthropic key that powers ChatV2 chat completions."
    );
  }
  return {
    apiUrl: "https://api.openai.com/v1/embeddings",
    headers: {
      Authorization: `Bearer ${openaiKey}`,
      "Content-Type": "application/json",
    },
    modelName: "text-embedding-3-small",
  };
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function batchByTokenLimit(texts: string[], maxTokens: number): string[][] {
  const batches: string[][] = [];
  let currentBatch: string[] = [];
  let currentTokens = 0;
  for (const text of texts) {
    const tokens = estimateTokens(text);
    if (currentTokens + tokens > maxTokens && currentBatch.length > 0) {
      batches.push(currentBatch);
      currentBatch = [];
      currentTokens = 0;
    }
    currentBatch.push(text);
    currentTokens += tokens;
  }
  if (currentBatch.length > 0) batches.push(currentBatch);
  return batches;
}

async function callEmbeddingAPIOnce(inputs: string[], config: EmbeddingConfig): Promise<number[][]> {
  const requestBody = {
    input: inputs,
    model: config.modelName,
    encoding_format: "float",
    dimensions: EMBEDDING_DIMENSIONS,
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EMBEDDING_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(config.apiUrl, {
      method: "POST",
      headers: config.headers,
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new EmbeddingAPIError(
        `OpenAI embeddings failed: ${response.status} ${response.statusText} - ${errorText.slice(0, 500)}`,
        response.status
      );
    }
    const data: EmbeddingAPIResponse = await response.json();
    return data.data.map((item) => item.embedding);
  } finally {
    clearTimeout(timeout);
  }
}

function isRetriableStatus(status: number): boolean {
  // 408 timeout, 429 rate limit, 5xx server
  return status === 408 || status === 429 || (status >= 500 && status < 600);
}

async function callEmbeddingAPI(inputs: string[], config: EmbeddingConfig): Promise<number[][]> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= EMBEDDING_MAX_RETRIES; attempt++) {
    try {
      return await callEmbeddingAPIOnce(inputs, config);
    } catch (err) {
      lastErr = err;
      const isApiErr = err instanceof EmbeddingAPIError;
      const status = isApiErr ? (err as EmbeddingAPIError).status : 0;
      const retriable =
        (isApiErr && isRetriableStatus(status)) ||
        !isApiErr; // network aborts, fetch errors, etc.
      if (!retriable || attempt === EMBEDDING_MAX_RETRIES) throw err;
      const backoffMs = Math.min(500 * 2 ** attempt, 8000) + Math.floor(Math.random() * 250);
      console.warn(
        `[Embeddings] Retriable error on attempt ${attempt + 1}/${EMBEDDING_MAX_RETRIES + 1}, retrying in ${backoffMs}ms:`,
        err instanceof Error ? err.message : String(err)
      );
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function processWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  processor: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let currentIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (currentIndex < items.length) {
      const index = currentIndex++;
      results[index] = await processor(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const config = getEmbeddingConfig();
  const batches = batchByTokenLimit(texts, MAX_TOKENS_PER_REQUEST);
  const batchResults = await processWithConcurrency(
    batches,
    MAX_CONCURRENT_BATCHES,
    async (batch, i) => {
      try {
        return await callEmbeddingAPI(batch, config);
      } catch (error) {
        console.error(`[Embeddings] Failed batch ${i + 1}/${batches.length}:`, error);
        throw error;
      }
    }
  );
  const allEmbeddings: number[][] = [];
  for (const batch of batchResults) {
    for (const emb of batch) allEmbeddings.push(emb);
  }
  return allEmbeddings;
}

export async function generateSearchEmbedding(query: string): Promise<number[]> {
  const config = getEmbeddingConfig();
  const embeddings = await callEmbeddingAPI([query], config);
  return embeddings[0];
}
