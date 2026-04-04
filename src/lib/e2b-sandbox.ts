/**
 * E2B Sandbox Runner for the Complex Execution Engine.
 *
 * Spins up a cloud sandbox with Claude Code CLI pre-installed,
 * executes a task prompt, and streams structured results back.
 */

import { Sandbox } from "@e2b/code-interpreter";
import type { CommandHandle } from "e2b";
import { createClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/encryption";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface SandboxOptions {
  /** The task / prompt to send to Claude Code inside the sandbox */
  task: string;
  /** Anthropic API key for Claude Code CLI */
  anthropicApiKey: string;
  /** LLM provider — "anthropic" (default) or "moonshot" for Kimi K2 */
  provider?: "anthropic" | "moonshot";
  /** Optional E2B template ID (defaults to env) */
  templateId?: string;
  /** Optional timeout in ms (default 20 min) */
  timeoutMs?: number;
  /** Optional additional MCP server configs (stdio or http) */
  mcpServers?: Record<string, McpServerConfig>;
  /** Workspace code for Ultron MCP auth */
  workspaceCode?: string;
  /** Task ID for linking L-tree nodes */
  taskId?: string;
  /** Ultron MCP endpoint URL (e.g. https://yourdomain.com/api/mcp) */
  ultronMcpUrl?: string;
  /** Secret for Ultron MCP auth */
  ultronMcpSecret?: string;
  /** System prompt text to append via --append-system-prompt */
  appendSystemPrompt?: string;
  /** Max LLM turns before Claude Code forces a result (default 50) */
  maxTurns?: number;
  /** Tool names to disallow, e.g. ["Task"] */
  disallowedTools?: string[];
  /** User's GitHub personal access token — injected as GITHUB_TOKEN env var */
  githubToken?: string;
}

/** stdio MCP server config */
export interface McpServerConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

export interface SandboxEvent {
  type: "status" | "text" | "tool_use" | "tool_result" | "error" | "done";
  content: string;
  /** Tool name when type is tool_use / tool_result */
  toolName?: string;
  /** Timestamp of the event */
  ts: number;
  /** Total cost in USD reported by Claude Code (field: total_cost_usd) */
  cost_usd?: number;
  /** Token usage aggregated across all models */
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    cacheReadInputTokens?: number;
    cacheCreationInputTokens?: number;
    webSearchRequests?: number;
  };
  /** Wall clock duration in ms */
  duration_ms?: number;
  /** Number of turns */
  num_turns?: number;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function stripEmojis(str: string): string {
  return str
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "") // surrogate pairs (emoji above U+FFFF)
    .replace(/[\u2600-\u27BF]/g, "")                 // misc symbols & dingbats
    .replace(/[\uFE00-\uFE0F]/g, "")                 // variation selectors
    .trim();
}

// ─── Claude Code output parser ──────────────────────────────────────────────

/**
 * Parse a single streaming JSON line from `claude --output-format stream-json --verbose`.
 * Returns one event, an array of events (assistant block with multiple content types),
 * or null if the line produces nothing useful.
 */
