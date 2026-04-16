import { existsSync } from 'fs'
const createLogger = (name: string) => ({
  info: (...args: unknown[]) => console.log(`[${name}]`, ...args),
  warn: (...args: unknown[]) => console.warn(`[${name}]`, ...args),
  error: (...args: unknown[]) => console.error(`[${name}]`, ...args),
});
import * as XLSX from 'xlsx'
import type { FileParseResult, FileParser } from './types'
import { sanitizeTextForUTF8 } from './utils'

const logger = createLogger('XlsxParser')

const CONFIG = {
  MAX_PREVIEW_ROWS: 1000,
  MAX_SAMPLE_ROWS: 100,
  ROWS_PER_CHUNK: 50,
  MAX_CELL_LENGTH: 1000,
  MAX_CONTENT_SIZE: 10 * 1024 * 1024,
}

export class XlsxParser implements FileParser {
  async parseFile(filePath: string): Promise<FileParseResult> {
    try {
      if (!filePath) throw new Error('No file path provided')
      if (!existsSync(filePath)) throw new Error(`File not found: ${filePath}`)
      logger.info(`Parsing XLSX file: ${filePath}`)
      const workbook = XLSX.readFile(filePath, { dense: true, sheetStubs: false })
      return this.processWorkbook(workbook)
    } catch (error) {
      logger.error('XLSX file parsing error:', error)
      throw new Error(`Failed to parse XLSX file: ${(error as Error).message}`)
    }
  }

  async parseBuffer(buffer: Buffer): Promise<FileParseResult> {
    try {
      const bufferSize = buffer.length
      logger.info(`Parsing XLSX buffer, size: ${bufferSize} bytes (${(bufferSize / 1024 / 1024).toFixed(2)} MB)`)
      if (!buffer || buffer.length === 0) throw new Error('Empty buffer provided')
      const workbook = XLSX.read(buffer, { type: 'buffer', dense: true, sheetStubs: false })
      return this.processWorkbook(workbook)
    } catch (error) {
      logger.error('XLSX buffer parsing error:', error)
      throw new Error(`Failed to parse XLSX buffer: ${(error as Error).message}`)
    }
  }

  private processWorkbook(workbook: XLSX.WorkBook): FileParseResult {
    const sheetNames = workbook.SheetNames
    let content = ''
    let totalRows = 0
    let truncated = false
    let contentSize = 0
    const sampledData: unknown[] = []
    for (const sheetName of sheetNames) {
      const worksheet = workbook.Sheets[sheetName]
      const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1')
      const rowCount = range.e.r - range.s.r + 1
      logger.info(`Processing sheet: ${sheetName} with ${rowCount} rows`)
      const sheetData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', blankrows: false })
      const actualRowCount = sheetData.length
      totalRows += actualRowCount
      if (sampledData.length < CONFIG.MAX_SAMPLE_ROWS) {
        const sampleSize = Math.min(CONFIG.MAX_SAMPLE_ROWS - sampledData.length, actualRowCount)
        sampledData.push(...sheetData.slice(0, sampleSize))
      }
      const rowsToProcess = Math.min(actualRowCount, CONFIG.MAX_PREVIEW_ROWS)
      const cleanSheetName = sanitizeTextForUTF8(sheetName)
      const sheetHeader = `\n=== Sheet: ${cleanSheetName} ===\n`
      content += sheetHeader
      contentSize += sheetHeader.length
      if (actualRowCount > 0) {
        const headers = sheetData[0] as unknown[]
        if (headers && headers.length > 0) {
          const headerRow = headers.map((h) => this.truncateCell(h)).join('\t')
          content += `${headerRow}\n${'-'.repeat(Math.min(80, headerRow.length))}\n`
          contentSize += headerRow.length + 82
        }
        let chunkContent = ''
        let chunkRowCount = 0
        for (let i = 1; i < rowsToProcess; i++) {
          const row = sheetData[i] as unknown[]
          if (row && row.length > 0) {
            const rowString = row.map((cell) => this.truncateCell(cell)).join('\t')
            chunkContent += `${rowString}\n`
            chunkRowCount++
            if (chunkRowCount >= CONFIG.ROWS_PER_CHUNK) {
              content += chunkContent
              contentSize += chunkContent.length
              chunkContent = ''
              chunkRowCount = 0
              if (contentSize > CONFIG.MAX_CONTENT_SIZE) { truncated = true; break }
            }
          }
        }
        if (chunkContent && contentSize < CONFIG.MAX_CONTENT_SIZE) {
          content += chunkContent
          contentSize += chunkContent.length
        }
        if (actualRowCount > rowsToProcess) {
          content += `\n[... ${actualRowCount.toLocaleString()} total rows, showing first ${rowsToProcess.toLocaleString()} ...]\n`
          truncated = true
        }
      } else {
        content += '[Empty sheet]\n'
      }
      if (contentSize > CONFIG.MAX_CONTENT_SIZE) {
        content += '\n[... Content truncated due to size limits ...]\n'
        truncated = true
        break
      }
    }
    logger.info(`XLSX parsing completed: ${sheetNames.length} sheets, ${totalRows} total rows, truncated: ${truncated}`)
    const cleanContent = sanitizeTextForUTF8(content).trim()
    return {
      content: cleanContent,
      metadata: { sheetCount: sheetNames.length, sheetNames, totalRows, truncated, sampledData: sampledData.slice(0, CONFIG.MAX_SAMPLE_ROWS), contentSize },
    }
  }

  private truncateCell(cell: unknown): string {
    if (cell === null || cell === undefined) return ''
    let cellStr = String(cell)
    if (cellStr.length > CONFIG.MAX_CELL_LENGTH) cellStr = `${cellStr.substring(0, CONFIG.MAX_CELL_LENGTH)}...`
    return sanitizeTextForUTF8(cellStr)
  }
}
