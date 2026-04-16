import { existsSync } from 'fs'
import path from 'path'
const createLogger = (name: string) => ({
  info: (...args: unknown[]) => console.log(`[${name}]`, ...args),
  warn: (...args: unknown[]) => console.warn(`[${name}]`, ...args),
  error: (...args: unknown[]) => console.error(`[${name}]`, ...args),
});
import type { FileParseResult, FileParser, SupportedFileType } from './types'

const logger = createLogger('FileParser')

let parserInstances: Record<string, FileParser> | null = null

function getParserInstances(): Record<string, FileParser> {
  if (parserInstances === null) {
    parserInstances = {}
    try {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PdfParser } = require('./pdf-parser')
        parserInstances.pdf = new PdfParser()
      } catch (error) { logger.error('Failed to load PDF parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { CsvParser } = require('./csv-parser')
        parserInstances.csv = new CsvParser()
      } catch (error) { logger.error('Failed to load CSV parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { DocxParser } = require('./docx-parser')
        parserInstances.docx = new DocxParser()
      } catch (error) { logger.error('Failed to load DOCX parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { DocParser } = require('./doc-parser')
        parserInstances.doc = new DocParser()
      } catch (error) { logger.error('Failed to load DOC parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { TxtParser } = require('./txt-parser')
        parserInstances.txt = new TxtParser()
      } catch (error) { logger.error('Failed to load TXT parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { MdParser } = require('./md-parser')
        parserInstances.md = new MdParser()
      } catch (error) { logger.error('Failed to load MD parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { XlsxParser } = require('./xlsx-parser')
        parserInstances.xlsx = new XlsxParser()
        parserInstances.xls = new XlsxParser()
      } catch (error) { logger.error('Failed to load XLSX parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PptxParser } = require('./pptx-parser')
        parserInstances.pptx = new PptxParser()
        parserInstances.ppt = new PptxParser()
      } catch (error) { logger.error('Failed to load PPTX parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { HtmlParser } = require('./html-parser')
        parserInstances.html = new HtmlParser()
        parserInstances.htm = new HtmlParser()
      } catch (error) { logger.error('Failed to load HTML parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { parseJSON, parseJSONBuffer } = require('./json-parser')
        parserInstances.json = { parseFile: parseJSON, parseBuffer: parseJSONBuffer }
      } catch (error) { logger.error('Failed to load JSON parser:', error) }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { parseYAML, parseYAMLBuffer } = require('./yaml-parser')
        parserInstances.yaml = { parseFile: parseYAML, parseBuffer: parseYAMLBuffer }
        parserInstances.yml = { parseFile: parseYAML, parseBuffer: parseYAMLBuffer }
      } catch (error) { logger.error('Failed to load YAML parser:', error) }
    } catch (error) {
      logger.error('Error loading file parsers:', error)
    }
  }
  return parserInstances
}

export async function parseFile(filePath: string): Promise<FileParseResult> {
  try {
    if (!filePath) throw new Error('No file path provided')
    if (!existsSync(filePath)) throw new Error(`File not found: ${filePath}`)
    const extension = path.extname(filePath).toLowerCase().substring(1)
    logger.info('Attempting to parse file with extension:', extension)
    const parsers = getParserInstances()
    if (!Object.keys(parsers).includes(extension)) {
      throw new Error(`Unsupported file type: ${extension}. Supported types are: ${Object.keys(parsers).join(', ')}`)
    }
    const parser = parsers[extension]
    return await parser.parseFile(filePath)
  } catch (error) {
    logger.error('File parsing error:', error)
    throw error
  }
}

export async function parseBuffer(buffer: Buffer, extension: string): Promise<FileParseResult> {
  try {
    if (!buffer || buffer.length === 0) throw new Error('Empty buffer provided')
    if (!extension) throw new Error('No file extension provided')
    const normalizedExtension = extension.toLowerCase()
    logger.info('Attempting to parse buffer with extension:', normalizedExtension)
    const parsers = getParserInstances()
    if (!Object.keys(parsers).includes(normalizedExtension)) {
      throw new Error(`Unsupported file type: ${normalizedExtension}. Supported types are: ${Object.keys(parsers).join(', ')}`)
    }
    const parser = parsers[normalizedExtension]
    if (parser.parseBuffer) {
      return await parser.parseBuffer(buffer)
    }
    throw new Error(`Parser for ${normalizedExtension} does not support buffer parsing`)
  } catch (error) {
    logger.error('Buffer parsing error:', error)
    throw error
  }
}

export function isSupportedFileType(extension: string): extension is SupportedFileType {
  try {
    return Object.keys(getParserInstances()).includes(extension.toLowerCase())
  } catch (error) {
    logger.error('Error checking supported file type:', error)
    return false
  }
}

export type { FileParseResult, FileParser, SupportedFileType }
