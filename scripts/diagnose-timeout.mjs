/**
 * Timeout Diagnostic Script
 *
 * Runs a realistic multi-step task in an E2B sandbox and logs
 * every single event with precise timestamps to pinpoint where
 * time is spent and whether/where timeouts occur.
 *
 * Usage:
 *   KIMI_API_KEY=sk-... E2B_API_KEY=... node diagnose-timeout.mjs
 *
 * Optional env:
 *   E2B_TEMPLATE_ID   (default: ultron-claude-code)
 *   BRAVE_API_KEY      (for brave-search MCP)
 *   TASK_TIMEOUT_MS    (default: 300000 = 5 min)
 *   MCP_TIMEOUT_MS     (default: 30000, passed as MCP_TIMEOUT to sandbox)
 *   SCENARIO           (simple | medium | complex, default: medium)
 *   ENABLE_TOOL_SEARCH (true | auto | auto:N — bypasses third-party disable gate)
 */

import { Sandbox } from "@e2b/code-interpreter";

const E2B_API_KEY = process.env.E2B_API_KEY;
const KIMI_API_KEY = process.env.KIMI_API_KEY || process.env.ANTHROPIC_API_KEY;
const TEMPLATE = process.env.E2B_TEMPLATE_ID || "ultron-claude-code";
const TASK_TIMEOUT = parseInt(process.env.TASK_TIMEOUT_MS || "300000", 10); // 5 min
const MCP_TIMEOUT = process.env.MCP_TIMEOUT_MS || "10000"; // 10s for MCP connections
const SCENARIO = process.env.SCENARIO || "medium";
const TOOL_SEARCH = process.env.ENABLE_TOOL_SEARCH || ""; // empty = auto-disabled for third-party

if (!E2B_API_KEY || !KIMI_API_KEY) {
  console.error("Missing E2B_API_KEY or KIMI_API_KEY");
  process.exit(1);
}

// ─── Task definitions ──────────────────────────────────────────────────────

const TASKS = {
  simple: "What is 2+2? Reply in one sentence.",

  medium: `Create a Python script that:
1. Generates 10 random numbers between 1 and 100
2. Sorts them using bubble sort (implement it yourself)
3. Writes the sorted result to /tmp/sorted.txt
4. Read the file back and confirm the output is correct

Save the script to /tmp/sort_demo.py and run it.`,

  complex: `Research task:
1. Create a file /tmp/analysis.md
2. Write a 200-word analysis comparing bubble sort vs quicksort
3. Implement both in Python in /tmp/sorting.py
4. Run benchmarks on a list of 1000 random numbers, timing each
5. Append the benchmark results to /tmp/analysis.md
6. Read and summarize the final analysis.md content

Use TodoWrite to plan your steps before starting.`,
};

const TASK = TASKS[SCENARIO] || TASKS.medium;

// ─── Lean MCP config (only what has a chance of working) ───────────────────

const mcpServers = {
  context7: { type: "http", url: "https://mcp.context7.com/mcp" },
  fetch: { command: "npx", args: ["-y", "@modelcontextprotocol/server-fetch"] },
  filesystem: {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"],
  },
};

// Add brave-search if key available
if (process.env.BRAVE_API_KEY) {
  mcpServers["brave-search"] = {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-brave-search"],
    env: { BRAVE_API_KEY: process.env.BRAVE_API_KEY },
  };
}

// ─── Run ────────────────────────────────────────────────────────────────────

