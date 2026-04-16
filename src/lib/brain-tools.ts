/**
 * Brain file tools for chat integration.
 *
 * Wire into chat-tools.ts:
 * 1. import { BRAIN_FILE_TOOLS, executeBrainFileTool } from "@/lib/brain-tools";
 * 2. Add ...BRAIN_FILE_TOOLS to the CHAT_TOOLS array
 * 3. Add cases to _executeTool switch:
 *    case "brain_search_files":
 *    case "brain_list_files":
 *      return executeBrainFileTool(name, args, ctx);
 */

import type { ToolContext } from "@/lib/chat-tools";

export const BRAIN_FILE_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "brain_search_files",
      description:
        "Semantically search the user's uploaded Brain files. Uses vector embeddings to find relevant content across all file types (PDF, DOCX, XLSX, CSV, TXT, HTML, JSON, YAML, PPTX, etc). Returns matching text chunks with file names and similarity scores. Use this when the user asks about information in their uploaded files or wants to find something across their documents.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Natural language search query to find relevant content in the user's files.",
          },
          limit: {
            type: "number",
            description:
              "Maximum number of results to return (default: 10, max: 30).",
          },
          file_type: {
            type: "string",
            description:
              "Optional: filter results by file extension (e.g., 'pdf', 'docx', 'xlsx', 'csv').",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "brain_list_files",
      description:
        "List all files uploaded to the user's Brain. Shows file names, types, sizes, processing status, chunk counts, and (when a file is in error state) the exact error message so you can diagnose ingestion failures. Use this to see what files are available for search.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["all", "ready", "processing", "error"],
            description: "Filter by processing status (default: 'all').",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "brain_reprocess_file",
      description:
        "Retry ingestion for a Brain file that is stuck in 'error' or 'processing' state. Re-downloads the file from storage and re-runs parse → chunk → embed → store. Use this after a transient failure (embedding rate limit, serverless timeout, malformed PDF recovery) or when the user asks to retry a file. Identify the file by either id (preferred) or file_name.",
      parameters: {
        type: "object",
        properties: {
          id: {
            type: "string",
            description: "Brain file UUID (preferred — unambiguous).",
          },
          file_name: {
            type: "string",
            description:
              "File name to reprocess. Used only when id is not provided. Matches the most recent row with this name.",
          },
        },
      },
    },
  },
];

