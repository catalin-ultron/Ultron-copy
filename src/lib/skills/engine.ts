/**
 * Skill Execution Engine — runs a skill as a sub-agent with full tool access.
 *
 * Merges the mission-engine agent loop with the skills system:
 * 1. Loads the skill (SKILL.md + metadata)
 * 2. Builds session context (profile + memories)
 * 3. Runs the Claude agent loop with skill-specific tools
 * 4. Auto-saves memory + activity after completion
 * 5. Parallel tool execution when Claude returns multiple tool_use blocks
 * 6. Concurrency control — max 2 parallel Anthropic API calls to avoid TPM limits
 * 7. Retry on 429 rate limits with exponential backoff
 */

import { loadSkill } from "./registry";
import { getToolDefinitions, executeTool } from "./tools";
import { SYSTEM_TOOLS } from "./types";
import type { ToolName, SessionContext } from "./types";

// ─── Constants ───────────────────────────────────────────────────────────────

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MAX_CONCURRENT_SKILLS = 2;
const ANTHROPIC_TIMEOUT_MS = 60000; // 60s — heavy research skills need room
const MODEL_MAP: Record<string, string> = {
  haiku: "claude-haiku-4-5-20251001",
  sonnet: "claude-sonnet-4-6",
  opus: "claude-opus-4-6",
};

// ─── Concurrency Semaphore ───────────────────────────────────────────────────
// Limits parallel Anthropic API calls across all skill executions to avoid
// TPM rate limits. Skills queued beyond MAX_CONCURRENT_SKILLS wait.

let _activeSkills = 0;
const _waitQueue: Array<() => void> = [];

async function acquireSlot(): Promise<void> {
  if (_activeSkills < MAX_CONCURRENT_SKILLS) {
    _activeSkills++;
    return;
  }
  return new Promise<void>((resolve) => {
    _waitQueue.push(() => {
      _activeSkills++;
      resolve();
    });
  });
}

function releaseSlot(): void {
  _activeSkills--;
  const next = _waitQueue.shift();
  if (next) next();
}

/**
 * Fetch with retry on 429 (rate limit).
 * Respects retry-after header, falls back to exponential backoff.
 */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxRetries = 2
): Promise<Response> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(url, init);
    if (res.status === 429 && attempt < maxRetries) {
      const retryAfter = parseInt(res.headers.get("retry-after") || "", 10);
      const delay = retryAfter > 0 ? retryAfter * 1000 : (attempt + 1) * 2000;
      console.warn(
        `[SkillEngine] Rate limited (429), retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`
      );
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }
    return res;
  }
  return fetch(url, init);
}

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
 * Acquires a concurrency slot (max 2 parallel) before starting the Claude
 * agent loop. Retries on 429 rate limits. Releases the slot when done.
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

  // 2. Acquire concurrency slot (blocks if 2+ skills already running)
  console.log(
    `[SkillEngine] Skill "${skillId}" waiting for slot (${_activeSkills}/${MAX_CONCURRENT_SKILLS} active)`
  );
  await acquireSlot();
  console.log(`[SkillEngine] Skill "${skillId}" acquired slot, starting execution`);

  try {
    return await _executeSkill(skill, objective, userId, workspaceCode, conversationContext);
  } finally {
    releaseSlot();
    console.log(
      `[SkillEngine] Skill "${skillId}" released slot (${_activeSkills}/${MAX_CONCURRENT_SKILLS} active)`
    );
  }
}

async function _executeSkill(
  skill: ReturnType<typeof loadSkill>,
  objective: string,
  userId: string,
  workspaceCode: string,
  conversationContext?: string
): Promise<MissionResult> {
  // 3. Build session context
  const sessionContext = await buildSessionContext(userId, workspaceCode, objective);

  // 4. Build system prompt
  const systemPrompt = [
    skill.content,
    "\n\n## USER CONTEXT\n",
    `### Company Profile\n${sessionContext.profile}\n`,
    `### Recent Memories\n${sessionContext.recentMemories}\n`,
    `### Key Facts\n${sessionContext.keyMemories}`,
  ].join("");

  // 5. Get tool definitions
  const allToolNames: ToolName[] = Array.from(
    new Set([...skill.tools, ...SYSTEM_TOOLS])
  );
  const tools = getToolDefinitions(allToolNames);

  // 6. Build user message
  let userMessage = `OBJECTIVE: ${objective}`;
  if (conversationContext) {
    userMessage += `\n\nCONVERSATION CONTEXT:\n${conversationContext}`;
  }

  // 7. Resolve model
  const model = MODEL_MAP[skill.model] || skill.model || MODEL_MAP.sonnet;
  const maxTurns = skill.maxTurns;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }

  // 8. Agent loop with parallel tool execution
  const toolContext = { userId, workspaceCode };
  const messages: Array<{ role: string; content: string | ContentBlock[] }> = [
    { role: "user", content: userMessage },
  ];

  let finalResult = "";

  for (let turn = 0; turn < maxTurns; turn++) {
    const body: Record<string, unknown> = {
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages,
    };

    if (tools.length > 0 && turn < maxTurns - 1) {
      body.tools = tools;
    }

    console.log(`[SkillEngine] ${skill.id} turn ${turn + 1}/${maxTurns} (model: ${model})`);

    const res = await fetchWithRetry(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ANTHROPIC_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      if (res.status === 429) {
        throw new Error(
          `Rate limited by Anthropic API after retries. The skill "${skill.id}" could not complete. Try again in a moment.`
        );
      }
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
          try {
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
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.error(`[SkillEngine] Tool "${toolBlock.name}" failed: ${msg}`);
            return {
              type: "tool_result" as const,
              tool_use_id: toolBlock.id!,
              content: `Tool error: ${msg}`,
              is_error: true,
            };
          }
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
    break;
  }

  if (!finalResult) {
    finalResult = `(Skill "${skill.id}" completed but returned empty response after ${maxTurns} turns)`;
  }

  // 9. Auto-save memory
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

  // 10. Auto-log activity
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
