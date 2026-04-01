/**
 * E2B Sandbox Runner for the Complex Execution Engine.
 *
 * Spins up a cloud sandbox with Claude Code CLI pre-installed,
 * executes a task prompt, and streams structured results back.
 */

import { Sandbox } from "@e2b/code-interpreter";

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
  /** Optional timeout in ms (default 5 min) */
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
      case "system":
        return {
          type: "status",
          content: typeof obj.message === "string" ? obj.message : (obj.subtype ?? "system"),
          ts: Date.now(),
        };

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
  const timeoutMs = opts.timeoutMs ?? 5 * 60 * 1000;

  yield { type: "status", content: "Spinning up cloud sandbox...", ts: Date.now() };

  const sandbox = await Sandbox.create(templateId, {
    apiKey: process.env.E2B_API_KEY,
    timeoutMs,
  });

  try {
    // Ensure .claude dir exists
    await sandbox.commands.run("mkdir -p /home/user/.claude", { timeoutMs: 5000 });

    // ── Build MCP config ─────────────────────────────────────────────────────
    // HTTP MCPs (external services)
    const mcpServers: Record<string, unknown> = {
      context7: {
        type: "http",
        url: "https://mcp.context7.com/mcp",
      },
    };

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

    // Stdio MCPs (pre-installed in Docker image)
    mcpServers.fetch = {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-fetch"],
    };
    mcpServers.filesystem = {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"],
    };
    mcpServers.memory = {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-memory"],
    };
    mcpServers.puppeteer = {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-puppeteer"],
      env: { PUPPETEER_EXECUTABLE_PATH: "/usr/bin/chromium" },
    };

    // GitHub MCP — only if token available
    if (process.env.GITHUB_TOKEN) {
      mcpServers.github = {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-github"],
        env: { GITHUB_TOKEN: process.env.GITHUB_TOKEN },
      };
    }

    // Brave search — only if key available
    if (process.env.BRAVE_API_KEY) {
      mcpServers["brave-search"] = {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-brave-search"],
        env: { BRAVE_API_KEY: process.env.BRAVE_API_KEY },
      };
    }

    // Slack — only if token available
    if (process.env.SLACK_BOT_TOKEN) {
      mcpServers.slack = {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-slack"],
        env: { SLACK_BOT_TOKEN: process.env.SLACK_BOT_TOKEN },
      };
    }

    // Notion — only if token available
    if (process.env.NOTION_API_TOKEN) {
      mcpServers.notion = {
        command: "npx",
        args: ["-y", "@notionhq/notion-mcp-server"],
        env: { OPENAPI_MCP_HEADERS: JSON.stringify({ Authorization: `Bearer ${process.env.NOTION_API_TOKEN}`, "Notion-Version": "2022-06-28" }) },
      };
    }

    // Stripe — only if key available
    if (process.env.STRIPE_SECRET_KEY) {
      mcpServers.stripe = {
        command: "npx",
        args: ["-y", "@stripe/mcp", "--tools=all"],
        env: { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY },
      };
    }

    // Composio — 250+ SaaS integrations (Airtable, Jira, Miro, Canva, HubSpot, etc.)
    if (process.env.COMPOSIO_API_KEY) {
      mcpServers.composio = {
        command: "npx",
        args: ["-y", "composio-core", "mcp"],
        env: { COMPOSIO_API_KEY: process.env.COMPOSIO_API_KEY },
      };
    }

    // Apify — web scraping & browser automation
    if (process.env.APIFY_API_TOKEN) {
      mcpServers.apify = {
        command: "npx",
        args: ["-y", "@anthropic-ai/mcp-apify"],
        env: { APIFY_API_TOKEN: process.env.APIFY_API_TOKEN },
      };
    }

    // Merge user-provided MCPs (overrides defaults)
    if (opts.mcpServers) {
      for (const [name, cfg] of Object.entries(opts.mcpServers)) {
        mcpServers[name] = cfg;
      }
    }

    yield { type: "status", content: "Configuring MCP servers...", ts: Date.now() };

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

    // Diagnostic: verify the built cli.js exists and can report its version
    const diagProc = await sandbox.commands.run(
      `bun --version 2>&1 && echo "---" && ls -lh /opt/claude-nexity/dist/cli.js 2>&1 && echo "---" && timeout 10 bun /opt/claude-nexity/dist/cli.js --version 2>&1; echo "DIAG_EXIT:$?"`,
      { timeoutMs: 20000 }
    );
    yield { type: "status", content: `DIAG: ${diagProc.stdout?.trim() || diagProc.stderr?.trim() || "(empty)"}`, ts: Date.now() };

    // Write API key to file — avoids shell escaping issues with inline env vars
    await sandbox.files.write("/tmp/apikey", opts.anthropicApiKey);

    // Build env prefix for the command (provider-aware)
    const envPrefix = opts.provider === "moonshot"
      ? `ANTHROPIC_API_KEY=$(cat /tmp/apikey) ANTHROPIC_BASE_URL=https://api.moonshot.ai/anthropic`
      : `ANTHROPIC_API_KEY=$(cat /tmp/apikey)`;

    const proc = await sandbox.commands.run(
      `${envPrefix} CI=1 IS_SANDBOX=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 claude --print --verbose --dangerously-skip-permissions --output-format stream-json "$(cat /tmp/task.txt)" < /dev/null 2>&1`,
      { timeoutMs }
    );

    if (proc.stdout?.trim()) {
      for (const line of proc.stdout.split("\n")) {
        const result = parseClaudeStreamLine(line);
        if (!result) continue;
        if (Array.isArray(result)) {
          for (const event of result) yield event;
        } else {
          yield result;
        }
      }
    }

    if (proc.exitCode !== 0) {
      const errMsg = proc.stderr?.trim() || proc.stdout?.trim() || `Exit code ${proc.exitCode}`;
      yield { type: "error", content: `[exit ${proc.exitCode}] ${errMsg}`, ts: Date.now() };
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
