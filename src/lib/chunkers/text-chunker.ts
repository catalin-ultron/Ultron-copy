import type { Chunk, ChunkerOptions } from './types'

export class TextChunker {
  private readonly chunkSize: number
  private readonly chunkOverlap: number
  private readonly minCharactersPerChunk: number

  private readonly separators = [
    '\n\n\n', '\n---\n', '\n***\n', '\n___\n',
    '\n# ', '\n## ', '\n### ', '\n#### ', '\n##### ', '\n###### ',
    '\n\n', '\n', '. ', '! ', '? ', '; ', ', ', ' ',
  ]

  constructor(options: ChunkerOptions = {}) {
    this.chunkSize = options.chunkSize ?? 1024
    const maxOverlap = Math.floor(this.chunkSize * 0.5)
    this.chunkOverlap = Math.min(options.chunkOverlap ?? 0, maxOverlap)
    this.minCharactersPerChunk = options.minCharactersPerChunk ?? 100
  }

  private estimateTokens(text: string): number {
    if (!text?.trim()) return 0
    return Math.ceil(text.length / 4)
  }

  private tokensToChars(tokens: number): number {
    return tokens * 4
  }

  private async splitRecursively(text: string, separatorIndex = 0): Promise<string[]> {
    const tokenCount = this.estimateTokens(text)
    if (tokenCount <= this.chunkSize) {
      return text.trim() ? [text] : []
    }
    if (separatorIndex >= this.separators.length) {
      const chunks: string[] = []
      const targetLength = Math.ceil((text.length * this.chunkSize) / tokenCount)
      for (let i = 0; i < text.length; i += targetLength) {
        const chunk = text.slice(i, i + targetLength).trim()
        if (chunk) chunks.push(chunk)
      }
      return chunks
    }
    const separator = this.separators[separatorIndex]
    const parts = text.split(separator).filter((part) => part.trim())
    if (parts.length <= 1) {
      return await this.splitRecursively(text, separatorIndex + 1)
    }
    const chunks: string[] = []
    let currentChunk = ''
    for (const part of parts) {
      const testChunk = currentChunk + (currentChunk ? separator : '') + part
      if (this.estimateTokens(testChunk) <= this.chunkSize) {
        currentChunk = testChunk
      } else {
        if (currentChunk.trim()) chunks.push(currentChunk.trim())
        if (this.estimateTokens(part) > this.chunkSize) {
          const subChunks = await this.splitRecursively(part, separatorIndex + 1)
          for (const subChunk of subChunks) chunks.push(subChunk)
          currentChunk = ''
        } else {
          currentChunk = part
        }
      }
    }
    if (currentChunk.trim()) chunks.push(currentChunk.trim())
    return chunks
  }

  private addOverlap(chunks: string[]): string[] {
    if (this.chunkOverlap <= 0 || chunks.length <= 1) return chunks
    const overlappedChunks: string[] = []
    const overlapChars = this.tokensToChars(this.chunkOverlap)
    for (let i = 0; i < chunks.length; i++) {
      let chunk = chunks[i]
      if (i > 0) {
        const prevChunk = chunks[i - 1]
        const overlapLength = Math.min(overlapChars, prevChunk.length)
        const overlapText = prevChunk.slice(-overlapLength)
        const wordBoundaryMatch = overlapText.match(/^\s*\S/)
        const cleanOverlap = wordBoundaryMatch
          ? overlapText.slice(overlapText.indexOf(wordBoundaryMatch[0].trim()))
          : overlapText
        if (cleanOverlap.trim()) chunk = `${cleanOverlap.trim()} ${chunk}`
      }
      overlappedChunks.push(chunk)
    }
    return overlappedChunks
  }

  private cleanText(text: string): string {
    return text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\t/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim()
  }

  async chunk(text: string): Promise<Chunk[]> {
    if (!text?.trim()) return []
    const cleanedText = this.cleanText(text)
    let chunks = await this.splitRecursively(cleanedText)
    chunks = this.addOverlap(chunks)
    let previousEndIndex = 0
    const chunkPromises = chunks.map(async (chunkText, index) => {
      let startIndex: number
      let actualContentLength: number
      if (index === 0 || this.chunkOverlap <= 0) {
        startIndex = previousEndIndex
        actualContentLength = chunkText.length
      } else {
        const prevChunk = chunks[index - 1]
        const overlapChars = this.tokensToChars(this.chunkOverlap)
        const overlapLength = Math.min(overlapChars, prevChunk.length, chunkText.length)
        startIndex = previousEndIndex - overlapLength
        actualContentLength = chunkText.length - overlapLength
      }
      const safeStart = Math.max(0, startIndex)
      const endIndexSafe = safeStart + Math.max(0, actualContentLength)
      const chunk: Chunk = {
        text: chunkText,
        tokenCount: this.estimateTokens(chunkText),
        metadata: { startIndex: safeStart, endIndex: endIndexSafe },
      }
      previousEndIndex = endIndexSafe
      return chunk
    })
    return await Promise.all(chunkPromises)
  }
}
