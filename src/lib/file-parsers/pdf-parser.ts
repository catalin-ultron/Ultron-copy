import { readFile } from 'fs/promises'
const createLogger = (name: string) => ({
  info: (...args: unknown[]) => console.log(`[${name}]`, ...args),
  warn: (...args: unknown[]) => console.warn(`[${name}]`, ...args),
  error: (...args: unknown[]) => console.error(`[${name}]`, ...args),
});
import type { FileParseResult, FileParser } from './types'

const logger = createLogger('PdfParser')

export class PdfParser implements FileParser {
  async parseFile(filePath: string): Promise<FileParseResult> {
    try {
      logger.info('Starting to parse file:', filePath)
      if (!filePath) {
        throw new Error('No file path provided')
      }
      logger.info('Reading file...')
      const dataBuffer = await readFile(filePath)
      logger.info('File read successfully, size:', dataBuffer.length)
      return this.parseBuffer(dataBuffer)
    } catch (error) {
      logger.error('Error reading file:', error)
      throw error
    }
  }

  async parseBuffer(dataBuffer: Buffer): Promise<FileParseResult> {
    try {
      logger.info('Starting to parse buffer, size:', dataBuffer.length)
      const { extractText, getDocumentProxy } = await import('unpdf')
      const uint8Array = new Uint8Array(dataBuffer)

      let pdf: Awaited<ReturnType<typeof getDocumentProxy>>
      try {
        pdf = await getDocumentProxy(uint8Array)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        // unpdf / pdfjs error for encrypted or malformed PDFs
        if (/password|encrypted/i.test(msg)) {
          throw new Error('PDF is password-protected and cannot be processed')
        }
        if (/Invalid PDF|Invalid header|not a PDF/i.test(msg)) {
          throw new Error('File is not a valid PDF (malformed or wrong content-type)')
        }
        throw err
      }

      const { totalPages, text } = await extractText(pdf, { mergePages: true })
      // `text` is a string when mergePages:true, but defend against array just in case
      const textStr = Array.isArray(text) ? text.join('\n') : (text ?? '')
      const cleanContent = textStr.replace(/\u0000/g, '').trim()

      logger.info(
        'PDF parsed successfully, pages:', totalPages,
        'text length:', cleanContent.length
      )

      return {
        content: cleanContent,
        metadata: {
          pageCount: totalPages,
          source: 'unpdf',
          characterCount: cleanContent.length,
        },
      }
    } catch (error) {
      logger.error('Error parsing buffer:', error)
      throw error
    }
  }
}
