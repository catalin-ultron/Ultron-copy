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
 *   QUEUE_DELAY_MS  — delay between queued executions (default 30000)
 */

const express = require("express");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

// ---------------------------------------------------------------------------
// Serial execution queue — prevents hammering the gateway with concurrent
// openclaw processes. Each job runs one at a time with a configurable delay
// between executions so the gateway has time to recover.
// ---------------------------------------------------------------------------
const QUEUE_DELAY_MS = parseInt(process.env.QUEUE_DELAY_MS || "30000", 10);

const queue = [];
let queueRunning = false;

function enqueue(label, fn) {
  return new Promise((resolve, reject) => {
    queue.push({ label, fn, resolve, reject });
    console.log(`[queue] Enqueued "${label}" (depth: ${queue.length})`);
    drainQueue();
  });
}

async function drainQueue() {
  if (queueRunning) return;
  queueRunning = true;

  while (queue.length > 0) {
    const { label, fn, resolve, reject } = queue.shift();
    console.log(`[queue] Running "${label}" (remaining: ${queue.length})`);
    try {
      const result = await fn();
      resolve(result);
    } catch (err) {
      reject(err);
    }

    // Cooldown between executions — give the gateway time to recover
    if (queue.length > 0) {
      console.log(`[queue] Cooling down ${QUEUE_DELAY_MS}ms before next job…`);
      await new Promise((r) => setTimeout(r, QUEUE_DELAY_MS));
    }
  }

  queueRunning = false;
}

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

    const { stdout, stderr } = await enqueue(`cron-add:${name}`, () =>
      execFileAsync(OPENCLAW_BIN, args, {
        timeout: 30_000,
        env: { ...process.env },
      })
    );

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

    // Set 30-minute timeout so agents aren't killed mid-task (default is 30s)
    if (jobId) {
      try {
        const { stdout: editOut } = await execFileAsync(
          OPENCLAW_BIN,
          ["cron", "edit", jobId, "--timeout", "1800000"],
          { timeout: 15_000, env: { ...process.env } }
        );
        console.log(`[cron-bridge] Set timeout=1800000 on ${jobId}: ${editOut.trim()}`);
      } catch (editErr) {
        console.warn(`[cron-bridge] Could not set timeout on ${jobId}:`, editErr.message);
        // non-fatal — job was created successfully
      }
    }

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
// POST /cron/run — manually trigger cron jobs via `openclaw cron run`
//
// Accepts { jobs: ["job-name-1", "job-name-2", ...] } or { job: "single" }.
// Each run is queued serially with a delay between executions so the gateway
// isn't overwhelmed. Returns immediately with a batch ID; results stream to
// the journal log.
// ---------------------------------------------------------------------------
let batchCounter = 0;