export function parseClaudeStreamLine(line: string): SandboxEvent | SandboxEvent[] | null {
  if (!line.trim()) return null;

  try {
    const obj = JSON.parse(line);

    switch (obj.type) {
      case "system": {
        // Suppress "init" — it's just Claude Code startup noise, our own status messages are better
        const sub = obj.subtype ?? "";
        if (sub === "init") return null;
        const content = typeof obj.message === "string" && obj.message !== sub
          ? obj.message
          : `Engine ${sub}`;
        return { type: "status", content, ts: Date.now() };
      }

      case "assistant": {
        // stream-json format: obj.message = { content: [{type:"text"|"tool_use", ...}] }
        const blocks = obj.message?.content;
        if (!Array.isArray(blocks)) return null;

        const events: SandboxEvent[] = [];
        for (const block of blocks) {
          if (block.type === "text" && block.text?.trim()) {
            events.push({ type: "text", content: stripEmojis(block.text), ts: Date.now() });
          } else if (block.type === "tool_use") {
            events.push({
              type: "tool_use",
              content: JSON.stringify(block.input ?? {}),
              toolName: block.name ?? "unknown",
              ts: Date.now(),
            });
          }
        }
        if (events.length === 0) return null;
        return events.length === 1 ? events[0] : events;
      }

      case "tool_result":
        return {
          type: "tool_result",
          content: typeof obj.content === "string"
            ? obj.content
            : JSON.stringify(obj.content ?? ""),
          toolName: obj.name ?? "unknown",
          ts: Date.now(),
        };

      case "result":
        return {
          type: "done",
          content: typeof obj.result === "string"
            ? stripEmojis(obj.result)
            : JSON.stringify(obj.result ?? ""),
          ts: Date.now(),
          // Claude Code reports cost as total_cost_usd (coreSchemas.ts → SDKResultSuccessSchema)
          cost_usd: typeof obj.total_cost_usd === "number" ? obj.total_cost_usd : undefined,
          usage: obj.usage
            ? {
                inputTokens: obj.usage.inputTokens,
                outputTokens: obj.usage.outputTokens,
                cacheReadInputTokens: obj.usage.cacheReadInputTokens,
                cacheCreationInputTokens: obj.usage.cacheCreationInputTokens,
                webSearchRequests: obj.usage.webSearchRequests,
              }
            : undefined,
          duration_ms: typeof obj.duration_ms === "number" ? obj.duration_ms : undefined,
          num_turns: typeof obj.num_turns === "number" ? obj.num_turns : undefined,
        };

      case "error":
        return { type: "error", content: obj.error ?? obj.message ?? "unknown error", ts: Date.now() };

      default:
        return null;
    }
  } catch {
    // Not JSON — treat as raw text (e.g. startup warnings)
    const trimmed = line.trim();
    if (!trimmed) return null;
    return { type: "text", content: trimmed, ts: Date.now() };
  }
}

// ─── Sandbox runner ─────────────────────────────────────────────────────────

/**
 * Create an E2B sandbox, bootstrap MCP servers, run Claude Code CLI,
 * and yield parsed events as they arrive.
 */
