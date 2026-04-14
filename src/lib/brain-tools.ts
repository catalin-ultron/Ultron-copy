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
        "List all files uploaded to the user's Brain. Shows file names, types, sizes, processing status, and chunk counts. Use this to see what files are available for search.",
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
          .select("id, file_name, file_size, file_type, status, chunks_count, created_at")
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

        const lines = data.map(
          (f) =>
            `\u2022 ${f.file_name} (${f.file_type?.split("/").pop() || "unknown"}, ${formatSize(f.file_size)}) \u2014 ${f.status}${f.chunks_count ? ` (${f.chunks_count} chunks)` : ""}`
        );

        return `Brain files (${data.length}):\n${lines.join("\n")}`;
      } catch (err) {
        console.error("[BrainList] Error:", err);
        return `Failed to list files: ${serializeErr(err)}`;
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
