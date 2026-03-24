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
