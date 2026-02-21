/**
 * Ultron Cron Bridge
 *
 * A lightweight HTTP server that wraps the `openclaw cron` CLI.
 * Runs on the Hetzner box alongside OpenClaw. Vercel calls this
 * via Cloudflare tunnel to create/delete cron jobs.
 *
 * Env vars:
 *   WEBHOOK_SECRET  — shared secret for auth (same as Ultron's WEBHOOK_SECRET)
 *   PORT            — listen port (default 3033)
 *   OPENCLAW_BIN    — path to openclaw binary (default "openclaw")
 */

const express = require("express");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const app = express();
app.use(express.json());

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
const PORT = parseInt(process.env.PORT || "3033", 10);
const OPENCLAW_BIN = process.env.OPENCLAW_BIN || "openclaw";

if (!WEBHOOK_SECRET) {
  console.error("[cron-bridge] FATAL: WEBHOOK_SECRET is not set");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Auth middleware
// ---------------------------------------------------------------------------
function authenticate(req, res, next) {
  const token =
    req.headers["x-webhook-secret"] ||
    req.headers["authorization"]?.replace("Bearer ", "");

  if (token !== WEBHOOK_SECRET) {
    console.warn("[cron-bridge] Unauthorized request from", req.ip);
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.use(authenticate);

// ---------------------------------------------------------------------------
// POST /cron/create — create a cron job via `openclaw cron add`
// ---------------------------------------------------------------------------
app.post("/cron/create", async (req, res) => {
  try {
    const { name, schedule, model, message, sessionTarget } = req.body;

    if (!name || !schedule || !message) {
      return res.status(400).json({
        error: "name, schedule, and message are required",
      });
    }

    const args = [
      "cron",
      "add",
      "--name", name,
      "--cron", schedule,
      "--session", sessionTarget || "isolated",
      "--message", message,
      "--no-deliver",
    ];

    if (model) {
      args.push("--model", model);
    }

    console.log(`[cron-bridge] Creating cron: ${name}`);
    console.log(`[cron-bridge] Command: ${OPENCLAW_BIN} ${args.join(" ").slice(0, 200)}...`);

    const { stdout, stderr } = await execFileAsync(OPENCLAW_BIN, args, {
      timeout: 30_000,
      env: { ...process.env },
    });

    console.log(`[cron-bridge] stdout: ${stdout}`);
    if (stderr) console.log(`[cron-bridge] stderr: ${stderr}`);

    // Try to extract job ID from CLI output.
    // Common patterns: "Created job abc-123", "jobId: abc-123", "id: abc-123",
    // or JSON output like {"jobId":"abc-123"}
    let jobId = null;

    // Try JSON parse first
    try {
      const parsed = JSON.parse(stdout.trim());
      jobId = parsed.jobId || parsed.id || parsed.job_id;
    } catch {
      // Not JSON — try regex patterns
      const patterns = [
        /job[_\s-]?id[:\s]+["']?([a-zA-Z0-9_-]+)["']?/i,
        /(?:created|added|scheduled)\s+(?:job\s+)?["']?([a-zA-Z0-9_-]+)["']?/i,
        /\bid[:\s]+["']?([a-zA-Z0-9_-]+)["']?/i,
      ];

      for (const pattern of patterns) {
        const match = stdout.match(pattern);
        if (match) {
          jobId = match[1];
          break;
        }
      }

      // Last resort: if output is a single line that looks like an ID
      if (!jobId) {
        const trimmed = stdout.trim();
        if (trimmed && /^[a-zA-Z0-9_-]+$/.test(trimmed)) {
          jobId = trimmed;
        }
      }
    }

    console.log(`[cron-bridge] Extracted jobId: ${jobId}`);

    res.json({
      ok: true,
      jobId,
      stdout: stdout.trim(),
      stderr: stderr?.trim() || null,
    });
  } catch (err) {
    const msg = err.message || String(err);
    const stderr = err.stderr || "";
    console.error(`[cron-bridge] Create failed:`, msg);
    if (stderr) console.error(`[cron-bridge] stderr:`, stderr);
    res.status(500).json({
      error: msg,
      stderr: stderr.toString().trim() || null,
    });
  }
});

// ---------------------------------------------------------------------------
// DELETE /cron/remove — delete a cron job via `openclaw cron rm`
// ---------------------------------------------------------------------------
app.delete("/cron/remove", async (req, res) => {
  try {
    const { jobId } = req.body;

    if (!jobId) {
      return res.status(400).json({ error: "jobId is required" });
    }

    const args = ["cron", "rm", jobId];

    console.log(`[cron-bridge] Removing cron job: ${jobId}`);

    const { stdout, stderr } = await execFileAsync(OPENCLAW_BIN, args, {
      timeout: 15_000,
      env: { ...process.env },
    });

    console.log(`[cron-bridge] rm stdout: ${stdout}`);
    if (stderr) console.log(`[cron-bridge] rm stderr: ${stderr}`);

    res.json({ ok: true, stdout: stdout.trim() });
  } catch (err) {
    const msg = err.message || String(err);
    console.error(`[cron-bridge] Remove failed:`, msg);
    res.status(500).json({ error: msg });
  }
});

// ---------------------------------------------------------------------------
// GET /cron/list — list cron jobs (useful for debugging)
// ---------------------------------------------------------------------------
app.get("/cron/list", async (_req, res) => {
  try {
    const { stdout, stderr } = await execFileAsync(
      OPENCLAW_BIN,
      ["cron", "list", "--json"],
      { timeout: 15_000, env: { ...process.env } }
    );

    if (stderr) console.log(`[cron-bridge] list stderr:`, stderr);

    try {
      res.json({ ok: true, jobs: JSON.parse(stdout) });
    } catch {
      res.json({ ok: true, raw: stdout.trim() });
    }
  } catch (err) {
    res.status(500).json({ error: err.message || String(err) });
  }
});

// ---------------------------------------------------------------------------
// Health check
// ---------------------------------------------------------------------------
app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "ultron-cron-bridge" });
});

// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`[cron-bridge] Listening on port ${PORT}`);
  console.log(`[cron-bridge] openclaw bin: ${OPENCLAW_BIN}`);
});