app.post("/cron/run", async (req, res) => {
  const { jobs, job } = req.body;

  // Normalize to an array
  const jobList = jobs || (job ? [job] : []);
  if (jobList.length === 0) {
    return res
      .status(400)
      .json({ error: "jobs (array) or job (string) is required" });
  }

  const batchId = `batch-${++batchCounter}-${Date.now()}`;
  console.log(
    `[cron-bridge] /cron/run batch=${batchId} jobs=[${jobList.join(", ")}]`
  );

  // Resolve job names → UUIDs once before the run loop.
  // `openclaw cron run` requires a UUID, not a name string.
  let nameToId = {};
  try {
    const { stdout: listOut } = await execFileAsync(
      OPENCLAW_BIN,
      ["cron", "list", "--json"],
      { timeout: 15_000, env: { ...process.env } }
    );
    const listed = JSON.parse(listOut.trim());
    const arr = Array.isArray(listed) ? listed : (listed.jobs || listed.data || []);
    for (const j of arr) {
      const n = j.name || j.jobName || j.job_name || "";
      const id = j.id || j.jobId || j.job_id || j._id || "";
      if (n && id) nameToId[n] = id;
    }
    console.log(`[cron-bridge] name→id map: ${JSON.stringify(nameToId)}`);
  } catch (listErr) {
    console.warn("[cron-bridge] Could not list jobs for name→id resolution:", listErr.message);
    // non-fatal — falls back to passing name directly (may fail if openclaw requires UUID)
  }

  // Fire-and-forget: enqueue all jobs, respond immediately so the caller
  // doesn't time out waiting for N × 30s of sequential runs.
  const results = [];

  const batchPromise = (async () => {
    for (const name of jobList) {
      // Use UUID when available — openclaw cron run requires a UUID not a name
      const jobRef = nameToId[name] || name;
      console.log(`[cron-bridge] run "${name}" → using ref: ${jobRef}`);
      try {
        const { stdout, stderr } = await enqueue(`cron-run:${name}`, () =>
          execFileAsync(OPENCLAW_BIN, ["cron", "run", jobRef], {
            timeout: 120_000,
            env: { ...process.env },
          })
        );
        console.log(`[cron-bridge] run ${name} ok: ${stdout.trim()}`);
        results.push({ name, ok: true, stdout: stdout.trim() });
      } catch (err) {
        console.error(`[cron-bridge] run ${name} failed:`, err.message);
        results.push({ name, ok: false, error: err.message });
      }
    }
    console.log(
      `[cron-bridge] batch=${batchId} complete: ${results.filter((r) => r.ok).length}/${results.length} succeeded`
    );
  })();

  // If only one job, wait for it and return the result synchronously.
  // For multiple jobs, respond immediately with the batch ID.
  if (jobList.length === 1) {
    await batchPromise;
    const r = results[0];
    return res.json({ ok: r.ok, batchId, results });
  }

  // Multiple jobs — respond immediately, let them drain in the background
  res.json({
    ok: true,
    batchId,
    queued: jobList.length,
    message: `${jobList.length} jobs queued with ${QUEUE_DELAY_MS}ms delay between each`,
  });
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
// POST /cron/timeout — set timeout on an existing cron job
// ---------------------------------------------------------------------------
app.post("/cron/timeout", async (req, res) => {
  try {
    const { jobId, timeout = 1800000 } = req.body;
    if (!jobId) return res.status(400).json({ error: "jobId is required" });
    const { stdout } = await execFileAsync(
      OPENCLAW_BIN,
      ["cron", "edit", jobId, "--timeout", String(timeout)],
      { timeout: 15_000, env: { ...process.env } }
    );
    console.log(`[cron-bridge] Set timeout=${timeout} on ${jobId}: ${stdout.trim()}`);
    res.json({ ok: true, jobId, timeout, stdout: stdout.trim() });
  } catch (err) {
    const msg = err.message || String(err);
    console.error(`[cron-bridge] Timeout set failed:`, msg);
    res.status(500).json({ error: msg });
  }
});

// ---------------------------------------------------------------------------
// POST /cron/update — update the message/model on an existing cron job
// ---------------------------------------------------------------------------
app.post("/cron/update", async (req, res) => {
  try {
    const { jobId, message, model } = req.body;

    if (!jobId || !message) {
      return res.status(400).json({ error: "jobId and message are required" });
    }

    const args = ["cron", "edit", jobId, "--message", message];
    if (model) args.push("--model", model);

    console.log(`[cron-bridge] Updating cron job payload: ${jobId}`);

    const { stdout, stderr } = await execFileAsync(OPENCLAW_BIN, args, {
      timeout: 30_000,
      env: { ...process.env },
    });

    console.log(`[cron-bridge] edit stdout: ${stdout}`);
    if (stderr) console.log(`[cron-bridge] edit stderr: ${stderr}`);

    res.json({ ok: true, jobId, stdout: stdout.trim() });
  } catch (err) {
    const msg = err.message || String(err);
    console.error(`[cron-bridge] Update failed:`, msg);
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
// GET /queue/status — inspect queue depth (useful for debugging)
// ---------------------------------------------------------------------------
app.get("/queue/status", (_req, res) => {
  res.json({
    ok: true,
    depth: queue.length,
    running: queueRunning,
    delayMs: QUEUE_DELAY_MS,
  });
});

// ---------------------------------------------------------------------------
// Health check
// ---------------------------------------------------------------------------
app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "ultron-cron-bridge",
    queueDepth: queue.length,
    queueRunning,
  });
});

// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`[cron-bridge] Listening on port ${PORT}`);
  console.log(`[cron-bridge] openclaw bin: ${OPENCLAW_BIN}`);
});
