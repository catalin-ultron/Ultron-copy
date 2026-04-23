/**
 * Skill Execution Engine — runs a skill as a sub-agent with full tool access.
 *
 * 1. Loads the skill (SKILL.md + metadata)
 * 2. Builds session context (profile + memories)
 * 3. Runs the Claude agent loop with skill-specific tools
 * 4. Auto-saves memory + activity after completion
 * 5. Parallel tool execution when Claude returns multiple tool_use blocks
 * 6. Concurrency control — max 2 parallel Anthropic API calls to avoid TPM limits
 * 7. Retry on 429 rate limits with exponential backoff
 * 8. Progress callback — streams skill activity back to the caller (SSE in chat)
 */

import { loadSkill } from "./registry";
import { getToolDefinitions, executeTool } from "./tools";
import { SYSTEM_TOOLS } from "./types";
import type { ToolName, SessionContext } from "./types";
import { createClient } from "@supabase/supabase-js";
import { buildIntegrationStatusBlock, toolPassesConnectionGate } from "@/lib/chat-tools";

// ─── Constants ───────────────────────────────────────────────────────────────

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MAX_CONCURRENT_SKILLS = 2;
const ANTHROPIC_TIMEOUT_MS = 180000; // 3 minutes — complex skills (multi-canvas, deep research) need time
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
  /** Accumulated token usage across all turns for billing */
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
    model: string;
  };
}

/** Callback for streaming skill progress to the caller (e.g. chat SSE) */
export type SkillProgressCallback = (event: SkillProgressEvent) => void;

export interface SkillProgressEvent {
  type: "status" | "tool_start" | "tool_end" | "turn" | "error" | "git_branch" | "git_diff" | "preview_url";
  skillId: string;
  message: string;
  /** Tool name, if this is a tool event */
  tool?: string;
  /** Turn number within the skill loop */
  turn?: number;
  maxTurns?: number;
  /** git_branch event payload */
  gitBranch?: { branch: string; baseBranch: string; repo: string };
  /** git_diff event payload */
  gitDiff?: { added: number; removed: number };
  /** preview_url event payload */
  previewUrl?: string;
}

// ─── Concurrency Semaphore ───────────────────────────────────────────────────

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

