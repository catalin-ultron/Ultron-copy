/**
 * File processing pipeline: parse -> chunk -> embed -> store
 * Processes uploaded files and stores embeddings for semantic search.
 *
 * Errors are tagged with a phase prefix so operators can tell at a glance
 * whether the failure was in parsing, chunking, embedding, or the DB insert:
 *   [parse] / [chunk] / [embed] / [db] / [empty]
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
  phase?: "parse" | "chunk" | "embed" | "db" | "empty";
  pageCount?: number;
}

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function serializeErr(err: unknown): string {
  if (!err) return "Unknown error";
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (typeof err === "object") {
    const e = err as { message?: string; code?: string; details?: string; hint?: string };
    if (e.message) {
      const bits = [e.message];
      if (e.code) bits.push(`(code ${e.code})`);
      if (e.details) bits.push(`— ${e.details}`);
      if (e.hint) bits.push(`hint: ${e.hint}`);
      return bits.join(" ");
    }
    try { return JSON.stringify(err); } catch { return String(err); }
  }
  return String(err);
}

export async function processFile(opts: ProcessFileOptions): Promise<ProcessResult> {
  const { fileName, fileBuffer, fileType, fileSize, userId } = opts;
  const started = Date.now();

  // ── 1. Parse ──────────────────────────────────────────────────────────
  let parsed: { content: string; metadata?: Record<string, unknown> };
  try {
    console.log(`[FileProcessor] Parsing ${fileName} (${fileType}, ${fileSize} bytes)`);
    parsed = await parseBuffer(fileBuffer, fileType);
  } catch (error) {
    const msg = serializeErr(error);
    console.error(`[FileProcessor] [parse] ${fileName}:`, error);
    return { success: false, chunksStored: 0, phase: "parse", error: `[parse] ${msg}` };
  }

  const pageCount = (parsed.metadata?.pageCount as number | undefined) ?? undefined;

  if (!parsed.content || parsed.content.trim().length === 0) {
    const hint =
      fileType === "pdf"
        ? " (PDF may be image-only/scanned — OCR is not supported yet)"
        : "";
    return {
      success: false,
      chunksStored: 0,
      phase: "empty",
      pageCount,
      error: `[empty] No text content extracted from file${hint}`,
    };
  }
  console.log(`[FileProcessor] Extracted ${parsed.content.length} chars from ${fileName}${pageCount ? ` (${pageCount} pages)` : ""}`);

  // ── 2. Chunk ──────────────────────────────────────────────────────────
  let chunks: Array<{ text: string; tokenCount: number; metadata: Record<string, unknown> }>;
  try {
    chunks = await chunkContent(parsed.content, fileType);
  } catch (error) {
    console.error(`[FileProcessor] [chunk] ${fileName}:`, error);
    return { success: false, chunksStored: 0, phase: "chunk", error: `[chunk] ${serializeErr(error)}` };
  }
  console.log(`[FileProcessor] Created ${chunks.length} chunks from ${fileName}`);
  if (chunks.length === 0) {
    return { success: false, chunksStored: 0, phase: "chunk", error: "[chunk] No chunks created from file content" };
  }

  // ── 3. Embed ──────────────────────────────────────────────────────────
  const chunkTexts = chunks.map((c) => c.text);
  console.log(`[FileProcessor] Generating embeddings for ${chunkTexts.length} chunks...`);
  let embeddings: number[][];
  try {
    embeddings = await generateEmbeddings(chunkTexts);
  } catch (error) {
    console.error(`[FileProcessor] [embed] ${fileName}:`, error);
    return { success: false, chunksStored: 0, phase: "embed", error: `[embed] ${serializeErr(error)}` };
  }
  if (embeddings.length !== chunks.length) {
    return {
      success: false,
      chunksStored: 0,
      phase: "embed",
      error: `[embed] Embedding count mismatch: got ${embeddings.length}, expected ${chunks.length}`,
    };
  }

  // ── 4. DB insert ──────────────────────────────────────────────────────
  try {
    const supabase = getSupabaseAdmin();
    const { error: delErr } = await supabase
      .from("file_embeddings")
      .delete()
      .eq("user_id", userId)
      .eq("file_name", fileName);
    if (delErr) {
      console.warn(`[FileProcessor] [db] non-fatal delete error for ${fileName}:`, delErr.message);
    }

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
      // pgvector accepts '[1,2,3]' string form via supabase-js
      embedding: JSON.stringify(embeddings[i]),
      metadata: chunk.metadata || {},
    }));

    const BATCH_SIZE = 50;
    let stored = 0;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE);
      const { error } = await supabase.from("file_embeddings").insert(batch);
      if (error) {
        console.error(`[FileProcessor] [db] Error inserting batch ${i}:`, error.message);
        return {
          success: false,
          chunksStored: stored,
          phase: "db",
          error: `[db] ${serializeErr(error)} (batch offset ${i}, inserted ${stored}/${rows.length})`,
        };
      }
      stored += batch.length;
    }
    console.log(
      `[FileProcessor] Stored ${stored} embeddings for ${fileName} in ${Date.now() - started}ms`
    );
    return { success: true, chunksStored: stored, pageCount };
  } catch (error) {
    console.error(`[FileProcessor] [db] ${fileName}:`, error);
    return { success: false, chunksStored: 0, phase: "db", error: `[db] ${serializeErr(error)}` };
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
  return (data || []).map((row: { content: string; file_name: string; file_type: string; similarity: number; metadata?: Record<string, unknown> }) => ({
    content: row.content,
    fileName: row.file_name,
    fileType: row.file_type,
    similarity: row.similarity,
    metadata: row.metadata || {},
  }));
}
