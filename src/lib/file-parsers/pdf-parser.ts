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
    logger.info('Starting to parse buffer, size:', dataBuffer.length)

    // ── Primary: unpdf (pdfjs-based, serverless-friendly) ──────────────────
    let unpdfText = ''
    let unpdfPages: number | undefined
    let unpdfErr: unknown = null
    try {
      const { extractText, getDocumentProxy } = await import('unpdf')
      const uint8Array = new Uint8Array(dataBuffer)

      let pdf: Awaited<ReturnType<typeof getDocumentProxy>>
      try {
        pdf = await getDocumentProxy(uint8Array)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (/password|encrypted/i.test(msg)) {
          throw new Error('PDF is password-protected and cannot be processed')
        }
        if (/Invalid PDF|Invalid header|not a PDF/i.test(msg)) {
          throw new Error('File is not a valid PDF (malformed or wrong content-type)')
        }
        throw err
      }

      const { totalPages, text } = await extractText(pdf, { mergePages: true })
      unpdfPages = totalPages
      const textStr = Array.isArray(text) ? text.join('\n') : (text ?? '')
      unpdfText = textStr.replace(/\u0000/g, '').trim()
      logger.info('unpdf extract — pages:', totalPages, 'text length:', unpdfText.length)
    } catch (err) {
      unpdfErr = err
      logger.warn('unpdf failed, will try officeparser fallback:', err)
    }

    if (unpdfText.length > 0) {
      return {
        content: unpdfText,
        metadata: {
          pageCount: unpdfPages,
          source: 'unpdf',
          extractionMethod: 'unpdf',
          characterCount: unpdfText.length,
        },
      }
    }

    // ── Fallback: officeparser (uses pdf-parse under the hood) ────────────
    // PDFs with custom CID fonts, non-standard encodings, or older xref
    // structures sometimes return empty text from unpdf but parse fine here.
    try {
      const officeParser = await import('officeparser')
      const result = await officeParser.parseOfficeAsync(dataBuffer)
      if (result) {
        const resultString = typeof result === 'string' ? result : String(result)
        const content = resultString.replace(/\u0000/g, '').trim()
        if (content.length > 0) {
          logger.info('officeparser fallback succeeded — text length:', content.length)
          return {
            content,
            metadata: {
              pageCount: unpdfPages,
              source: 'officeparser',
              extractionMethod: 'officeparser (unpdf-fallback)',
              characterCount: content.length,
            },
          }
        }
      }
    } catch (officeErr) {
      logger.warn('officeparser fallback also failed:', officeErr)
      // If unpdf threw a hard error, surface that one (more informative);
      // otherwise surface the officeparser error.
      if (unpdfErr) throw unpdfErr
      throw officeErr
    }

    // Both extractors returned empty: likely image-only / scanned PDF.
    if (unpdfErr) throw unpdfErr
    return {
      content: '',
      metadata: {
        pageCount: unpdfPages,
        source: 'unpdf',
        extractionMethod: 'unpdf',
        characterCount: 0,
        warning: 'Both unpdf and officeparser returned empty text — PDF is likely image-only/scanned',
      },
    }
  }
}