export async function buildSessionContext(
  userId: string,
  workspaceCode: string,
  objective?: string
): Promise<SessionContext> {
  const appUrl = getAppUrl();
  const headers = internalHeaders(workspaceCode);

  const [profileRes, recentRes, keyRes] = await Promise.all([
    fetch(`${appUrl}/api/profile`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(10000),
    }).catch(() => null),

    fetch(`${appUrl}/api/mc/memory`, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "list", limit: 10, userId }),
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
 * @param params.onProgress - Optional callback for streaming skill activity
 *   back to the caller. In the chat route, this pushes SSE events so the user
 *   sees what the skill is doing in real time.
 */
export async function runSkillMission(params: {
  skillId: string;
  objective: string;
  userId: string;
  workspaceCode: string;
  conversationContext?: string;
  onProgress?: SkillProgressCallback;
}): Promise<MissionResult> {
  const { skillId, objective, userId, workspaceCode, conversationContext, onProgress } = params;

  const skill = loadSkill(skillId);
  const emit = onProgress || (() => {});

  emit({
    type: "status",
    skillId,
    message: `Queuing skill "${skill.name}" (${_activeSkills}/${MAX_CONCURRENT_SKILLS} active)`,
  });

  await acquireSlot();

  emit({
    type: "status",
    skillId,
    message: `Starting "${skill.name}"...`,
  });

  try {
    return await _executeSkill(skill, objective, userId, workspaceCode, conversationContext, emit);
  } finally {
    releaseSlot();
  }
}

async function _executeSkill(
  skill: ReturnType<typeof loadSkill>,
  objective: string,
  userId: string,
  workspaceCode: string,
  conversationContext: string | undefined,
  emit: SkillProgressCallback
): Promise<MissionResult> {
  emit({
    type: "tool_start",
    skillId: skill.id,
    message: "Loading profile, memories, and context",
    tool: "load_context",
  });

  const sessionContext = await buildSessionContext(userId, workspaceCode, objective);

  emit({
    type: "tool_end",
    skillId: skill.id,
    message: "Context loaded",
    tool: "load_context",
  });

  // Layer A: integration status block — skills also need to know what's
  // connected so they don't waste turns firing tools against unconnected
  // providers (send_email, notion_action, etc. would silently fail).
  let integrationStatus = "";
  try {
    const adminDb = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    integrationStatus = await buildIntegrationStatusBlock({ supabase: adminDb, userId });
  } catch (err) {
    console.warn("[Skill Engine] integration status block failed:", err instanceof Error ? err.message : String(err));
  }

  const systemPrompt = [
    skill.content,
    "\n\n## USER CONTEXT\n",
    `### Company Profile\n${sessionContext.profile}\n`,
    `### Recent Memories\n${sessionContext.recentMemories}\n`,
    `### Key Facts\n${sessionContext.keyMemories}`,
    integrationStatus,
  ].join("");

  const requestedToolNames: ToolName[] = Array.from(
    new Set([...skill.tools, ...SYSTEM_TOOLS])
  );

  // Layer B: drop integration-dependent tools for providers the user hasn't
  // connected. Keeps skills from wasting turns firing send_email /
  // notion_action / enrich_lead against unconnected providers.
  let connectedProviders = new Set<string>();
  try {
    const adminDbForGate = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: rows } = await adminDbForGate
      .from("integrations")
      .select("provider")
      .eq("user_id", userId)
      .eq("status", "active");
    connectedProviders = new Set((rows || []).map((r) => r.provider as string));
  } catch (err) {
    console.warn("[Skill Engine] connection gate read failed:", err instanceof Error ? err.message : String(err));
  }
  const allToolNames: ToolName[] = requestedToolNames.filter((name) =>
    toolPassesConnectionGate(name, connectedProviders)
  );
  const dropped = requestedToolNames.length - allToolNames.length;
  if (dropped > 0) {
    console.log(
      `[Skill Engine] ${skill.id}: dropped ${dropped} tools (unconnected providers); ` +
      `${allToolNames.length}/${requestedToolNames.length} retained`
    );
  }

  const tools = getToolDefinitions(allToolNames);

  let userMessage = `OBJECTIVE: ${objective}`;
  if (conversationContext) {
    userMessage += `\n\nCONVERSATION CONTEXT:\n${conversationContext}`;
  }

  const model = MODEL_MAP[skill.model] || skill.model || MODEL_MAP.sonnet;
  const maxTurns = skill.maxTurns;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }

  const toolContext = { userId, workspaceCode };
  const messages: Array<{ role: string; content: string | ContentBlock[] }> = [
    { role: "user", content: userMessage },
  ];

  let finalResult = "";

  // Track token usage across all turns for billing
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  for (let turn = 0; turn < maxTurns; turn++) {
    // Canvas-generating skills need more output budget for structured JSON
    const skillMaxTokens = skill.tags?.some(t => t === "blueprint" || t === "lead-magnet" || t === "deliverable") ? 8192 : 4096;

    const body: Record<string, unknown> = {
      model,
      max_tokens: skillMaxTokens,
      system: systemPrompt,
      messages,
    };

    if (tools.length > 0 && turn < maxTurns - 1) {
      body.tools = tools;
    }

    emit({
      type: "turn",
      skillId: skill.id,
      message: `${skill.name}: thinking (turn ${turn + 1}/${maxTurns})`,
      turn: turn + 1,
      maxTurns,
    });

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
        emit({
          type: "error",
          skillId: skill.id,
          message: `${skill.name}: rate limited, could not complete`,
        });
        throw new Error(
          `Rate limited by Anthropic API after retries. The skill "${skill.id}" could not complete. Try again in a moment.`
        );
      }
      throw new Error(`Anthropic API error ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const content: ContentBlock[] = data.content || [];
    const stopReason = data.stop_reason;

    // Accumulate token usage for billing
    if (data.usage) {
      totalInputTokens += data.usage.input_tokens || 0;
      totalOutputTokens += data.usage.output_tokens || 0;
    }

    const textBlocks = content.filter((b) => b.type === "text");
    const toolUseBlocks = content.filter((b) => b.type === "tool_use");

    if (stopReason === "tool_use" && toolUseBlocks.length > 0) {
      messages.push({ role: "assistant", content });

      // Emit tool start events with input summary
      for (const tb of toolUseBlocks) {
        const inputSummary = tb.input
          ? Object.values(tb.input).filter(v => typeof v === "string").map(v => (v as string).slice(0, 60)).join(", ").slice(0, 80)
          : "";
        emit({
          type: "tool_start",
          skillId: skill.id,
          message: inputSummary ? `${tb.name}: ${inputSummary}` : `Calling ${tb.name}`,
          tool: tb.name,
          turn: turn + 1,
        });
      }

      const toolResults = await Promise.all(
        toolUseBlocks.map(async (toolBlock) => {
          try {
            const result = await executeTool(
              toolBlock.name!,
              toolBlock.input || {},
              toolContext
            );

            const resultPreview = typeof result === "string" && result.length > 0
              ? result.slice(0, 60).replace(/\n/g, " ")
              : "done";
            emit({
              type: "tool_end",
              skillId: skill.id,
              message: `${toolBlock.name}: ${resultPreview}`,
              tool: toolBlock.name,
              turn: turn + 1,
            });

            return {
              type: "tool_result" as const,
              tool_use_id: toolBlock.id!,
              content: result,
            };
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.error(`[SkillEngine] Tool "${toolBlock.name}" failed: ${msg}`);

            emit({
              type: "error",
              skillId: skill.id,
              message: `${skill.name}: ${toolBlock.name} failed — ${msg.slice(0, 80)}`,
              tool: toolBlock.name,
            });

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

    finalResult = textBlocks.map((b) => b.text).join("\n\n");
    break;
  }

  if (!finalResult) {
    finalResult = `(Skill "${skill.id}" completed but returned empty response after ${maxTurns} turns)`;
  }

  // Auto-save memory
  let memorySaved = false;
  try {
    emit({
      type: "tool_start",
      skillId: skill.id,
      message: "Saving results to memory",
      tool: "save_memory",
    });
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

    emit({
      type: "tool_end",
      skillId: skill.id,
      message: "Memory saved",
      tool: "save_memory",
    });
  } catch {
    // best-effort
  }

  // Auto-log activity
  let activitiesLogged = false;
  try {
    emit({
      type: "tool_start",
      skillId: skill.id,
      message: "Logging activity",
      tool: "log_activity",
    });
    await executeTool(
      "log_activity",
      {
        title: `${skill.name} completed`,
        description: `Skill "${skill.name}" ran for objective: ${objective}`,
      },
      toolContext
    );
    activitiesLogged = true;

    emit({
      type: "tool_end",
      skillId: skill.id,
      message: "Activity logged",
      tool: "log_activity",
    });
  } catch {
    // best-effort
  }

  emit({
    type: "tool_end",
    skillId: skill.id,
    message: `${skill.name} complete`,
    tool: `${skill.id}_complete`,
  });

  return {
    result: finalResult,
    memorySaved,
    activitiesLogged,
    tokenUsage: {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      model: model,
    },
  };
}