export async function executeBrainFileTool(
  name: string,
  args: Record<string, unknown>,
  ctx?: ToolContext
): Promise<string> {
  if (!ctx) return "Internal error: no database context.";

  switch (name) {
    case "brain_search_files": {
      const query = args.query as string;
      if (!query) return "Error: query is required.";
      const limit = Math.min(Number(args.limit) || 10, 30);
      const fileType = args.file_type as string | undefined;

      try {
        const { generateSearchEmbedding } = await import(
          "@/lib/knowledge/embeddings"
        );
        const { searchFileEmbeddings } = await import(
          "@/lib/knowledge/file-processor"
        );

        const embedding = await generateSearchEmbedding(query);
        const results = await searchFileEmbeddings(ctx.userId, embedding, {
          limit,
        });

        let filtered = results;
        if (fileType) {
          filtered = results.filter((r) => r.fileType === fileType);
        }

        if (filtered.length === 0) {
          return (
            "No matching content found in Brain files." +
            (fileType ? ` (filtered by type: ${fileType})` : "")
          );
        }

        const formatted = filtered
          .map(
            (r, i) =>
              `[${i + 1}] ${r.fileName} (${r.fileType}) \u2014 similarity: ${(r.similarity * 100).toFixed(1)}%\n${r.content.slice(0, 500)}${r.content.length > 500 ? "..." : ""}`
          )
          .join("\n\n---\n\n");

        return `Found ${filtered.length} results for "${query}":\n\n${formatted}`;
      } catch (err) {
        console.error("[BrainSearch] Error:", err);
        return `Search failed: ${serializeErr(err)}`;
      }
    }

    case "brain_list_files": {
      const status = (args.status as string) || "all";

      try {
        let query = ctx.supabase
          .from("brain_files")
          .select("id, file_name, file_size, file_type, status, chunks_count, error_message, created_at")
          .eq("user_id", ctx.userId)
          .order("created_at", { ascending: false });

        if (status !== "all") {
          query = query.eq("status", status);
        }

        const { data, error } = await query;

        if (error) {
          // Supabase PostgrestError isn't an Error instance — extract message explicitly
          const msg = error.message || JSON.stringify(error);
          console.error("[BrainList] Supabase error:", error);
          return `Failed to list files: ${msg}${error.code ? ` (code ${error.code})` : ""}`;
        }
        if (!data || data.length === 0) {
          return (
            "No files found in Brain." +
            (status !== "all" ? ` (status filter: ${status})` : "")
          );
        }

        const formatSize = (bytes: number) => {
          if (bytes < 1024) return `${bytes}B`;
          if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
          return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
        };

        const lines = data.map((f) => {
          const base = `\u2022 ${f.file_name} (${f.file_type?.split("/").pop() || "unknown"}, ${formatSize(f.file_size)}) \u2014 ${f.status}${f.chunks_count ? ` (${f.chunks_count} chunks)` : ""} [id=${f.id}]`;
          if (f.status === "error" && f.error_message) {
            return `${base}\n  error: ${f.error_message}`;
          }
          return base;
        });

        return `Brain files (${data.length}):\n${lines.join("\n")}`;
      } catch (err) {
        console.error("[BrainList] Error:", err);
        return `Failed to list files: ${serializeErr(err)}`;
      }
    }

    case "brain_reprocess_file": {
      const id = args.id as string | undefined;
      const fileName = args.file_name as string | undefined;
      if (!id && !fileName) {
        return "Error: provide either id or file_name.";
      }

      try {
        // Resolve the file row
        let fileRow: { id: string; file_name: string; file_size: number; storage_path: string } | null = null;
        if (id) {
          const { data, error } = await ctx.supabase
            .from("brain_files")
            .select("id, file_name, file_size, storage_path")
            .eq("id", id)
            .eq("user_id", ctx.userId)
            .maybeSingle();
          if (error) return `Failed to look up file: ${serializeErr(error)}`;
          fileRow = data;
        } else {
          const { data, error } = await ctx.supabase
            .from("brain_files")
            .select("id, file_name, file_size, storage_path")
            .eq("user_id", ctx.userId)
            .eq("file_name", fileName!)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (error) return `Failed to look up file: ${serializeErr(error)}`;
          fileRow = data;
        }
        if (!fileRow) {
          return `No Brain file found matching ${id ? `id=${id}` : `file_name="${fileName}"`}.`;
        }

        // Download + reprocess inline. We don't need the HTTP endpoint from
        // within the chat tool — we can call processFile directly.
        const { createClient } = await import("@supabase/supabase-js");
        const admin = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        await admin
          .from("brain_files")
          .update({
            status: "processing",
            error_message: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", fileRow.id);

        const { data: blob, error: dlErr } = await admin.storage
          .from("brain-files")
          .download(fileRow.storage_path);
        if (dlErr || !blob) {
          const msg = dlErr?.message || "Failed to download file";
          await admin
            .from("brain_files")
            .update({ status: "error", error_message: `[storage] ${msg}`, updated_at: new Date().toISOString() })
            .eq("id", fileRow.id);
          return `Reprocess failed: [storage] ${msg}`;
        }
        const buffer = Buffer.from(await blob.arrayBuffer());
        const ext =
          fileRow.storage_path.split(".").pop()?.toLowerCase() ||
          fileRow.file_name.split(".").pop()?.toLowerCase() ||
          "bin";

        const { processFile } = await import("@/lib/knowledge/file-processor");
        const result = await processFile({
          fileName: fileRow.file_name,
          fileBuffer: buffer,
          fileType: ext,
          fileSize: fileRow.file_size,
          userId: ctx.userId,
        });

        await admin
          .from("brain_files")
          .update({
            status: result.success ? "ready" : "error",
            error_message: result.error || null,
            chunks_count: result.chunksStored,
            updated_at: new Date().toISOString(),
          })
          .eq("id", fileRow.id);

        if (result.success) {
          return `Reprocessed "${fileRow.file_name}" successfully — ${result.chunksStored} chunks stored${result.pageCount ? ` (${result.pageCount} pages)` : ""}.`;
        }
        return `Reprocess failed for "${fileRow.file_name}"${result.phase ? ` at phase=${result.phase}` : ""}: ${result.error || "unknown error"}`;
      } catch (err) {
        console.error("[BrainReprocess] Error:", err);
        return `Reprocess failed: ${serializeErr(err)}`;
      }
    }

    default:
      return `Unknown brain tool: ${name}`;
  }
}

// Supabase PostgrestError and other plain-object errors don't stringify well.
// This returns a human-readable string for any thrown value.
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
      return bits.join(" ");
    }
    try { return JSON.stringify(err); } catch { return String(err); }
  }
  return String(err);
}
