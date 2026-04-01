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
  /** Optional E2B template ID (defaults to env) */
  templateId?: string;
  /** Optional timeout in ms (default 5 min) */
  timeoutMs?: number;
  /** Optional MCP server configs to inject */
  mcpServers?: Record<string, McpServerConfig>;
}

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

// ─── Claude Code output parser ──────────────────────────────────────────────

/**
 * Parse streaming JSON-line output from `claude --output-format stream-json`.
 * Each line is a JSON object with a `type` field.
 */
export function parseClaudeStreamLine(line: string): SandboxEvent | null {
  if (!line.trim()) return null;

  try {
    const obj = JSON.parse(line);

    switch (obj.type) {
      case "system":
        return { type: "status", content: obj.message ?? obj.subtype ?? "system", ts: Date.now() };

      case "assistant": {
        // assistant text content — message is an object with a .content array
        const contentBlocks = Array.isArray(obj.message?.content)
          ? obj.message.content
          : Array.isArray(obj.message)
            ? obj.message
            : [];
        const text = contentBlocks
          .filter((b: { type: string }) => b.type === "text")
          .map((b: { text: string }) => b.text)
          .join("");
        if (!text) return null;
        return { type: "text", content: text, ts: Date.now() };
      }

      case "tool_use":
        return {
          type: "tool_use",
          content: JSON.stringify(obj.input ?? {}),
          toolName: obj.name ?? "unknown",
          ts: Date.now(),
        };

      case "tool_result":
        return {
          type: "tool_result",
          content: typeof obj.content === "string" ? obj.content : JSON.stringify(obj.content ?? ""),
          toolName: obj.name ?? "unknown",
          ts: Date.now(),
        };

      case "result":
        return {
          type: "done",
          content: typeof obj.result === "string" ? obj.result : JSON.stringify(obj.result ?? ""),
          ts: Date.now(),
        };

      case "error":
        return { type: "error", content: obj.error ?? obj.message ?? "unknown error", ts: Date.now() };

      default:
        return null;
    }
  } catch {
    // Not JSON — treat as raw text output
    return { type: "text", content: line, ts: Date.now() };
  }
}

// ─── MCP config writer ─────────────────────────────────────────────────────

function buildMcpConfigJson(servers: Record<string, McpServerConfig>): string {
  return JSON.stringify({ mcpServers: servers }, null, 2);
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
    // Write MCP config if servers are provided
    if (opts.mcpServers && Object.keys(opts.mcpServers).length > 0) {
      yield { type: "status", content: "Configuring MCP servers...", ts: Date.now() };
      const mcpJson = buildMcpConfigJson(opts.mcpServers);
      await sandbox.files.write("/home/user/.claude.json", mcpJson);
    }

    yield { type: "status", content: "Running Execution Engine...", ts: Date.now() };

    // Write task to a file to avoid shell escaping issues
    await sandbox.files.write("/tmp/task.txt", opts.task);

    // Diagnostic: verify the built cli.js exists and can report its version
    const diagProc = await sandbox.commands.run(
      `bun --version 2>&1 && echo "---" && ls -lh /opt/claude-nexity/dist/cli.js 2>&1 && echo "---" && timeout 10 bun /opt/claude-nexity/dist/cli.js --version 2>&1; echo "DIAG_EXIT:$?"`,
      { timeoutMs: 20000 }
    );
    yield { type: "status", content: `DIAG: ${diagProc.stdout?.trim() || diagProc.stderr?.trim() || "(empty)"}`, ts: Date.now() };

    // Write API key to a file so it can be referenced inline without shell escaping issues
    await sandbox.files.write("/tmp/apikey", opts.anthropicApiKey);

    const proc = await sandbox.commands.run(
      `ANTHROPIC_API_KEY=$(cat /tmp/apikey) CI=1 IS_SANDBOX=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 claude --print --verbose --dangerously-skip-permissions --output-format stream-json "$(cat /tmp/task.txt)" < /dev/null 2>&1`,
      { timeoutMs }
    );

    if (proc.stdout?.trim()) {
      for (const line of proc.stdout.split("\n")) {
        const event = parseClaudeStreamLine(line);
        if (event) yield event;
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
