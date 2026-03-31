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
        // assistant text content
        const text =
          typeof obj.message === "string"
            ? obj.message
            : Array.isArray(obj.message)
              ? obj.message
                  .filter((b: { type: string }) => b.type === "text")
                  .map((b: { text: string }) => b.text)
                  .join("")
              : "";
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

    // Write a runner script to the sandbox — avoids bash -c quoting issues
    const runnerScript = [
      "#!/bin/bash",
      "BUN=/root/.bun/bin/bun",
      "SRC=/opt/claude-code/entrypoints/cli.tsx",
      "TASK=$(cat /tmp/task.txt)",
      "",
      "if [ ! -f \"$BUN\" ] || [ ! -f \"$SRC\" ]; then",
      "  echo 'ERROR: nexitynetwork/claude-code or bun not found in sandbox' >&2",
      "  exit 1",
      "fi",
      "",
      "# Try bun build first (resolves bun:bundle at build time)",
      "OUT=/tmp/claude-nexity-built",
      "\"$BUN\" build \"$SRC\" --target bun --outfile \"$OUT\" 2>/tmp/bun-build.log",
      "BUILD_EXIT=$?",
      "",
      "if [ $BUILD_EXIT -eq 0 ] && [ -s \"$OUT\" ]; then",
      "  exec \"$BUN\" \"$OUT\" --print --dangerously-skip-permissions --output-format text \"$TASK\"",
      "else",
      "  # Fall back to bun run (works if bun:bundle is handled at runtime)",
      "  exec \"$BUN\" run \"$SRC\" --print --dangerously-skip-permissions --output-format text \"$TASK\"",
      "fi",
    ].join("\n");

    await sandbox.files.write("/tmp/run-claude.sh", runnerScript);
    await sandbox.commands.run("chmod +x /tmp/run-claude.sh");

    const proc = await sandbox.commands.run("bash /tmp/run-claude.sh", {
      timeoutMs,
      envs: {
        ANTHROPIC_API_KEY: opts.anthropicApiKey,
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      },
    });

    if (proc.stdout?.trim()) {
      yield { type: "text", content: proc.stdout.trim(), ts: Date.now() };
    }

    if (proc.exitCode !== 0) {
      const errMsg = proc.stderr?.trim() || `Exit code ${proc.exitCode}`;
      yield { type: "error", content: errMsg, ts: Date.now() };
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
