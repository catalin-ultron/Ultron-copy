/**
 * Dynamic MCP Loading Diagnostic
 *
 * Replicates the dynamic MCP loading logic from e2b-sandbox.ts:
 * 1. Queries Supabase for the user's active integrations
 * 2. Builds the MCP config dynamically (only connected services)
 * 3. Runs the sandbox with that config
 * 4. Shows exactly which MCPs loaded and how fast startup was
 *
 * Compare this against the old static config (18 unconditional MCPs).
 *
 * Usage:
 *   E2B_API_KEY=... KIMI_API_KEY=... WORKSPACE_CODE=... \
 *   SUPABASE_URL=... SUPABASE_SERVICE_KEY=... \
 *   ENCRYPTION_KEY=... \
 *   node scripts/diagnose-dynamic-mcps.mjs
 *
 * Optional:
 *   E2B_TEMPLATE_ID   (default from env or ultron-claude-code)
 *   MODE=dynamic|static|lean  (default: dynamic)
 *     dynamic = new behavior (only connected integrations get MCPs)
 *     static  = old behavior (all 18 MCPs unconditionally)
 *     lean    = minimal (context7 + fetch + filesystem only)
 */

import { Sandbox } from "@e2b/code-interpreter";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

// ─── Env ────────────────────────────────────────────────────────────────────

const E2B_API_KEY = process.env.E2B_API_KEY;
const KIMI_API_KEY = process.env.KIMI_API_KEY || process.env.ANTHROPIC_API_KEY;
const TEMPLATE = process.env.E2B_TEMPLATE_ID || "cx1ohms6wbvlhe5ydv1w";
const WORKSPACE_CODE = process.env.WORKSPACE_CODE;
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;
const MODE = process.env.MODE || "dynamic";
const TASK_TIMEOUT = parseInt(process.env.TASK_TIMEOUT_MS || "180000", 10); // 3 min

if (!E2B_API_KEY || !KIMI_API_KEY) {
  console.error("Missing E2B_API_KEY or KIMI_API_KEY");
  process.exit(1);
}

// ─── Decryption (mirrors src/lib/encryption.ts) ─────────────────────────────

