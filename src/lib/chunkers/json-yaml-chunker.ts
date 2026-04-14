const createLogger = (name: string) => ({
  info: (...args: unknown[]) => console.log(`[${name}]`, ...args),
  warn: (...args: unknown[]) => console.warn(`[${name}]`, ...args),
  error: (...args: unknown[]) => console.error(`[${name}]`, ...args),
});
import * as yaml from 'js-yaml'
import type { Chunk, ChunkerOptions } from './types'

const logger = createLogger('JsonYamlChunker')

type JsonPrimitive = string | number | boolean | null
type JsonValue = JsonPrimitive | JsonObject | JsonArray
type JsonObject = { [key: string]: JsonValue }
type JsonArray = JsonValue[]

function getTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

const JSON_YAML_CHUNKING_CONFIG = {
  TARGET_CHUNK_SIZE: 1024,
  MIN_CHARACTERS_PER_CHUNK: 100,
  MAX_CHUNK_SIZE: 1500,
  MAX_DEPTH_FOR_SPLITTING: 5,
}

export class JsonYamlChunker {
  private chunkSize: number
  private minCharactersPerChunk: number

  constructor(options: ChunkerOptions = {}) {
    this.chunkSize = options.chunkSize ?? JSON_YAML_CHUNKING_CONFIG.TARGET_CHUNK_SIZE
    this.minCharactersPerChunk = options.minCharactersPerChunk ?? JSON_YAML_CHUNKING_CONFIG.MIN_CHARACTERS_PER_CHUNK
  }

  static isStructuredData(content: string): boolean {
    try { JSON.parse(content); return true } catch {
      try { yaml.load(content); return true } catch { return false }
    }
  }

  async chunk(content: string): Promise<Chunk[]> {
    try {
      let data: JsonValue
      try { data = JSON.parse(content) as JsonValue } catch { data = yaml.load(content) as JsonValue }
      const chunks = this.chunkStructuredData(data)
      const tokenCounts = chunks.map((c) => c.tokenCount)
      const totalTokens = tokenCounts.reduce((a, b) => a + b, 0)
      logger.info(`JSON chunking complete: ${chunks.length} chunks, ${totalTokens} total tokens`)
      return chunks
    } catch (error) {
      logger.info('JSON parsing failed, falling back to text chunking')
      return this.chunkAsText(content)
    }
  }

  private chunkStructuredData(data: JsonValue, path: string[] = []): Chunk[] {
    if (Array.isArray(data)) return this.chunkArray(data, path)
    if (typeof data === 'object' && data !== null) return this.chunkObject(data as JsonObject, path)
    const content = JSON.stringify(data, null, 2)
    const tokenCount = getTokenCount(content)
    if (content.length >= this.minCharactersPerChunk) {
      return [{ text: content, tokenCount, metadata: { startIndex: 0, endIndex: content.length } }]
    }
    return []
  }

