/**
 * Embedding generation service for knowledge base.
 * Uses OpenAI text-embedding-3-small (1536 dimensions)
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

function getOpenClawConfig(): EmbeddingConfig | null {
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
  if (!openclawUrl || !openclawToken) return null;
  return {
    apiUrl: openclawUrl.replace(/\/+$/, "") + "/embeddings",
    headers: {
      Authorization: "Bearer " + openclawToken,
      "Content-Type": "application/json",
    },
    modelName: "text-embedding-3-small",
  };
}

function getOpenAIConfig(): EmbeddingConfig | null {
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!openaiKey) return null;
  return {
    apiUrl: "https://api.openai.com/v1/embeddings",
    headers: {
      Authorization: `Bearer ${openaiKey}`,
      "Content-Type": "application/json",
    },
    modelName: "text-embedding-3-small",
  };
}

/**
 * Provider list in priority order. We try OpenClaw first (cheaper, self-hosted)
 * and fall back to OpenAI on upstream/tunnel failures (e.g. Cloudflare 530
 * when api.51ultron.com origin is unreachable). Exactly matching dims (1536)
 * across both providers keeps stored vectors compatible.
 */
function getEmbeddingProviders(): Array<{ name: string; config: EmbeddingConfig }> {
  const providers: Array<{ name: string; config: EmbeddingConfig }> = [];
  const openclaw = getOpenClawConfig();
  if (openclaw) providers.push({ name: "openclaw", config: openclaw });
  const openai = getOpenAIConfig();
  if (openai) providers.push({ name: "openai", config: openai });
  if (providers.length === 0) {
    throw new Error("Either OPENCLAW_API_URL+TOKEN or OPENAI_API_KEY must be configured for embeddings");
  }
  return providers;
}

function getEmbeddingConfig(): EmbeddingConfig {
  // Primary only, used for the single-query search path where we don't want
  // to eat OpenAI quota just because OpenClaw is slow.
  return getEmbeddingProviders()[0].config;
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
        `Embedding API failed: ${response.status} ${response.statusText} - ${errorText.slice(0, 500)}`,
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

// Cloudflare origin/tunnel errors — the provider is effectively unreachable
// and retrying on the same provider won't help. Fail over to the next one.
function isProviderDownStatus(status: number): boolean {
  // 502 Bad Gateway, 503 Service Unavailable, 504 Gateway Timeout,
  // 520-530 are Cloudflare tunnel/origin errors.
  return status === 502 || status === 503 || status === 504 || (status >= 520 && status <= 530);
}

async function callEmbeddingAPIWithRetry(inputs: string[], config: EmbeddingConfig): Promise<number[][]> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= EMBEDDING_MAX_RETRIES; attempt++) {
    try {
      return await callEmbeddingAPIOnce(inputs, config);
    } catch (err) {
      lastErr = err;
      const isApiErr = err instanceof EmbeddingAPIError;
      const status = isApiErr ? (err as EmbeddingAPIError).status : 0;
      // Don't waste retries on provider-down errors — caller will fail over.
      if (isApiErr && isProviderDownStatus(status)) throw err;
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

/**
 * Try each configured provider in order, failing over on provider-down errors
 * (Cloudflare 530 tunnel errors, 502/503/504 gateway, network errors).
 * Returns embeddings from the first provider that succeeds.
 */
async function callEmbeddingAPI(inputs: string[], _primary: EmbeddingConfig): Promise<number[][]> {
  const providers = getEmbeddingProviders();
  let lastErr: unknown = null;
  for (let i = 0; i < providers.length; i++) {
    const { name, config } = providers[i];
    try {
      return await callEmbeddingAPIWithRetry(inputs, config);
    } catch (err) {
      lastErr = err;
      const isApiErr = err instanceof EmbeddingAPIError;
      const status = isApiErr ? (err as EmbeddingAPIError).status : 0;
      const shouldFailover =
        !isApiErr || // network error / abort / DNS failure
        isProviderDownStatus(status);
      const hasNext = i < providers.length - 1;
      if (shouldFailover && hasNext) {
        console.warn(
          `[Embeddings] Provider "${name}" unavailable (${isApiErr ? status : "network error"}), failing over to "${providers[i + 1].name}":`,
          err instanceof Error ? err.message : String(err)
        );
        continue;
      }
      throw err;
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
