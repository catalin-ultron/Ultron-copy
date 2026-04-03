/**
 * Integration Tools Diagnostic Script
 *
 * Tests the 5 new Ultron MCP tools (scrape_website, browser_action,
 * send_brevo_email, gmail, google_calendar) + dynamic MCP loading
 * by running tasks inside an E2B sandbox.
 *
 * Usage:
 *   KIMI_API_KEY=sk-... E2B_API_KEY=... WORKSPACE_CODE=... \
 *   ULTRON_MCP_URL=https://app.51ultron.com/api/mcp \
 *   WEBHOOK_SECRET=... \
 *   node scripts/diagnose-integrations.mjs
 *
 * Optional env:
 *   E2B_TEMPLATE_ID   (default: ultron-claude-code)
 *   TASK_TIMEOUT_MS    (default: 300000 = 5 min)
 *   SCENARIO           (scrape | gmail | calendar | brevo | browser | all)
 *                       default: scrape — safest, read-only test
 */

import { Sandbox } from "@e2b/code-interpreter";

const E2B_API_KEY = process.env.E2B_API_KEY;
const KIMI_API_KEY = process.env.KIMI_API_KEY || process.env.ANTHROPIC_API_KEY;
const TEMPLATE = process.env.E2B_TEMPLATE_ID || "ultron-claude-code";
const TASK_TIMEOUT = parseInt(process.env.TASK_TIMEOUT_MS || "300000", 10);
const SCENARIO = process.env.SCENARIO || "scrape";
const WORKSPACE_CODE = process.env.WORKSPACE_CODE;
const ULTRON_MCP_URL = process.env.ULTRON_MCP_URL;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

if (!E2B_API_KEY || !KIMI_API_KEY) {
  console.error("Missing E2B_API_KEY or KIMI_API_KEY");
  process.exit(1);
}
if (!WORKSPACE_CODE || !ULTRON_MCP_URL || !WEBHOOK_SECRET) {
  console.error("Missing WORKSPACE_CODE, ULTRON_MCP_URL, or WEBHOOK_SECRET");
  console.error("These are required to test Ultron MCP tools.");
  process.exit(1);
}

// ─── Task definitions ──────────────────────────────────────────────────────

const TASKS = {
  scrape: `You have the scrape_website tool available via the Ultron MCP.
Use it to scrape https://example.com and extract the page title using the selector { "title": "h1" }.
The workspace_code is "${WORKSPACE_CODE}".
Report what you extracted.`,

  browser: `You have the browser_action tool available via the Ultron MCP.
Use it to navigate to https://example.com and return the page title and text content.
The workspace_code is "${WORKSPACE_CODE}".
Report what you found.`,

  gmail: `You have the gmail tool available via the Ultron MCP.
Use it to read the 3 most recent emails.
The workspace_code is "${WORKSPACE_CODE}".
Report the subjects and senders of the emails you found. If Gmail is not connected, report that error.`,

  calendar: `You have the google_calendar tool available via the Ultron MCP.
Use it to list upcoming calendar events for the next 7 days.
The workspace_code is "${WORKSPACE_CODE}".
Report the events you found. If Google Calendar is not connected, report that error.`,

  brevo: `You have the send_brevo_email tool available via the Ultron MCP.
Use it with action "list_senders" to list the available verified email senders.
The workspace_code is "${WORKSPACE_CODE}".
Report the senders you found. Do NOT send any actual emails.`,

  all: `You have several integration tools available via the Ultron MCP. Test each one and report results.
The workspace_code is "${WORKSPACE_CODE}".

1. Use scrape_website to scrape https://example.com with selector { "title": "h1" }
2. Use send_brevo_email with action "list_senders" to list verified email senders
3. Use gmail with action "read" and params { "max": 2 } to read recent emails
4. Use google_calendar with action "list" to list upcoming events

For each tool, report: did it work? What was the response? If it errored, what was the error message?
Use TodoWrite to plan your steps before starting.`,
};

const TASK = TASKS[SCENARIO] || TASKS.scrape;

// ─── MCP config — Ultron MCP + minimal stdio MCPs ─────────────────────────

const mcpServers = {
  // Ultron MCP — this is where scrape_website, browser_action, gmail, etc. live
  ultron: {
    type: "http",
    url: ULTRON_MCP_URL,
    headers: {
      authorization: `Bearer ${WEBHOOK_SECRET}`,
      "x-mcp-secret": WEBHOOK_SECRET,
    },
  },
  // Minimal stdio MCPs
  filesystem: {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"],
  },
};

// ─── Run ────────────────────────────────────────────────────────────────────