function decrypt(encrypted) {
  if (!ENCRYPTION_KEY) return null;
  try {
    const [ivHex, authTagHex, cipherHex] = encrypted.split(":");
    if (!ivHex || !authTagHex || !cipherHex) return null;
    const key = Buffer.from(ENCRYPTION_KEY, "hex");
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(cipherHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch {
    return null;
  }
}

// ─── Provider → MCP mapping (mirrors e2b-sandbox.ts) ───────────────────────

const PROVIDER_MCP_MAP = {
  figma:      { url: "https://mcp.figma.com/mcp",                authHeader: "Authorization" },
  notion:     { url: "https://mcp.notion.com/mcp",               authHeader: "Authorization" },
  slack:      { url: "https://mcp.slack.com/mcp",                authHeader: "Authorization" },
  miro:       { url: "https://mcp.miro.com/",                    authHeader: "Authorization" },
  canva:      { url: "https://mcp.canva.com/mcp",                authHeader: "Authorization" },
  stripe:     { url: "https://mcp.stripe.com",                   authHeader: "Authorization" },
  linear:     { url: "https://mcp.linear.app/mcp",               authHeader: "Authorization" },
  asana:      { url: "https://mcp.asana.com/v2/mcp",             authHeader: "Authorization" },
  atlassian:  { url: "https://mcp.atlassian.com/v1/mcp",         authHeader: "Authorization" },
  sentry:     { url: "https://mcp.sentry.dev/mcp",               authHeader: "Authorization" },
  vercel:     { url: "https://mcp.vercel.com",                   authHeader: "Authorization" },
  supabase:   { url: "https://mcp.supabase.com/mcp",             authHeader: "Authorization" },
  cloudflare: { url: "https://bindings.mcp.cloudflare.com/mcp",  authHeader: "Authorization" },
  monday:     { url: "https://mcp.monday.com/mcp",               authHeader: "Authorization" },
  intercom:   { url: "https://mcp.intercom.com/mcp",             authHeader: "Authorization" },
  posthog:    { url: "https://mcp.posthog.com/mcp",              authHeader: "Authorization" },
  webflow:    { url: "https://mcp.webflow.com/mcp",              authHeader: "Authorization" },
  make:       { url: "https://mcp.make.com",                     authHeader: "Authorization" },
};

// ─── Build MCP configs ──────────────────────────────────────────────────────

async function buildDynamicMcps() {
  const mcpServers = {};

  // Always-on: context7
  mcpServers.context7 = { type: "http", url: "https://mcp.context7.com/mcp" };

  // Always-on: stdio MCPs
  mcpServers.fetch = { command: "npx", args: ["-y", "@modelcontextprotocol/server-fetch"] };
  mcpServers.filesystem = {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"],
  };

  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !WORKSPACE_CODE) {
    console.log("  ⚠️  Missing Supabase or workspace config — skipping dynamic loading");
    return { mcpServers, integrations: [], skipped: true };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  // Resolve user from workspace code
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("workspace_code", WORKSPACE_CODE)
    .single();

  if (!profile?.id) {
    console.log(`  ⚠️  No profile found for workspace ${WORKSPACE_CODE}`);
    return { mcpServers, integrations: [], skipped: true };
  }

  console.log(`  User ID: ${profile.id.substring(0, 8)}...`);

  // Fetch active integrations
  const { data: integrations } = await supabase
    .from("integrations")
    .select("provider, api_key_encrypted, status")
    .eq("user_id", profile.id)
    .eq("status", "active");

  console.log(`  Active integrations: ${integrations?.length || 0}`);

  const loaded = [];
  const skippedProviders = [];

  for (const integration of integrations || []) {
    const mcpConfig = PROVIDER_MCP_MAP[integration.provider];
    if (!mcpConfig) {
      skippedProviders.push(`${integration.provider} (no remote MCP)`);
      continue;
    }
    if (!integration.api_key_encrypted) {
      skippedProviders.push(`${integration.provider} (no stored key)`);
      continue;
    }

    if (ENCRYPTION_KEY) {
      const token = decrypt(integration.api_key_encrypted);
      if (token) {
        mcpServers[integration.provider] = {
          type: "http",
          url: mcpConfig.url,
          headers: { [mcpConfig.authHeader]: `Bearer ${token}` },
        };
        loaded.push(integration.provider);
      } else {
        skippedProviders.push(`${integration.provider} (decryption failed)`);
      }
    } else {
      // No encryption key — load MCP without auth header (will fail at runtime but shows count)
      mcpServers[integration.provider] = { type: "http", url: mcpConfig.url };
      loaded.push(`${integration.provider} (no auth — ENCRYPTION_KEY not set)`);
    }
  }

  console.log(`  MCPs loaded dynamically: ${loaded.length}`);
  for (const l of loaded) console.log(`    ✅ ${l}`);
  console.log(`  Skipped (no remote MCP or no key): ${skippedProviders.length}`);
  for (const s of skippedProviders) console.log(`    ⬜ ${s}`);

  return { mcpServers, integrations: integrations || [], loaded, skippedProviders };
}

function buildStaticMcps() {
  const mcpServers = {};

  // Same always-on MCPs
  mcpServers.context7 = { type: "http", url: "https://mcp.context7.com/mcp" };
  mcpServers.fetch = { command: "npx", args: ["-y", "@modelcontextprotocol/server-fetch"] };
  mcpServers.filesystem = {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"],
  };

  // OLD behavior: all 18 unconditional MCPs (no auth headers)
  for (const [provider, config] of Object.entries(PROVIDER_MCP_MAP)) {
    mcpServers[provider] = { type: "http", url: config.url };
  }

  return mcpServers;
}

function buildLeanMcps() {
  return {
    context7: { type: "http", url: "https://mcp.context7.com/mcp" },
    fetch: { command: "npx", args: ["-y", "@modelcontextprotocol/server-fetch"] },
    filesystem: {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/user", "/tmp"],
    },
  };
}

// ─── Run sandbox and measure ────────────────────────────────────────────────

async function runTest(mcpServers, label) {
  const start = Date.now();
  const elapsed = () => `+${((Date.now() - start) / 1000).toFixed(1)}s`;

  const mcpCount = Object.keys(mcpServers).length;
  const httpCount = Object.values(mcpServers).filter(s => s.type === "http").length;
  const stdioCount = mcpCount - httpCount;

  console.log();
  console.log(`━━━ Running sandbox: ${label} ━━━`);
  console.log(`  MCPs: ${mcpCount} total (${httpCount} HTTP, ${stdioCount} stdio)`);
  console.log(`  Names: ${Object.keys(mcpServers).join(", ")}`);

  const sandbox = await Sandbox.create(TEMPLATE, {
    apiKey: E2B_API_KEY,
    timeoutMs: TASK_TIMEOUT + 60000,
  });
  console.log(`[${elapsed()}] Sandbox created`);

  try {
    await sandbox.commands.run("mkdir -p /home/user/.claude", { timeoutMs: 5000 });
    await sandbox.files.write(
      "/home/user/.claude/settings.json",
      JSON.stringify({ enableAllProjectMcpServers: true })
    );
    await sandbox.files.write("/home/user/.claude.json", JSON.stringify({ mcpServers }, null, 2));
    await sandbox.files.write("/tmp/task.txt", "What is 2+2? Reply in one sentence.");
    await sandbox.files.write("/tmp/apikey", KIMI_API_KEY);
    console.log(`[${elapsed()}] Config written`);

    const cmd = [
      `ANTHROPIC_API_KEY=$(cat /tmp/apikey)`,
      `ANTHROPIC_BASE_URL=https://api.moonshot.ai/anthropic`,
      `CI=1 IS_SANDBOX=1`,
      `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`,
      `MCP_TIMEOUT=10000`,
      `claude --print --verbose --dangerously-skip-permissions`,
      `--output-format stream-json --max-turns 5`,
      `"$(cat /tmp/task.txt)" < /dev/null 2>&1`,
    ].join(" ");

    console.log(`[${elapsed()}] Starting CLI...`);

    let firstStdout = null;
    let firstAssistant = null;
    let resultTime = null;
    let totalOutput = "";
    let cost = null;

    const handle = await sandbox.commands.run(cmd, {
      timeoutMs: TASK_TIMEOUT,
      background: true,
      onStdout: (data) => {
        totalOutput += data;
        if (!firstStdout) {
          firstStdout = Date.now() - start;
          console.log(`[${elapsed()}] First stdout`);
        }
        const lines = data.split("\n").filter(Boolean);
        for (const line of lines) {
          try {
            const obj = JSON.parse(line);
            if (obj.type === "assistant" && !firstAssistant) {
              firstAssistant = Date.now() - start;
              console.log(`[${elapsed()}] First assistant response`);
            }
            if (obj.type === "result") {
              resultTime = Date.now() - start;
              cost = obj.total_cost_usd;
              const r = typeof obj.result === "string" ? obj.result : JSON.stringify(obj.result);
              console.log(`[${elapsed()}] ✅ RESULT: ${r.slice(0, 100)}`);
            }
            if (obj.type === "error") {
              console.log(`[${elapsed()}] ❌ ERROR: ${(obj.error || obj.message || "").slice(0, 150)}`);
            }
          } catch {}
        }
      },
    });

    let exitCode = null;
    try {
      const result = await handle.wait();
      exitCode = result.exitCode;
    } catch (err) {
      console.log(`[${elapsed()}] ⏰ TIMEOUT: ${err.message}`);
    }

    const totalTime = Date.now() - start;

    return {
      label,
      mcpCount,
      httpCount,
      stdioCount,
      totalTime,
      firstStdout,
      firstAssistant,
      resultTime,
      exitCode,
      cost,
    };
  } finally {
    await sandbox.kill().catch(() => {});
  }
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║       DYNAMIC MCP LOADING DIAGNOSTIC                    ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log(`Template:       ${TEMPLATE}`);
  console.log(`Workspace:      ${WORKSPACE_CODE || "(not set)"}`);
  console.log(`Mode:           ${MODE}`);
  console.log(`Encryption key: ${ENCRYPTION_KEY ? "set" : "NOT SET (tokens won't decrypt)"}`);
  console.log();

  const results = [];

  if (MODE === "dynamic" || MODE === "compare") {
    console.log("── Building DYNAMIC MCP config ──");
    const { mcpServers } = await buildDynamicMcps();
    const r = await runTest(mcpServers, `DYNAMIC (${Object.keys(mcpServers).length} MCPs)`);
    results.push(r);
  }

  if (MODE === "static" || MODE === "compare") {
    console.log();
    console.log("── Building STATIC MCP config (old behavior) ──");
    const mcpServers = buildStaticMcps();
    console.log(`  MCPs: ${Object.keys(mcpServers).length} (all 18 unconditional + 3 always-on)`);
    const r = await runTest(mcpServers, `STATIC (${Object.keys(mcpServers).length} MCPs)`);
    results.push(r);
  }

  if (MODE === "lean") {
    console.log("── Building LEAN MCP config ──");
    const mcpServers = buildLeanMcps();
    const r = await runTest(mcpServers, `LEAN (${Object.keys(mcpServers).length} MCPs)`);
    results.push(r);
  }

  if (MODE === "compare") {
    console.log();
    console.log("── Building LEAN MCP config (baseline) ──");
    const mcpServers = buildLeanMcps();
    const r = await runTest(mcpServers, `LEAN (${Object.keys(mcpServers).length} MCPs)`);
    results.push(r);
  }

  // ─── Comparison table ──────────────────────────────────────────────────
  console.log();
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║                 COMPARISON                              ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log();

  const header = "Config".padEnd(30) + "MCPs".padEnd(8) + "Startup".padEnd(10) + "1st Reply".padEnd(12) + "Total".padEnd(10) + "Cost";
  console.log(header);
  console.log("─".repeat(header.length));

  for (const r of results) {
    const startup = r.firstStdout ? `${(r.firstStdout / 1000).toFixed(1)}s` : "n/a";
    const reply = r.firstAssistant ? `${(r.firstAssistant / 1000).toFixed(1)}s` : "n/a";
    const total = `${(r.totalTime / 1000).toFixed(1)}s`;
    const cost = r.cost != null ? `$${r.cost.toFixed(4)}` : "n/a";
    console.log(
      r.label.padEnd(30) + String(r.mcpCount).padEnd(8) + startup.padEnd(10) + reply.padEnd(12) + total.padEnd(10) + cost
    );
  }

  if (results.length > 1) {
    console.log();
    const fastest = results.reduce((a, b) => (a.totalTime < b.totalTime ? a : b));
    const slowest = results.reduce((a, b) => (a.totalTime > b.totalTime ? a : b));
    const diff = ((slowest.totalTime - fastest.totalTime) / 1000).toFixed(1);
    console.log(`⚡ ${fastest.label} was ${diff}s faster than ${slowest.label}`);
  }

  console.log("\nDone.");
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