async function main() {
  const start = Date.now();
  const elapsed = () => `+${((Date.now() - start) / 1000).toFixed(1)}s`;

  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║          SANDBOX TIMEOUT DIAGNOSTIC                     ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log(`Template:    ${TEMPLATE}`);
  console.log(`Scenario:    ${SCENARIO}`);
  console.log(`Task:        ${TASK.slice(0, 80)}...`);
  console.log(`Timeout:     ${TASK_TIMEOUT / 1000}s (task) / ${MCP_TIMEOUT / 1000}s (MCP connect)`);
  console.log(`Tool search: ${TOOL_SEARCH || "disabled (default for third-party)"}`);
  console.log(`MCPs:        ${Object.keys(mcpServers).join(", ")}`);
  console.log(`Max turns:   15`);
  console.log();

  // Phase 1: Create sandbox
  console.log(`[${elapsed()}] Creating sandbox...`);
  const sandbox = await Sandbox.create(TEMPLATE, {
    apiKey: E2B_API_KEY,
    timeoutMs: TASK_TIMEOUT + 60000, // sandbox lives longer than task
  });
  console.log(`[${elapsed()}] Sandbox created (id: ${sandbox.sandboxId})`);

  try {
    // Phase 2: Write config files
    await sandbox.commands.run("mkdir -p /home/user/.claude", { timeoutMs: 5000 });
    await sandbox.files.write(
      "/home/user/.claude/settings.json",
      JSON.stringify({ enableAllProjectMcpServers: true })
    );
    await sandbox.files.write(
      "/home/user/.claude.json",
      JSON.stringify({ mcpServers }, null, 2)
    );
    await sandbox.files.write("/tmp/task.txt", TASK);
    await sandbox.files.write("/tmp/apikey", KIMI_API_KEY);
    console.log(`[${elapsed()}] Config files written`);

    // Phase 3: Run Claude Code CLI
    const cmd = [
      `ANTHROPIC_API_KEY=$(cat /tmp/apikey)`,
      `ANTHROPIC_BASE_URL=https://api.moonshot.ai/anthropic`,
      `CI=1 IS_SANDBOX=1`,
      `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`,
      `MCP_TIMEOUT=${MCP_TIMEOUT}`,
      ...(TOOL_SEARCH ? [`ENABLE_TOOL_SEARCH=${TOOL_SEARCH}`] : []),
      `claude --print --verbose --dangerously-skip-permissions`,
      `--output-format stream-json --max-turns 15`,
      `"$(cat /tmp/task.txt)" < /dev/null 2>&1`,
    ].join(" ");

    console.log(`[${elapsed()}] Starting Claude Code CLI...`);
    console.log();

    // Tracking
    let firstStdout = null;
    let firstAssistant = null;
    let firstToolUse = null;
    let turnCount = 0;
    let lastEventTime = Date.now();
    let totalOutput = "";
    let events = [];
    let timedOut = false;

    // Gap detector — warns if no output for 30s
    const gapInterval = setInterval(() => {
      const gap = Date.now() - lastEventTime;
      if (gap > 30000) {
        console.log(`[${elapsed()}] ⚠️  NO OUTPUT for ${(gap / 1000).toFixed(0)}s — possible hang`);
      }
    }, 10000);

    const handle = await sandbox.commands.run(cmd, {
      timeoutMs: TASK_TIMEOUT,
      background: true,
      onStdout: (data) => {
        totalOutput += data;
        lastEventTime = Date.now();

        if (!firstStdout) {
          firstStdout = Date.now() - start;
          console.log(`[${elapsed()}] ── First stdout received ──`);
        }

        // Parse each line
        const lines = data.split("\n").filter(Boolean);
        for (const line of lines) {
          try {
            const obj = JSON.parse(line);
            const ev = {
              time: elapsed(),
              type: obj.type,
              subtype: obj.subtype,
              ts: Date.now() - start,
            };
            events.push(ev);

            switch (obj.type) {
              case "system":
                console.log(`[${elapsed()}] 🔧 system/${obj.subtype}: ${(obj.message || "").slice(0, 100)}`);
                break;

              case "assistant": {
                if (!firstAssistant) {
                  firstAssistant = Date.now() - start;
                  console.log(`[${elapsed()}] ── First assistant message ──`);
                }
                turnCount++;
                const blocks = obj.message?.content || [];
                for (const b of blocks) {
                  if (b.type === "text") {
                    console.log(`[${elapsed()}] 💬 text (${b.text?.length || 0} chars): ${(b.text || "").slice(0, 120)}`);
                  } else if (b.type === "tool_use") {
                    if (!firstToolUse) {
                      firstToolUse = Date.now() - start;
                      console.log(`[${elapsed()}] ── First tool use ──`);
                    }
                    const inputStr = JSON.stringify(b.input || {}).slice(0, 100);
                    console.log(`[${elapsed()}] 🔨 tool_use: ${b.name} (${inputStr})`);
                  }
                }
                break;
              }

              case "tool_result": {
                const content = typeof obj.content === "string" ? obj.content : JSON.stringify(obj.content || "");
                console.log(`[${elapsed()}] 📋 tool_result/${obj.name}: (${content.length} chars) ${content.slice(0, 120)}`);
                break;
              }

              case "result": {
                const result = typeof obj.result === "string" ? obj.result : JSON.stringify(obj.result || "");
                console.log(`[${elapsed()}] ✅ RESULT: ${result.slice(0, 200)}`);
                if (obj.total_cost_usd != null) console.log(`[${elapsed()}]    Cost: $${obj.total_cost_usd}`);
                if (obj.duration_ms != null) console.log(`[${elapsed()}]    Duration: ${obj.duration_ms}ms`);
                if (obj.num_turns != null) console.log(`[${elapsed()}]    Turns: ${obj.num_turns}`);
                if (obj.usage) console.log(`[${elapsed()}]    Tokens: in=${obj.usage.inputTokens} out=${obj.usage.outputTokens} cache_read=${obj.usage.cacheReadInputTokens || 0}`);
                break;
              }

              case "error":
                console.log(`[${elapsed()}] ❌ ERROR: ${obj.error || obj.message || "unknown"}`);
                break;

              default:
                console.log(`[${elapsed()}] ❓ ${obj.type}: ${line.slice(0, 100)}`);
            }
          } catch {
            // Not JSON — raw output
            if (line.trim()) {
              console.log(`[${elapsed()}] [raw] ${line.slice(0, 150)}`);
            }
          }
        }
      },
    });

    // Wait for completion or timeout
    let exitCode = null;
    try {
      const result = await handle.wait();
      exitCode = result.exitCode;
    } catch (err) {
      timedOut = true;
      console.log(`[${elapsed()}] ⏰ TIMEOUT or ERROR: ${err.message || err}`);
    }

    clearInterval(gapInterval);

    // ─── Summary ──────────────────────────────────────────────────────────
    const totalTime = Date.now() - start;
    console.log();
    console.log("╔══════════════════════════════════════════════════════════╗");
    console.log("║                    SUMMARY                              ║");
    console.log("╚══════════════════════════════════════════════════════════╝");
    console.log(`Scenario:         ${SCENARIO}`);
    console.log(`Timed out:        ${timedOut ? "YES ⏰" : "No"}`);
    console.log(`Exit code:        ${exitCode}`);
    console.log(`Total wall time:  ${(totalTime / 1000).toFixed(1)}s`);
    console.log(`First stdout:     ${firstStdout ? (firstStdout / 1000).toFixed(1) + "s" : "never"}`);
    console.log(`First assistant:  ${firstAssistant ? (firstAssistant / 1000).toFixed(1) + "s" : "never"}`);
    console.log(`First tool use:   ${firstToolUse ? (firstToolUse / 1000).toFixed(1) + "s" : "never"}`);
    console.log(`Turns:            ${turnCount}`);
    console.log(`Events captured:  ${events.length}`);
    console.log(`Output length:    ${totalOutput.length} chars`);

    // Time between events (find the biggest gaps)
    if (events.length > 1) {
      console.log();
      console.log("Biggest gaps between events:");
      const gaps = [];
      for (let i = 1; i < events.length; i++) {
        gaps.push({
          from: events[i - 1],
          to: events[i],
          gap: events[i].ts - events[i - 1].ts,
        });
      }
      gaps.sort((a, b) => b.gap - a.gap);
      for (const g of gaps.slice(0, 5)) {
        console.log(`  ${(g.gap / 1000).toFixed(1)}s gap: ${g.from.type}/${g.from.subtype || ""} → ${g.to.type}/${g.to.subtype || ""}`);
      }
    }

    if (timedOut) {
      console.log();
      console.log("Last 500 chars of output:");
      console.log(totalOutput.slice(-500));
    }
  } finally {
    await sandbox.kill().catch(() => {});
    console.log(`\nSandbox killed. Done.`);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
