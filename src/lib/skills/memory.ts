/**
 * Conversation Compression — shrinks long conversation history while preserving
 * all decisions, facts, and context that matter.
 *
 * Uses Claude Haiku to summarize old messages into concise bullet points,
 * keeping the most recent messages untouched for continuity.
 */

import type { CompressedMessage } from "./types";

// ─── Constants ───────────────────────────────────────────────────────────────

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const COMPRESSION_MODEL = "claude-haiku-4-5-20251001";
const DEFAULT_RECENT_MESSAGES = 6;

// ─── Types ───────────────────────────────────────────────────────────────────

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

// ─── Compression Prompt ──────────────────────────────────────────────────────

const COMPRESSION_SYSTEM_PROMPT = `You are a conversation compression engine. Your job is to distill a conversation history into the most compact, information-dense summary possible.

RULES:
- Keep ALL decisions and agreements made
- Keep ALL specific facts, numbers, names, dates, and identifiers
- Keep ALL user preferences, constraints, and requirements
- Keep the current state of any ongoing work or tasks
- Drop pleasantries, greetings, and social niceties
- Drop repetitive exploration that led to dead ends (just note "explored X — didn't work")
- Drop filler words and verbose explanations
- Format as concise bullet points grouped by topic
- Use short, direct language

OUTPUT FORMAT:
Return ONLY bullet points. No preamble, no summary header. Example:

- User company: Acme Corp, B2B SaaS, 50 employees
- ICP: mid-market companies, 200-2000 employees, US-based
- Discussed competitor Rival Inc — user considers them main threat
- User prefers formal tone in emails, no emojis
- Created 3 leads: John (Acme), Sara (Globex), Mike (Initech)
- Pipeline has 12 active deals, $340k total value
- User wants weekly briefings on Monday mornings`;

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Compress a conversation by summarizing older messages and keeping recent ones intact.
 *
 * @param messages - Full conversation history
 * @param options.maxRecentMessages - Number of recent messages to keep verbatim (default 6)
 * @param options.model - Model to use for compression (default Haiku)
 * @returns Compressed summary message + recent messages
 */
export async function compressConversation(
  messages: Message[],
  options?: { maxRecentMessages?: number; model?: string }
): Promise<{ compressed: CompressedMessage; recentMessages: Message[] }> {
  const maxRecent = options?.maxRecentMessages ?? DEFAULT_RECENT_MESSAGES;
  const model = options?.model ?? COMPRESSION_MODEL;

  // If conversation is short enough, no compression needed — return a minimal summary
  if (messages.length <= maxRecent) {
    return {
      compressed: {
        role: "system",
        content: "(No prior context — conversation just started.)",
        compressedCount: 0,
        compressedAt: new Date().toISOString(),
      },
      recentMessages: messages,
    };
  }

  // Split: old messages to compress, recent messages to keep
  const splitIndex = messages.length - maxRecent;
  const oldMessages = messages.slice(0, splitIndex);
  const recentMessages = messages.slice(splitIndex);

  // Format old messages for the compression model
  const conversationText = oldMessages
    .map((m) => {
      const label = m.role === "user" ? "USER" : m.role === "assistant" ? "ASSISTANT" : "SYSTEM";
      // Truncate very long messages to avoid blowing up the compression call
      const content =
        m.content.length > 2000 ? m.content.slice(0, 2000) + "... [truncated]" : m.content;
      return `[${label}]: ${content}`;
    })
    .join("\n\n");

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    // Fallback: return a basic compression without API call
    return {
      compressed: {
        role: "system",
        content: `(Compressed ${oldMessages.length} messages — API key unavailable for smart compression.)`,
        compressedCount: oldMessages.length,
        compressedAt: new Date().toISOString(),
      },
      recentMessages,
    };
  }

  try {
    const res = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: COMPRESSION_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: `Compress this conversation (${oldMessages.length} messages) into key facts and decisions:\n\n${conversationText}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Compression API error ${res.status}: ${errText.slice(0, 200)}`);
    }

    const data = await res.json();
    const textBlocks = (data.content || []).filter(
      (b: { type: string }) => b.type === "text"
    );
    const summaryText = textBlocks
      .map((b: { text?: string }) => b.text || "")
      .join("\n");

    return {
      compressed: {
        role: "system",
        content: `## Conversation History (compressed from ${oldMessages.length} messages)\n\n${summaryText}`,
        compressedCount: oldMessages.length,
        compressedAt: new Date().toISOString(),
      },
      recentMessages,
    };
  } catch (err) {
    // Graceful degradation: return a basic note instead of failing
    return {
      compressed: {
        role: "system",
        content: `(Compressed ${oldMessages.length} messages — compression failed: ${err instanceof Error ? err.message : String(err)})`,
        compressedCount: oldMessages.length,
        compressedAt: new Date().toISOString(),
      },
      recentMessages,
    };
  }
}

// ─── 4-Layer Cascading Context Compression ──────────────────────────────────
//
// Inspired by Claude Code's context management. Each layer only runs if the
// previous one didn't bring the conversation under the token budget.
//
// Layer 1: Truncate oversized tool results (biggest offenders)
// Layer 2: Drop oldest messages from history
// Layer 3: Summarize old message groups into a compressed block
// Layer 4: Full LLM compression of the entire remaining conversation
//
// Token estimation uses chars/4 as a rough approximation.