  private chunkArray(arr: JsonArray, path: string[]): Chunk[] {
    const chunks: Chunk[] = []
    let currentBatch: JsonValue[] = []
    let currentTokens = 0
    const contextHeader = path.length > 0 ? `// ${path.join('.')}\n` : ''
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i]
      const itemStr = JSON.stringify(item, null, 2)
      const itemTokens = getTokenCount(itemStr)
      if (itemTokens > this.chunkSize) {
        if (currentBatch.length > 0) {
          const batchContent = contextHeader + JSON.stringify(currentBatch, null, 2)
          chunks.push({ text: batchContent, tokenCount: getTokenCount(batchContent), metadata: { startIndex: i - currentBatch.length, endIndex: i - 1 } })
          currentBatch = []; currentTokens = 0
        }
        if (typeof item === 'object' && item !== null) {
          chunks.push(...this.chunkStructuredData(item, [...path, `[${i}]`]))
        } else {
          chunks.push({ text: contextHeader + itemStr, tokenCount: itemTokens, metadata: { startIndex: i, endIndex: i } })
        }
      } else if (currentTokens + itemTokens > this.chunkSize && currentBatch.length > 0) {
        const batchContent = contextHeader + JSON.stringify(currentBatch, null, 2)
        chunks.push({ text: batchContent, tokenCount: getTokenCount(batchContent), metadata: { startIndex: i - currentBatch.length, endIndex: i - 1 } })
        currentBatch = [item]; currentTokens = itemTokens
      } else {
        currentBatch.push(item); currentTokens += itemTokens
      }
    }
    if (currentBatch.length > 0) {
      const batchContent = contextHeader + JSON.stringify(currentBatch, null, 2)
      chunks.push({ text: batchContent, tokenCount: getTokenCount(batchContent), metadata: { startIndex: arr.length - currentBatch.length, endIndex: arr.length - 1 } })
    }
    return chunks
  }

  private chunkObject(obj: JsonObject, path: string[]): Chunk[] {
    const chunks: Chunk[] = []
    const entries = Object.entries(obj)
    const fullContent = JSON.stringify(obj, null, 2)
    const fullTokens = getTokenCount(fullContent)
    if (fullTokens <= this.chunkSize) {
      return [{ text: fullContent, tokenCount: fullTokens, metadata: { startIndex: 0, endIndex: fullContent.length } }]
    }
    let currentObj: JsonObject = {}
    let currentTokens = 0
    for (const [key, value] of entries) {
      const valueStr = JSON.stringify({ [key]: value }, null, 2)
      const valueTokens = getTokenCount(valueStr)
      if (valueTokens > this.chunkSize) {
        if (Object.keys(currentObj).length > 0) {
          const objContent = JSON.stringify(currentObj, null, 2)
          chunks.push({ text: objContent, tokenCount: getTokenCount(objContent), metadata: { startIndex: 0, endIndex: objContent.length } })
          currentObj = {}; currentTokens = 0
        }
        if (typeof value === 'object' && value !== null) {
          chunks.push(...this.chunkStructuredData(value, [...path, key]))
        } else {
          chunks.push({ text: valueStr, tokenCount: valueTokens, metadata: { startIndex: 0, endIndex: valueStr.length } })
        }
      } else if (currentTokens + valueTokens > this.chunkSize && Object.keys(currentObj).length > 0) {
        const objContent = JSON.stringify(currentObj, null, 2)
        chunks.push({ text: objContent, tokenCount: getTokenCount(objContent), metadata: { startIndex: 0, endIndex: objContent.length } })
        currentObj = { [key]: value }; currentTokens = valueTokens
      } else {
        currentObj[key] = value; currentTokens += valueTokens
      }
    }
    if (Object.keys(currentObj).length > 0) {
      const objContent = JSON.stringify(currentObj, null, 2)
      chunks.push({ text: objContent, tokenCount: getTokenCount(objContent), metadata: { startIndex: 0, endIndex: objContent.length } })
    }
    return chunks
  }

  private async chunkAsText(content: string): Promise<Chunk[]> {
    const chunks: Chunk[] = []
    const lines = content.split('\n')
    let currentChunk = ''
    let currentTokens = 0
    let startIndex = 0
    for (const line of lines) {
      const lineTokens = getTokenCount(line)
      if (currentTokens + lineTokens > this.chunkSize && currentChunk) {
        chunks.push({ text: currentChunk, tokenCount: currentTokens, metadata: { startIndex, endIndex: startIndex + currentChunk.length } })
        startIndex += currentChunk.length + 1
        currentChunk = line; currentTokens = lineTokens
      } else {
        currentChunk = currentChunk ? `${currentChunk}\n${line}` : line
        currentTokens += lineTokens
      }
    }
    if (currentChunk && currentChunk.length >= this.minCharactersPerChunk) {
      chunks.push({ text: currentChunk, tokenCount: currentTokens, metadata: { startIndex, endIndex: startIndex + currentChunk.length } })
    }
    return chunks
  }

  static async chunkJsonYaml(content: string, options: ChunkerOptions = {}): Promise<Chunk[]> {
    const chunker = new JsonYamlChunker(options)
    return chunker.chunk(content)
  }
}
