/**
 * Skill Execution Engine — runs a skill as a sub-agent with full tool access.
 *
 * Merges the mission-engine agent loop with the skills system:
 * 1. Loads the skill (SKILL.md + metadata)
 * 2. Builds session context (profile + memories)
 * 3. Runs the Claude agent loop with skill-specific tools
 * 4. Auto-saves memory + activity after completion
 * 5. Parallel tool execution when Claude returns multiple tool_use blocks
 */

import { loadSkill } from "./registry";
import { getToolDefinitions, executeTool } from "./tools";
import { SYSTEM_TOOLS } from "./types";
import type { ToolName, SessionContext } from "./types";

// ─── Constants ───────────────────────────────────────────────────────────────

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL_MAP: Record<string, string> = {
  haiku: "claude-haiku-4-5-20251001",
  sonnet: "claude-sonnet-4-6",
  opus: "claude-opus-4-6",
};

// ─── Types ───────────────────────────────────────────────────────────────────

interface ContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
}

export interface MissionResult {
  result: string;
  memorySaved: boolean;
  activitiesLogged: boolean;
}

// ─── Internal Helpers ────────────────────────────────────────────────────────

function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
  );
}

function internalHeaders(workspaceCode: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-webhook-secret": process.env.WEBHOOK_SECRET || "",
    "x-workspace-code": workspaceCode,
  };
}

// ─── Session Context Builder ─────────────────────────────────────────────────

/**
 * Build session context for a skill run.
 * Fetches Layer 1 profile + Layer 3 memories from Ultron's internal APIs.
 */
export async function buildSessionContext(
  userId: string,
  workspaceCode: string,
  objective?: string
): Promise<SessionContext> {
  const appUrl = getAppUrl();
  const headers = internalHeaders(workspaceCode);

  // Fetch profile, recent memories, and relevant memories in parallel
  // Layer 1: Profile (persistent, small) — loaded every time
  // Layer 3: Recent memories (last 10) + objective-relevant memories (semantic search)
  const [profileRes, recentRes, keyRes] = await Promise.all([
    fetch(`${appUrl}/api/profile`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(10000),
    }).catch(() => null),

    fetch(`${appUrl}/api/mc/memory`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "list",
        limit: 10,
        userId,
      }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => null),

    // Semantic search: if we have an objective, search for relevant memories
    // Otherwise fall back to "key facts" generic search
    fetch(`${appUrl}/api/mc/memory`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "search",
        query: objective || "key facts and important decisions",
        userId,
      }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => null),
  ]);

  // Parse responses with graceful fallbacks
  let profile = "No profile loaded.";
  let recentMemories = "No recent memories.";
  let keyMemories = "No key memories.";

  try {
    if (profileRes?.ok) {
      const data = await profileRes.json();
      profile = typeof data === "string" ? data : JSON.stringify(data);
    }
  } catch { /* fallback */ }

  try {
    if (recentRes?.ok) {
      const data = await recentRes.json();
      if (Array.isArray(data) && data.length > 0) {
        recentMemories = data
          .map((m: { text?: string; agent?: string; createdAt?: string }) =>
            `- [${m.agent || "system"}] ${m.text}`
          )
          .join("\n");
      }
    }
  } catch { /* fallback */ }

  try {
    if (keyRes?.ok) {
      const data = await keyRes.json();
      if (Array.isArray(data) && data.length > 0) {
        keyMemories = data
          .map((m: { text?: string }) => `- ${m.text}`)
          .join("\n");
      }
    }
  } catch { /* fallback */ }

  return { profile, recentMemories, keyMemories };
}

// ─── Skill Agent Loop ────────────────────────────────────────────────────────

/**
 * Run a skill as a sub-agent.
 *
 * This is similar to runAgent in mission-engine.ts but:
 * - Uses the skill's SKILL.md content as the system prompt
 * - Injects session context (profile + memories)
 * - Uses the skills tool system (with userId/workspaceCode context)
 * - Executes multiple tool_use blocks in parallel via Promise.all
 * - Auto-saves memory and logs activity after completion
 */
