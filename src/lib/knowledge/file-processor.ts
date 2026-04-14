/**
 * File processing pipeline: parse -> chunk -> embed -> store
 * Processes uploaded files and stores embeddings for semantic search.
 */

import { parseBuffer } from "@/lib/file-parsers";
import { TextChunker } from "@/lib/chunkers/text-chunker";
import { StructuredDataChunker } from "@/lib/chunkers/structured-data-chunker";
import { JsonYamlChunker } from "@/lib/chunkers/json-yaml-chunker";
import { generateEmbeddings } from "@/lib/knowledge/embeddings";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

interface ProcessFileOptions {
  fileName: string;
  fileBuffer: Buffer;
  fileType: string;
  fileSize: number;
  userId: string;
}

interface ProcessResult {
  success: boolean;
  chunksStored: number;
  error?: string;
}

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function processFile(opts: ProcessFileOptions): Promise<ProcessResult> {
  const { fileName, fileBuffer, fileType, fileSize, userId } = opts;
  try {
    console.log(`[FileProcessor] Parsing ${fileName} (${fileType}, ${fileSize} bytes)`);
    const parsed = await parseBuffer(fileBuffer, fileType);
    if (!parsed.content || parsed.content.trim().length === 0) {
      return { success: false, chunksStored: 0, error: "No text content extracted from file" };
    }
    console.log(`[FileProcessor] Extracted ${parsed.content.length} chars from ${fileName}`);
    const chunks = await chunkContent(parsed.content, fileType);
    console.log(`[FileProcessor] Created ${chunks.length} chunks from ${fileName}`);
    if (chunks.length === 0) {
      return { success: false, chunksStored: 0, error: "No chunks created from file content" };
    }
    const chunkTexts = chunks.map((c) => c.text);
    console.log(`[FileProcessor] Generating embeddings for ${chunkTexts.length} chunks...`);
    const embeddings = await generateEmbeddings(chunkTexts);
    const supabase = getSupabaseAdmin();
    await supabase
      .from("file_embeddings")
      .delete()
      .eq("user_id", userId)
      .eq("file_name", fileName);
    const rows = chunks.map((chunk, i) => ({
      user_id: userId,
      file_name: fileName,
      file_type: fileType,
      file_size: fileSize,
      chunk_index: i,
      chunk_hash: crypto.createHash("md5").update(chunk.text).digest("hex"),
      content: chunk.text,
      content_length: chunk.text.length,
      token_count: chunk.tokenCount,
      embedding: JSON.stringify(embeddings[i]),
      metadata: chunk.metadata || {},
    }));
    const BATCH_SIZE = 50;
    let stored = 0;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE);
      const { error } = await supabase.from("file_embeddings").insert(batch);
      if (error) {
        console.error(`[FileProcessor] Error inserting batch ${i}:`, error.message);
        throw error;
      }
      stored += batch.length;
    }
    console.log(`[FileProcessor] Stored ${stored} embeddings for ${fileName}`);
    return { success: true, chunksStored: stored };
  } catch (error) {
    console.error(`[FileProcessor] Failed to process ${fileName}:`, error);
    return {
      success: false,
      chunksStored: 0,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function chunkContent(
  content: string,
  fileType: string
): Promise<Array<{ text: string; tokenCount: number; metadata: Record<string, unknown> }>> {
  if (["csv", "xlsx", "xls", "tsv"].includes(fileType)) {
    const chunks = await StructuredDataChunker.chunkStructuredData(content, { chunkSize: 1024 });
    return chunks.map((c) => ({ text: c.text, tokenCount: c.tokenCount, metadata: c.metadata }));
  }
  if (["json", "yaml", "yml"].includes(fileType)) {
    const chunker = new JsonYamlChunker({ chunkSize: 1024 });
    const chunks = await chunker.chunk(content);
    return chunks.map((c) => ({ text: c.text, tokenCount: c.tokenCount, metadata: c.metadata }));
  }
  const chunker = new TextChunker({ chunkSize: 1024, chunkOverlap: 200, minCharactersPerChunk: 100 });
  const chunks = await chunker.chunk(content);
  return chunks.map((c) => ({ text: c.text, tokenCount: c.tokenCount, metadata: c.metadata }));
}

export async function searchFileEmbeddings(
  userId: string,
  queryEmbedding: number[],
  opts: { limit?: number; fileName?: string } = {}
): Promise<Array<{ content: string; fileName: string; fileType: string; similarity: number; metadata: Record<string, unknown> }>> {
  const supabase = getSupabaseAdmin();
  const limit = opts.limit || 10;
  const query = supabase.rpc("search_file_embeddings", {
    query_embedding: JSON.stringify(queryEmbedding),
    match_user_id: userId,
    match_count: limit,
  });
  const { data, error } = await query;
  if (error) {
    console.error("[FileProcessor] Search error:", error.message);
    throw error;
  }
  return (data || []).map((row: any) => ({
    content: row.content,
    fileName: row.file_name,
    fileType: row.file_type,
    similarity: row.similarity,
    metadata: row.metadata || {},
  }));
}