export async function* runSandbox(
  opts: SandboxOptions
): AsyncGenerator<SandboxEvent> {
  const templateId = opts.templateId || process.env.E2B_TEMPLATE_ID || "ultron-claude-code";
  const timeoutMs = opts.timeoutMs ?? 20 * 60 * 1000; // 20 minutes default

  yield { type: "status", content: "Spinning up cloud sandbox...", ts: Date.now() };

  const sandbox = await Sandbox.create(templateId, {
    apiKey: process.env.E2B_API_KEY,
    timeoutMs,
  });

  try {
    // Ensure .claude dir exists
    await sandbox.commands.run("mkdir -p /home/user/.claude", { timeoutMs: 5000 });

    // ── Build MCP config ─────────────────────────────────────────────────────
    const mcpServers: Record<string, unknown> = {};

    // ── 1. Remote HTTP MCPs (no Docker install needed — just URLs) ──────────

    // Context7 — up-to-date library docs for coding
    mcpServers.context7 = { type: "http", url: "https://mcp.context7.com/mcp" };

    // Ultron callback MCP — save_artifact, pause_and_ask, memory, call_integration, etc.
    if (opts.ultronMcpUrl) {
      mcpServers.ultron = {
        type: "http",
        url: opts.ultronMcpUrl,
        headers: {
          authorization: `Bearer ${opts.ultronMcpSecret || ""}`,
          "x-mcp-secret": opts.ultronMcpSecret || "",
        },
      };
    }

    // Composio — 250+ SaaS integrations (Airtable, Jira, Miro, Canva, HubSpot, Google, etc.)
    // This is the most important remote MCP: single gateway to hundreds of tools
    // URL format: /v3/mcp/{SERVER_ID}?user_id={workspaceCode}
    if (process.env.COMPOSIO_API_KEY && process.env.COMPOSIO_MCP_SERVER_ID) {
      const composioUserId = opts.workspaceCode || "default";
      mcpServers.composio = {
        type: "http",
        url: `https://backend.composio.dev/v3/mcp/${process.env.COMPOSIO_MCP_SERVER_ID}?user_id=${composioUserId}`,
        headers: { "x-api-key": process.env.COMPOSIO_API_KEY },
      };
    }

    // Apify — web scraping & browser automation at scale
    if (process.env.APIFY_API_TOKEN) {
      mcpServers.apify = {
        type: "http",
        url: "https://mcp.apify.com/",
        headers: { Authorization: `Bearer ${process.env.APIFY_API_TOKEN}` },
      };
    }

    // Tavily — web search optimized for AI agents
    if (process.env.TAVILY_API_KEY) {
      mcpServers.tavily = {
        type: "http",
        url: "https://mcp.tavily.com/mcp",
        headers: { "x-api-key": process.env.TAVILY_API_KEY },
      };
    }

    // ── Dynamic per-user MCPs ────────────────────────────────────────────────
    // Only load remote MCPs for services the user has actually connected.
    // Maps provider name (in integrations table) → remote MCP URL + auth header format.
    const PROVIDER_MCP_MAP: Record<string, { url: string; authHeader: string }> = {
      figma:      { url: "https://mcp.figma.com/mcp",              authHeader: "Authorization" },
      notion:     { url: "https://mcp.notion.com/mcp",             authHeader: "Authorization" },
      slack:      { url: "https://mcp.slack.com/mcp",              authHeader: "Authorization" },
      miro:       { url: "https://mcp.miro.com/",                  authHeader: "Authorization" },
      canva:      { url: "https://mcp.canva.com/mcp",              authHeader: "Authorization" },
      stripe:     { url: "https://mcp.stripe.com",                 authHeader: "Authorization" },
      linear:     { url: "https://mcp.linear.app/mcp",             authHeader: "Authorization" },
      asana:      { url: "https://mcp.asana.com/v2/mcp",           authHeader: "Authorization" },
      atlassian:  { url: "https://mcp.atlassian.com/v1/mcp",       authHeader: "Authorization" },
      sentry:     { url: "https://mcp.sentry.dev/mcp",             authHeader: "Authorization" },
      vercel:     { url: "https://mcp.vercel.com",                 authHeader: "Authorization" },
      supabase:   { url: "https://mcp.supabase.com/mcp",           authHeader: "Authorization" },
      cloudflare: { url: "https://bindings.mcp.cloudflare.com/mcp", authHeader: "Authorization" },
      monday:     { url: "https://mcp.monday.com/mcp",             authHeader: "Authorization" },
      intercom:   { url: "https://mcp.intercom.com/mcp",           authHeader: "Authorization" },
      posthog:    { url: "https://mcp.posthog.com/mcp",            authHeader: "Authorization" },
      webflow:    { url: "https://mcp.webflow.com/mcp",            authHeader: "Authorization" },
      make:       { url: "https://mcp.make.com",                   authHeader: "Authorization" },
    };

    if (opts.workspaceCode) {
      try {
        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // Find user from workspace code
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("workspace_code", opts.workspaceCode)
          .single();

        if (profile?.id) {
          // Fetch all active integrations for this user
          const { data: integrations } = await supabase
            .from("integrations")
            .select("provider, api_key_encrypted")
            .eq("user_id", profile.id)
            .eq("status", "active");

          for (const integration of integrations || []) {
            const mcpConfig = PROVIDER_MCP_MAP[integration.provider];
            if (!mcpConfig || !integration.api_key_encrypted) continue;

            try {
              const token = decrypt(integration.api_key_encrypted);
              mcpServers[integration.provider] = {
                type: "http",
                url: mcpConfig.url,
                headers: { [mcpConfig.authHeader]: `Bearer ${token}` },
              };
            } catch {
              // Decryption failed — skip this provider silently
            }
          }
        }
      } catch (err) {
        console.warn("[e2b-sandbox] Failed to load dynamic MCPs:", err instanceof Error ? err.message : String(err));
      }
    }

    // ── 2. Stdio MCPs (pre-installed in Docker image) ───────────────────────

    mcpServers.fetch = {
      command: "npx", args: ["-y", "@modelcontextprotocol/server-fetch"],
    };
    mcpServers.filesystem = {
      command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"],
    };
    mcpServers.memory = {
      command: "npx", args: ["-y", "@modelcontextprotocol/server-memory"],
    };
    mcpServers.puppeteer = {
      command: "npx", args: ["-y", "@modelcontextprotocol/server-puppeteer"],
      env: { PUPPETEER_EXECUTABLE_PATH: "/usr/bin/chromium" },
    };

    // GitHub — prefer user's personal token (passed from integrations), fall back to server env.
    const effectiveGhToken = opts.githubToken || process.env.GITHUB_TOKEN || process.env.GITHUB_PERSONAL_ACCESS_TOKEN;
    if (effectiveGhToken) {
      mcpServers.github = {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-github"],
        env: { GITHUB_PERSONAL_ACCESS_TOKEN: effectiveGhToken },
      };
    }

    // Brave search — requires key
    if (process.env.BRAVE_API_KEY) {
      mcpServers["brave-search"] = {
        command: "npx", args: ["-y", "@modelcontextprotocol/server-brave-search"],
        env: { BRAVE_API_KEY: process.env.BRAVE_API_KEY },
      };
    }

    // ── 3. Merge user-provided MCPs (overrides defaults) ────────────────────
    if (opts.mcpServers) {
      for (const [name, cfg] of Object.entries(opts.mcpServers)) {
        mcpServers[name] = cfg;
      }
    }

    yield { type: "status", content: `Configuring ${Object.keys(mcpServers).length} MCP servers...`, ts: Date.now() };

    // Write settings.json to enable all project MCPs
    await sandbox.files.write(
      "/home/user/.claude/settings.json",
      JSON.stringify({ enableAllProjectMcpServers: true }, null, 2)
    );

    // Write MCP config
    await sandbox.files.write(
      "/home/user/.claude.json",
      JSON.stringify({ mcpServers }, null, 2)
    );

    yield { type: "status", content: "Running Execution Engine...", ts: Date.now() };

    // Write task to a file to avoid shell escaping issues
    await sandbox.files.write("/tmp/task.txt", opts.task);

    // Write API key to file — avoids shell escaping issues with inline env vars
    await sandbox.files.write("/tmp/apikey", opts.anthropicApiKey);

    // Write system prompt file if provided
    if (opts.appendSystemPrompt) {
      await sandbox.files.write("/tmp/system.txt", opts.appendSystemPrompt);
    }

    // Inject user GitHub token into sandbox filesystem for git operations
    if (opts.githubToken) {
      await sandbox.files.write("/tmp/github_token", opts.githubToken);
      // Configure git to use token for HTTPS auth globally
      await sandbox.commands.run(
        `git config --global credential.helper store && echo "https://x-token:${opts.githubToken.replace(/"/g, "")}@github.com" > /home/user/.git-credentials && git config --global url."https://x-token:${opts.githubToken.replace(/"/g, "")}@github.com/".insteadOf "https://github.com/"`,
        { timeoutMs: 5000 }
      ).catch(() => {});
    }

    // Build env prefix for the command (provider-aware)
    const ghEnv = opts.githubToken ? ` GITHUB_TOKEN=${opts.githubToken.replace(/\s/g, "")}` : "";
    const envPrefix = opts.provider === "moonshot"
      ? `ANTHROPIC_API_KEY=$(cat /tmp/apikey) ANTHROPIC_BASE_URL=https://api.moonshot.ai/anthropic${ghEnv}`
      : `ANTHROPIC_API_KEY=$(cat /tmp/apikey)${ghEnv}`;

    // Build optional CLI flags
    const maxTurns = opts.maxTurns ?? 50;
    const disallowedToolsFlag = opts.disallowedTools && opts.disallowedTools.length > 0
      ? `--disallowedTools "${opts.disallowedTools.join(",")}"` : "";
    const systemPromptFlag = opts.appendSystemPrompt
      ? `--append-system-prompt "$(cat /tmp/system.txt)"` : "";

    // ── Real-time streaming via onStdout callback ────────────────────────────
    // We bridge the callback-based E2B API into the async generator using a
    // simple push queue + promise resolver pattern.
    const eventQueue: Array<SandboxEvent | null> = [];
    let eventWaiter: (() => void) | null = null;

    const pushEvent = (e: SandboxEvent | null) => {
      eventQueue.push(e);
      if (eventWaiter) {
        const w = eventWaiter;
        eventWaiter = null;
        w();
      }
    };

    // Line buffer: onStdout may deliver partial lines
    let lineBuffer = "";
    const onStdout = (data: string) => {
      lineBuffer += data;
      const lines = lineBuffer.split("\n");
      lineBuffer = lines.pop() ?? "";
      for (const line of lines) {
        const result = parseClaudeStreamLine(line);
        if (!result) continue;
        if (Array.isArray(result)) result.forEach(e => pushEvent(e));
        else pushEvent(result);
      }
    };

    // Start command in background — returns immediately, streams via onStdout
    const handle = await sandbox.commands.run(
      `${envPrefix} CI=1 IS_SANDBOX=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 claude --print --verbose --dangerously-skip-permissions --output-format stream-json --max-turns ${maxTurns} ${disallowedToolsFlag} ${systemPromptFlag} "$(cat /tmp/task.txt)" < /dev/null 2>&1`,
      { timeoutMs, background: true, onStdout }
    ) as unknown as CommandHandle;

    // When process finishes: flush buffer, check exit code, signal end
    handle.wait().then(result => {
      if (lineBuffer.trim()) {
        const r = parseClaudeStreamLine(lineBuffer);
        if (r) {
          if (Array.isArray(r)) r.forEach(e => pushEvent(e));
          else pushEvent(r);
        }
        lineBuffer = "";
      }
      if (result.exitCode !== 0) {
        const errMsg = (result as unknown as { stderr?: string; stdout?: string }).stderr?.trim()
          || (result as unknown as { stdout?: string }).stdout?.trim()
          || `Exit code ${result.exitCode}`;
        pushEvent({ type: "error", content: `[exit ${result.exitCode}] ${errMsg}`, ts: Date.now() });
      }
      pushEvent(null); // signal end of stream
    }).catch(err => {
      pushEvent({ type: "error", content: err instanceof Error ? err.message : String(err), ts: Date.now() });
      pushEvent(null);
    });

    // Yield events in real-time as they arrive from the sandbox
    while (true) {
      if (eventQueue.length > 0) {
        const event = eventQueue.shift()!;
        if (event === null) break; // process finished
        yield event;
      } else {
        // Wait for next event to arrive
        await new Promise<void>(r => { eventWaiter = r; });
      }
    }

    yield { type: "done", content: "Sandbox execution complete.", ts: Date.now() };
  } catch (err) {
    yield {
      type: "error",
      content: err instanceof Error ? err.message : String(err),
      ts: Date.now(),
    };
  } finally {
    await sandbox.kill().catch(() => {});
  }
}

// ─── Convenience: collect full result ───────────────────────────────────────

/**
 * Run a sandbox and collect all text output into a single string.
 * Returns the concatenated assistant text + final result.
 */
export async function runSandboxCollect(opts: SandboxOptions): Promise<{
  text: string;
  events: SandboxEvent[];
  error?: string;
}> {
  const events: SandboxEvent[] = [];
  const textParts: string[] = [];
  let error: string | undefined;

  for await (const event of runSandbox(opts)) {
    events.push(event);
    if (event.type === "text" || event.type === "done") {
      textParts.push(event.content);
    }
    if (event.type === "error") {
      error = event.content;
    }
  }

  return { text: textParts.join("\n"), events, error };
}
