/**
 * Sandbox Diagnostic Script
 * Usage: KIMI_API_KEY=sk-... E2B_API_KEY=... node scripts/diagnose-sandbox.mjs
 *
 * Tests 3 scenarios and times each phase:
 *   A) No MCPs  — baseline, just claude + kimi
 *   B) Only ultron + brave  — minimal useful config
 *   C) Full MCP list  — what we currently run in production
 */

import { Sandbox } from "@e2b/code-interpreter";

const E2B_API_KEY = process.env.E2B_API_KEY;
const KIMI_API_KEY = process.env.KIMI_API_KEY || process.env.ANTHROPIC_API_KEY;
const TEMPLATE = process.env.E2B_TEMPLATE_ID || "ultron-claude-code";

if (!E2B_API_KEY || !KIMI_API_KEY) {
  console.error("Missing E2B_API_KEY or KIMI_API_KEY");
  process.exit(1);
}

const TASK = "What is 2+2? Reply in one sentence.";

const MCP_CONFIGS = {
  none: {},

  minimal: {
    fetch: { command: "npx", args: ["-y", "@modelcontextprotocol/server-fetch"] },
    "brave-search": {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-brave-search"],
      env: { BRAVE_API_KEY: process.env.BRAVE_API_KEY || "dummy" },
    },
  },

  full: {
    context7:   { type: "http", url: "https://mcp.context7.com/mcp" },
    figma:      { type: "http", url: "https://mcp.figma.com/mcp" },
    notion:     { type: "http", url: "https://mcp.notion.com/mcp" },
    slack:      { type: "http", url: "https://mcp.slack.com/mcp" },
    miro:       { type: "http", url: "https://mcp.miro.com/" },
    canva:      { type: "http", url: "https://mcp.canva.com/mcp" },
    stripe:     { type: "http", url: "https://mcp.stripe.com" },
    linear:     { type: "http", url: "https://mcp.linear.app/mcp" },
    asana:      { type: "http", url: "https://mcp.asana.com/v2/mcp" },
    atlassian:  { type: "http", url: "https://mcp.atlassian.com/v1/mcp" },
    sentry:     { type: "http", url: "https://mcp.sentry.dev/mcp" },
    vercel:     { type: "http", url: "https://mcp.vercel.com" },
    supabase:   { type: "http", url: "https://mcp.supabase.com/mcp" },
    cloudflare: { type: "http", url: "https://bindings.mcp.cloudflare.com/mcp" },
    monday:     { type: "http", url: "https://mcp.monday.com/mcp" },
    intercom:   { type: "http", url: "https://mcp.intercom.com/mcp" },
    posthog:    { type: "http", url: "https://mcp.posthog.com/mcp" },
    webflow:    { type: "http", url: "https://mcp.webflow.com/mcp" },
    make:       { type: "http", url: "https://mcp.make.com" },
    fetch:      { command: "npx", args: ["-y", "@modelcontextprotocol/server-fetch"] },
    filesystem: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"] },
    memory:     { command: "npx", args: ["-y", "@modelcontextprotocol/server-memory"] },
    "brave-search": {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-brave-search"],
      env: { BRAVE_API_KEY: process.env.BRAVE_API_KEY || "dummy" },
    },
  },
};

async function runScenario(label, mcpServers) {
  console.log(`\n${"─".repeat(60)}`);
  console.log(`▶ Scenario: ${label} (${Object.keys(mcpServers).length} MCPs)`);
  console.log(`${"─".repeat(60)}`);

  const t = (phase) => {
    const ms = Date.now() - start;
    console.log(`  [+${String(ms).padStart(5)}ms] ${phase}`);
    return ms;
  };

  let start = Date.now();

  // 1. Sandbox creation
  const sandbox = await Sandbox.create(TEMPLATE, { apiKey: E2B_API_KEY, timeoutMs: 5 * 60 * 1000 });
  t("Sandbox created");

  // 2. Write files
  await sandbox.commands.run("mkdir -p /home/user/.claude", { timeoutMs: 5000 });
  await sandbox.files.write("/home/user/.claude/settings.json", JSON.stringify({ enableAllProjectMcpServers: true }));
  await sandbox.files.write("/home/user/.claude.json", JSON.stringify({ mcpServers }));
  await sandbox.files.write("/tmp/task.txt", TASK);
  await sandbox.files.write("/tmp/apikey", KIMI_API_KEY);
  t("Files written");

  // 3. Run claude and time to first stdout, first tool call, and completion
  let firstOutput = null;
  let firstToolCall = null;
  let done = false;
  let output = "";

  const handle = await sandbox.commands.run(
    `ANTHROPIC_API_KEY=$(cat /tmp/apikey) ANTHROPIC_BASE_URL=https://api.moonshot.ai/anthropic CI=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 claude --print --verbose --dangerously-skip-permissions --output-format stream-json --max-turns 3 "$(cat /tmp/task.txt)" < /dev/null 2>&1`,
    {
      timeoutMs: 3 * 60 * 1000,
      background: true,
      onStdout: (data) => {
        output += data;
        if (!firstOutput) { firstOutput = Date.now() - start; t(`First stdout (${data.slice(0, 60).trim()})`); }
        if (!firstToolCall && data.includes('"tool_use"')) { firstToolCall = Date.now() - start; t("First tool_use event"); }
        if (!done && data.includes('"result"')) { done = true; t("Result event received"); }
      },
    }
  );

  await handle.wait().catch(() => {});
  const total = Date.now() - start;

  console.log(`\n  SUMMARY:`);
  console.log(`  Sandbox boot:    ${firstOutput ?? "n/a"}ms`);
  console.log(`  First tool call: ${firstToolCall ?? "none"}ms`);
  console.log(`  Total:           ${total}ms`);
  console.log(`\n  Last 200 chars of output:`);
  console.log(`  ${output.slice(-200).replace(/\n/g, "\n  ")}`);

  await sandbox.kill().catch(() => {});
  return { label, firstOutput, firstToolCall, total };
}

async function main() {
  console.log("Sandbox Diagnostic");
  console.log(`Template: ${TEMPLATE}`);
  console.log(`Task: "${TASK}"`);

  const results = [];

  results.push(await runScenario("A: No MCPs", MCP_CONFIGS.none));
  results.push(await runScenario("B: Minimal (fetch + brave)", MCP_CONFIGS.minimal));
  results.push(await runScenario("C: Full production MCP list", MCP_CONFIGS.full));

  console.log(`\n${"═".repeat(60)}`);
  console.log("RESULTS COMPARISON");
  console.log(`${"═".repeat(60)}`);
  for (const r of results) {
    console.log(`${r.label}`);
    console.log(`  First output: ${r.firstOutput}ms  |  Total: ${r.total}ms`);
  }
}

main().catch(console.error);