export async function runSkillMission(params: {
  skillId: string;
  objective: string;
  userId: string;
  workspaceCode: string;
  conversationContext?: string;
}): Promise<MissionResult> {
  const { skillId, objective, userId, workspaceCode, conversationContext } = params;

  // 1. Load skill
  const skill = loadSkill(skillId);

  // 2. Build session context (passes objective for relevant memory retrieval)
  const sessionContext = await buildSessionContext(userId, workspaceCode, objective);

  // 3. Build system prompt: skill content + user context
  const systemPrompt = [
    skill.content,
    "\n\n## USER CONTEXT\n",
    `### Company Profile\n${sessionContext.profile}\n`,
    `### Recent Memories\n${sessionContext.recentMemories}\n`,
    `### Key Facts\n${sessionContext.keyMemories}`,
  ].join("");

  // 4. Get tool definitions (skill tools + system tools)
  const allToolNames: ToolName[] = Array.from(
    new Set([...skill.tools, ...SYSTEM_TOOLS])
  );
  const tools = getToolDefinitions(allToolNames);

  // 5. Build user message
  let userMessage = `OBJECTIVE: ${objective}`;
  if (conversationContext) {
    userMessage += `\n\nCONVERSATION CONTEXT:\n${conversationContext}`;
  }

  // 6. Resolve model name — supports shorthand ("haiku", "sonnet", "opus") or full model IDs
  const model = MODEL_MAP[skill.model] || skill.model || MODEL_MAP.sonnet;
  const maxTurns = skill.maxTurns;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }

  // 7. Agent loop with parallel tool execution
  const toolContext = { userId, workspaceCode };
  const messages: Array<{ role: string; content: string | ContentBlock[] }> = [
    { role: "user", content: userMessage },
  ];

  let finalResult = "(Skill agent returned empty response)";

  for (let turn = 0; turn < maxTurns; turn++) {
    const body: Record<string, unknown> = {
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages,
    };

    // Include tools except on the last turn (force text response)
    if (tools.length > 0 && turn < maxTurns - 1) {
      body.tools = tools;
    }

    const res = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Anthropic API error ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const content: ContentBlock[] = data.content || [];
    const stopReason = data.stop_reason;

    const textBlocks = content.filter((b) => b.type === "text");
    const toolUseBlocks = content.filter((b) => b.type === "tool_use");

    if (stopReason === "tool_use" && toolUseBlocks.length > 0) {
      messages.push({ role: "assistant", content });

      // Execute ALL tool_use blocks in parallel
      const toolResults = await Promise.all(
        toolUseBlocks.map(async (toolBlock) => {
          const result = await executeTool(
            toolBlock.name!,
            toolBlock.input || {},
            toolContext
          );
          return {
            type: "tool_result" as const,
            tool_use_id: toolBlock.id!,
            content: result,
          };
        })
      );

      messages.push({
        role: "user",
        content: toolResults as unknown as ContentBlock[],
      });
      continue;
    }

    // Done — extract final text
    finalResult = textBlocks.map((b) => b.text).join("\n\n");
    if (!finalResult) finalResult = "(Skill agent returned empty response)";
    break;
  }

  // 8. Auto-save memory summarizing what was done
  let memorySaved = false;
  try {
    const memorySummary = finalResult.length > 500
      ? finalResult.slice(0, 500) + "..."
      : finalResult;

    await executeTool(
      "save_memory",
      {
        text: `[${skill.name}] Completed: ${objective}\n\nSummary: ${memorySummary}`,
        agent: skill.id,
        tags: ["skill-run", skill.category, skill.id],
      },
      toolContext
    );
    memorySaved = true;
  } catch {
    // Memory save is best-effort
  }

  // 9. Auto-log activity
  let activitiesLogged = false;
  try {
    await executeTool(
      "log_activity",
      {
        title: `${skill.name} completed`,
        description: `Skill "${skill.name}" ran for objective: ${objective}`,
      },
      toolContext
    );
    activitiesLogged = true;
  } catch {
    // Activity log is best-effort
  }

  return {
    result: finalResult,
    memorySaved,
    activitiesLogged,
  };
}