async function main() {
  const start = Date.now();
  const elapsed = () => `+${((Date.now() - start) / 1000).toFixed(1)}s`;

  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║       INTEGRATION TOOLS DIAGNOSTIC                      ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log(`Template:       ${TEMPLATE}`);
  console.log(`Scenario:       ${SCENARIO}`);
  console.log(`Workspace:      ${WORKSPACE_CODE}`);
  console.log(`Ultron MCP:     ${ULTRON_MCP_URL}`);
  console.log(`Task:           ${TASK.split("\n")[0].slice(0, 70)}...`);
  console.log(`Timeout:        ${TASK_TIMEOUT / 1000}s`);
  console.log(`MCPs:           ${Object.keys(mcpServers).join(", ")}`);
  console.log(`Max turns:      15`);
  console.log();

  console.log(`[${elapsed()}] Creating sandbox...`);
  const sandbox = await Sandbox.create(TEMPLATE, {
    apiKey: E2B_API_KEY,
    timeoutMs: TASK_TIMEOUT + 60000,
  });
  console.log(`[${elapsed()}] Sandbox created (id: ${sandbox.sandboxId})`);

  try {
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

    const cmd = [
      `ANTHROPIC_API_KEY=$(cat /tmp/apikey)`,
      `ANTHROPIC_BASE_URL=https://api.moonshot.ai/anthropic`,
      `CI=1 IS_SANDBOX=1`,
      `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`,
      `MCP_TIMEOUT=15000`,
      `claude --print --verbose --dangerously-skip-permissions`,
      `--output-format stream-json --max-turns 15`,
      `"$(cat /tmp/task.txt)" < /dev/null 2>&1`,
    ].join(" ");

    console.log(`[${elapsed()}] Starting Claude Code CLI...`);
    console.log();

    let firstStdout = null;
    let firstAssistant = null;
    let firstToolUse = null;
    let turnCount = 0;
    let lastEventTime = Date.now();
    let totalOutput = "";
    const events = [];
    let timedOut = false;
    const toolCalls = [];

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

        const lines = data.split("\n").filter(Boolean);
        for (const line of lines) {
          try {
            const obj = JSON.parse(line);
            events.push({ time: elapsed(), type: obj.type, subtype: obj.subtype, ts: Date.now() - start });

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
                    console.log(`[${elapsed()}] 💬 text (${b.text?.length || 0} chars): ${(b.text || "").slice(0, 150)}`);
                  } else if (b.type === "tool_use") {
                    if (!firstToolUse) {
                      firstToolUse = Date.now() - start;
                      console.log(`[${elapsed()}] ── First tool use ──`);
                    }
                    const inputStr = JSON.stringify(b.input || {}).slice(0, 150);
                    console.log(`[${elapsed()}] 🔨 tool_use: ${b.name} (${inputStr})`);
                    toolCalls.push({ name: b.name, input: b.input, ts: Date.now() - start });
                  }
                }
                break;
              }

              case "tool_result": {
                const content = typeof obj.content === "string" ? obj.content : JSON.stringify(obj.content || "");
                console.log(`[${elapsed()}] 📋 tool_result/${obj.name}: (${content.length} chars) ${content.slice(0, 200)}`);
                break;
              }

              case "result": {
                const result = typeof obj.result === "string" ? obj.result : JSON.stringify(obj.result || "");
                console.log(`[${elapsed()}] ✅ RESULT: ${result.slice(0, 300)}`);
                if (obj.total_cost_usd != null) console.log(`[${elapsed()}]    Cost: $${obj.total_cost_usd}`);
                if (obj.duration_ms != null) console.log(`[${elapsed()}]    Duration: ${obj.duration_ms}ms`);
                if (obj.num_turns != null) console.log(`[${elapsed()}]    Turns: ${obj.num_turns}`);
                break;
              }

              case "error":
                console.log(`[${elapsed()}] ❌ ERROR: ${obj.error || obj.message || "unknown"}`);
                break;

              default:
                console.log(`[${elapsed()}] ❓ ${obj.type}: ${line.slice(0, 100)}`);
            }
          } catch {
            if (line.trim()) {
              console.log(`[${elapsed()}] [raw] ${line.slice(0, 150)}`);
            }
          }
        }
      },
    });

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

    // Tool call summary
    if (toolCalls.length > 0) {
      console.log();
      console.log("Tool calls made:");
      for (const tc of toolCalls) {
        const status = tc.name.startsWith("mcp__ultron__") ? "🟢 ULTRON MCP" : "⚪ local";
        console.log(`  ${status} ${tc.name} @ +${(tc.ts / 1000).toFixed(1)}s`);
      }
    }

    // Check which new tools were actually called
    const newTools = ["scrape_website", "browser_action", "send_brevo_email", "gmail", "google_calendar"];
    const calledTools = toolCalls.map(t => t.name.replace("mcp__ultron__", ""));
    console.log();
    console.log("New integration tools status:");
    for (const tool of newTools) {
      const called = calledTools.includes(tool);
      const relevant = SCENARIO === "all" || SCENARIO === tool.replace("send_brevo_email", "brevo").replace("google_calendar", "calendar").replace("scrape_website", "scrape").replace("browser_action", "browser");
      if (relevant) {
        console.log(`  ${called ? "✅" : "❌"} ${tool}: ${called ? "CALLED" : "NOT CALLED"}`);
      } else {
        console.log(`  ⬜ ${tool}: not tested in this scenario`);
      }
    }

    // Biggest gaps
    if (events.length > 1) {
      console.log();
      console.log("Biggest gaps between events:");
      const gaps = [];
      for (let i = 1; i < events.length; i++) {
        gaps.push({ from: events[i - 1], to: events[i], gap: events[i].ts - events[i - 1].ts });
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
