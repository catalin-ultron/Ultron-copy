/**
 * Embedding generation service for knowledge base.
 * Uses OpenAI text-embedding-3-small (1536 dimensions)
 */

const EMBEDDING_DIMENSIONS = 1536;
const MAX_TOKENS_PER_REQUEST = 8000;
const MAX_CONCURRENT_BATCHES = 10;
const EMBEDDING_REQUEST_TIMEOUT_MS = 60_000;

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
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
  if (openclawUrl && openclawToken) {
    return {
      apiUrl: openclawUrl + "/embeddings",
      headers: {
        Authorization: "Bearer " + openclawToken,
        "Content-Type": "application/json",
      },
      modelName: "text-embedding-3-small",
    };
  }
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!openaiKey) {
    throw new Error("Either OPENCLAW_API_URL+TOKEN or OPENAI_API_KEY must be configured for embeddings");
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

async function callEmbeddingAPI(inputs: string[], config: EmbeddingConfig): Promise<number[][]> {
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
      const errorText = await response.text();
      throw new EmbeddingAPIError(
        `Embedding API failed: ${response.status} ${response.statusText} - ${errorText}`,
        response.status
      );
    }
    const data: EmbeddingAPIResponse = await response.json();
    return data.data.map((item) => item.embedding);
  } finally {
    clearTimeout(timeout);
  }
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