/** Rough token estimate — 1 token ≈ 4 chars for English text */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function totalTokens(messages: Message[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
}

export interface CascadeCompressionOptions {
  /** Max token budget for the messages array (default 100k) */
  maxTokenBudget?: number;
  /** Max chars for a single tool result before truncation (default 1500) */
  maxToolResultChars?: number;
  /** Number of recent messages to always keep verbatim (default 10) */
  recentMessagesToKeep?: number;
  /** How many old messages to batch per summary group in layer 3 (default 6) */
  summaryGroupSize?: number;
}

export interface CascadeCompressionResult {
  messages: Message[];
  compressedContext: string;
  /** Which layers actually ran (1-indexed) */
  layersApplied: number[];
  /** Estimated tokens after compression */
  estimatedTokens: number;
}

/**
 * 4-layer cascading context compression. Each layer only fires if still over budget.
 */
export async function cascadeCompress(
  messages: Message[],
  options?: CascadeCompressionOptions,
): Promise<CascadeCompressionResult> {
  const maxBudget = options?.maxTokenBudget ?? 100_000;
  const maxToolChars = options?.maxToolResultChars ?? 1500;
  const recentKeep = options?.recentMessagesToKeep ?? 10;
  const groupSize = options?.summaryGroupSize ?? 6;
  const layersApplied: number[] = [];

  let working = messages.map((m) => ({ ...m })); // shallow clone

  // ── Layer 1: Truncate oversized tool results ──────────────────────────────
  // Tool results are the biggest offenders. They contain full API responses,
  // scraped HTML, search results, etc. Trim any message that looks like a
  // tool result (assistant messages with JSON-like content or very long content).
  if (totalTokens(working) > maxBudget) {
    layersApplied.push(1);
    for (const m of working) {
      if (m.content.length > maxToolChars) {
        // Heuristic: very long assistant messages or messages containing
        // JSON blobs / structured data are likely tool results.
        const isLikelyToolResult =
          m.role === "assistant" &&
          (m.content.startsWith("{") ||
            m.content.startsWith("[") ||
            m.content.includes("```") ||
            m.content.length > 4000);

        if (isLikelyToolResult) {
          m.content = m.content.slice(0, maxToolChars) + "\n...[truncated by context manager]";
        }
      }
    }
    console.log(`[cascade] Layer 1 (truncate tool results): ${totalTokens(working)} tokens`);
  }

  // ── Layer 2: Drop oldest messages ─────────────────────────────────────────
  // Keep the most recent N messages, drop everything before them.
  if (totalTokens(working) > maxBudget && working.length > recentKeep) {
    layersApplied.push(2);
    const dropped = working.splice(0, working.length - recentKeep);
    console.log(`[cascade] Layer 2 (drop oldest): dropped ${dropped.length} messages, ${totalTokens(working)} tokens remain`);
  }

  // ── Layer 3: Summarize old message groups ─────────────────────────────────
  // If still over budget, batch the oldest remaining messages into groups
  // and replace each group with a one-line summary (no LLM — rule-based).
  if (totalTokens(working) > maxBudget && working.length > 4) {
    layersApplied.push(3);
    // Protect the last few messages
    const protectedCount = Math.min(4, working.length);
    const compressible = working.slice(0, working.length - protectedCount);
    const protectedMsgs = working.slice(working.length - protectedCount);

    const summaries: Message[] = [];
    for (let i = 0; i < compressible.length; i += groupSize) {
      const group = compressible.slice(i, i + groupSize);
      // Rule-based summary: first 100 chars of each message
      const bullets = group.map((m) => {
        const label = m.role === "user" ? "User" : "Assistant";
        const snippet = m.content.slice(0, 100).replace(/\n/g, " ");
        return `- ${label}: ${snippet}${m.content.length > 100 ? "..." : ""}`;
      });
      summaries.push({
        role: "assistant",
        content: `[Summarized ${group.length} messages]\n${bullets.join("\n")}`,
      });
    }

    working = [...summaries, ...protectedMsgs];
    console.log(`[cascade] Layer 3 (summarize groups): ${summaries.length} summary blocks, ${totalTokens(working)} tokens`);
  }

  // ── Layer 4: Full LLM compression ─────────────────────────────────────────
  // Last resort: call Haiku to compress everything into a dense summary.
  let compressedContext = "";
  if (totalTokens(working) > maxBudget) {
    layersApplied.push(4);
    console.log(`[cascade] Layer 4 (LLM compression): invoking Haiku...`);

    try {
      const { compressed, recentMessages } = await compressConversation(
        working,
        { maxRecentMessages: Math.min(recentKeep, working.length) }
      );

      if (compressed.compressedCount > 0) {
        compressedContext = compressed.content;
        working = recentMessages;
        console.log(`[cascade] Layer 4: compressed ${compressed.compressedCount} messages, ${totalTokens(working)} tokens remain`);
      }
    } catch (err) {
      console.warn("[cascade] Layer 4 failed:", err);
      // If LLM compression fails, hard-trim as last resort
      if (working.length > 4) {
        working = working.slice(-4);
      }
    }
  }

  return {
    messages: working,
    compressedContext,
    layersApplied,
    estimatedTokens: totalTokens(working),
  };
}
