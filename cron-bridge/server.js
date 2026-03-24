/**
 * Ultron Cron Bridge
 *
 * HTTP server on Hetzner that bridges Vercel → agent execution.
 *
 * Two execution modes:
 *   1. /cron/run → Full agent pipeline via run-agent.sh (Claude Code CLI, 3-5 min)
 *   2. /mission/run → Lightweight skill-based missions via Anthropic API (1-2 min)
 *
 * The mission system is the "Claude Code pattern" — orchestrator breaks work
 * into sub-tasks, each runs as a focused API call with tools, results are
 * synthesized and posted back to the conversation.
 *
 * Env vars:
 *   WEBHOOK_SECRET   — shared secret for auth
 *   PORT             — listen port (default 3033)
 *   OPENCLAW_BIN     — path to openclaw binary (default "openclaw")
 *   QUEUE_DELAY_MS   — delay between queued cron executions (default 30000)
 *   ANTHROPIC_API_KEY — for mission system (direct API calls)
 *   BRAVE_API_KEY     — for web_search tool
 *   APP_URL           — Ultron app URL for callbacks
 */

const express = require("express");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

// Mission system
const { runAgent, runOrchestrator, runSynthesizer } = require("./agent-loop");
const {
  SKILLS,
  ORCHESTRATOR_SYSTEM_PROMPT,
  SYNTHESIZER_SYSTEM_PROMPT,
} = require("./skills");

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
const PORT = parseInt(process.env.PORT || "3033", 10);
const OPENCLAW_BIN = process.env.OPENCLAW_BIN || "openclaw";
const QUEUE_DELAY_MS = parseInt(process.env.QUEUE_DELAY_MS || "30000", 10);
const APP_URL = process.env.APP_URL || "https://app.51ultron.com";

if (!WEBHOOK_SECRET) {
  console.error("[cron-bridge] FATAL: WEBHOOK_SECRET is not set");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Serial queue for cron jobs (agent CLI runs)
// Missions bypass this queue — they use the API directly.
// ---------------------------------------------------------------------------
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
    try { resolve(await fn()); } catch (err) { reject(err); }
    if (queue.length > 0) {
      console.log(`[queue] Cooling down ${QUEUE_DELAY_MS}ms...`);
      await new Promise((r) => setTimeout(r, QUEUE_DELAY_MS));
    }
  }
  queueRunning = false;
}

// ---------------------------------------------------------------------------
// Auth middleware
// ---------------------------------------------------------------------------
const app = express();
app.use(express.json({ limit: "1mb" }));

function authenticate(req, res, next) {
  const token =
    req.headers["x-webhook-secret"] ||
    req.headers["authorization"]?.replace("Bearer ", "");
  if (token !== WEBHOOK_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.use(authenticate);

// ---------------------------------------------------------------------------
// POST /cron/create — create cron job via openclaw CLI
// ---------------------------------------------------------------------------
app.post("/cron/create", async (req, res) => {
  try {
    const { name, schedule, model, message, sessionTarget } = req.body;
    if (!name || !schedule || !message) {
      return res.status(400).json({ error: "name, schedule, and message are required" });
    }

    const args = ["cron", "add", "--name", name, "--cron", schedule,
      "--session", sessionTarget || "isolated", "--message", message, "--no-deliver"];
    if (model) args.push("--model", model);

    const { stdout } = await enqueue(`cron-add:${name}`, () =>
      execFileAsync(OPENCLAW_BIN, args, { timeout: 30_000, env: { ...process.env } })
    );

    let jobId = null;
    try {
      const parsed = JSON.parse(stdout.trim());
      jobId = parsed.jobId || parsed.id;
    } catch {
      const match = stdout.match(/(?:id|jobId)[:\s]+["']?([a-zA-Z0-9_-]+)/i);
      if (match) jobId = match[1];
    }

    res.json({ ok: true, jobId, stdout: stdout.trim() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /cron/run — fire agents via run-agent.sh (full pipeline)
// ---------------------------------------------------------------------------
let batchCounter = 0;

app.post("/cron/run", async (req, res) => {
  const { jobs, job, workspace_code, task_id } = req.body;
  const jobList = jobs || (job ? [job] : []);
  if (jobList.length === 0) {
    return res.status(400).json({ error: "jobs or job is required" });
  }

  const batchId = `batch-${++batchCounter}-${Date.now()}`;
  console.log(`[cron-bridge] /cron/run batch=${batchId} jobs=[${jobList.join(", ")}]`);

  const results = [];
  const batchPromise = (async () => {
    for (const name of jobList) {
      try {
        const agentMatch = name.match(/—\s*(\w+)$/);
        const agentName = agentMatch ? agentMatch[1] : name;

        const envParts = [];
        if (workspace_code) envParts.push(`ULTRON_WORKSPACE='${workspace_code}'`);
        if (task_id) envParts.push(`ULTRON_TASK_ID='${task_id}'`);
        if (process.env.ANTHROPIC_API_KEY) envParts.push(`ANTHROPIC_API_KEY='${process.env.ANTHROPIC_API_KEY}'`);

        const cmd = `${envParts.join(" ")} bash /home/ultron-agent/run-agent.sh ${agentName}`;

        const { stdout } = await enqueue(`cron-run:${name}`, () =>
          execFileAsync("su", ["-", "ultron-agent", "-c", cmd], {
            timeout: 300_000,
            env: { ...process.env },
          })
        );

        results.push({ name, ok: true, stdout: stdout.trim().slice(0, 500) });
      } catch (err) {
        results.push({ name, ok: false, error: err.message });
      }
    }
  })();

  if (jobList.length === 1) {
    await batchPromise;
    return res.json({ ok: results[0]?.ok, batchId, results });
  }

  batchPromise.catch(() => {});
  res.json({ ok: true, batchId, queued: jobList.length });
});

// ---------------------------------------------------------------------------
// POST /cron/run-custom — custom deployment agent
// ---------------------------------------------------------------------------
app.post("/cron/run-custom", async (req, res) => {
  const { instruction } = req.body;
  if (!instruction) return res.status(400).json({ error: "instruction is required" });

  res.json({ ok: true, message: "Custom deployment queued" });

  enqueue("custom", async () => {
    const { stdout } = await execFileAsync("su", [
      "-", "ultron-agent", "-c",
      `echo '${instruction.replace(/'/g, "'\\''")}' | claude --print --model haiku --max-turns 5 < /dev/null 2>&1`
    ], { timeout: 120_000, env: { ...process.env } });
    return stdout;
  }).catch((err) => console.error("[custom] failed:", err.message));
});

// ---------------------------------------------------------------------------
// POST /mission/run — Skill-based mission orchestration
//
// This is the Claude Code pattern. Instead of firing heavy CLI processes,
// it uses direct Anthropic API calls with tool-calling loops.
//
// Flow:
//   1. Orchestrator (1 API call) → breaks objective into sub-tasks + assigns skills
//   2. Sub-task agents (parallel API calls) → each runs a skill with tools
//   3. Synthesizer (1 API call) → compiles results into actionable report
//   4. Posts result back to conversation
//
// Cost: ~$0.10-0.15 per mission (Haiku)
// Time: ~1-2 min (sub-tasks run in parallel)
// RAM: ~50KB (just HTTP requests, no CLI processes)
// ---------------------------------------------------------------------------
let missionCounter = 0;

app.post("/mission/run", async (req, res) => {
  const {
    mission_id,
    conversation_id,
    workspace_code,
    objective,
    user_context,
    model,
  } = req.body;

  if (!objective) {
    return res.status(400).json({ error: "objective is required" });
  }

  const id = mission_id || `mission-${++missionCounter}-${Date.now()}`;
  console.log(`[mission] ${id}: "${objective.slice(0, 100)}"`);

  // Respond immediately — mission runs in background
  res.json({
    ok: true,
    mission_id: id,
    message: "Mission dispatched — orchestrator planning sub-tasks",
  });

  // ── Helpers ──

  async function postActivity(action, detail) {
    if (!workspace_code) return;
    try {
      await fetch(`${APP_URL}/api/mc/activity`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-webhook-secret": WEBHOOK_SECRET },
        body: JSON.stringify({ workspace_code, agent: "ultron", action, detail }),
      });
    } catch (err) {
      console.warn(`[mission] activity failed: ${err.message}`);
    }
  }

  async function postResult(content) {
    if (!conversation_id) return;
    try {
      await fetch(`${APP_URL}/api/chat/mission-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-webhook-secret": WEBHOOK_SECRET },
        body: JSON.stringify({ conversation_id, mission_id: id, content }),
      });
    } catch (err) {
      console.warn(`[mission] result post failed: ${err.message}`);
    }
  }

  // ── Execute mission in background ──

  (async () => {
    const startTime = Date.now();

    try {
      // ── Step 1: Orchestrator plans the mission ──
      await postActivity(
        `planning: "${objective.slice(0, 60)}"`,
        "Orchestrator breaking objective into sub-tasks"
      );

      console.log(`[mission] ${id} — Step 1: Orchestrator planning`);

      const plan = await runOrchestrator({
        objective,
        orchestratorPrompt: ORCHESTRATOR_SYSTEM_PROMPT,
        userContext: user_context || "",
        model: model || undefined,
      });

      console.log(`[mission] ${id} — Plan: ${plan.sub_tasks.length} sub-tasks`);

      await postActivity(
        `planned: ${plan.sub_tasks.length} sub-tasks`,
        plan.plan_summary || "Plan created"
      );

      // ── Step 2: Execute sub-tasks ──
      // Group by dependencies: run independent tasks in parallel,
      // then dependent tasks after their dependencies complete.
      const taskResults = new Map(); // id → { instruction, result }

      // Sort into waves: wave 0 = no dependencies, wave 1 = depends on wave 0, etc.
      const waves = [];
      const assigned = new Set();

      for (let wave = 0; wave < 5 && assigned.size < plan.sub_tasks.length; wave++) {
        const currentWave = [];
        for (const st of plan.sub_tasks) {
          if (assigned.has(st.id)) continue;
          const deps = st.depends_on || [];
          if (deps.every((d) => assigned.has(d))) {
            currentWave.push(st);
          }
        }
        for (const st of currentWave) assigned.add(st.id);
        if (currentWave.length > 0) waves.push(currentWave);
      }

      console.log(`[mission] ${id} — ${waves.length} execution waves: ${waves.map((w) => w.length).join(" → ")}`);

      for (let waveIdx = 0; waveIdx < waves.length; waveIdx++) {
        const wave = waves[waveIdx];
        const isParallel = wave.length > 1;

        console.log(`[mission] ${id} — Wave ${waveIdx + 1}: ${wave.length} tasks ${isParallel ? "(parallel)" : "(sequential)"}`);

        // Run all tasks in this wave in parallel
        const waveResults = await Promise.allSettled(
          wave.map(async (st) => {
            const skill = SKILLS[st.skill];
            if (!skill) {
              return { instruction: st.instruction, result: `Unknown skill: ${st.skill}` };
            }

            await postActivity(
              `executing: ${st.instruction.slice(0, 60)}`,
              `Using skill: ${skill.name}`
            );

            // Inject dependency results into the instruction if needed
            let enrichedInstruction = st.instruction;
            const deps = st.depends_on || [];
            if (deps.length > 0) {
              const depResults = deps
                .map((d) => taskResults.get(d))
                .filter(Boolean)
                .map((r) => `### Previous finding: ${r.instruction}\n${r.result}`)
                .join("\n\n");
              if (depResults) {
                enrichedInstruction += `\n\nCONTEXT FROM PREVIOUS SUB-TASKS:\n${depResults}`;
              }
            }

            // Add user context if provided
            if (user_context) {
              enrichedInstruction += `\n\nUSER CONTEXT:\n${user_context}`;
            }

            console.log(`[mission] ${id} — Running: ${skill.name} → "${st.instruction.slice(0, 80)}"`);

            const result = await runAgent({
              system: skill.system_prompt,
              userMessage: enrichedInstruction,
              tools: skill.tools || [],
              maxTurns: skill.max_turns || 4,
              model: model || undefined,
              onToolUse: (toolName, input) => {
                const label = toolName === "web_search"
                  ? `searching: "${(input.query || "").slice(0, 50)}"`
                  : toolName === "scrape_url"
                  ? `reading: ${(input.url || "").slice(0, 50)}`
                  : `calculating: ${(input.expression || "").slice(0, 40)}`;
                postActivity(label, `Sub-task: ${st.instruction.slice(0, 40)}`);
              },
            });

            await postActivity(
              `completed: ${st.instruction.slice(0, 60)}`,
              `${result.length} chars of findings`
            );

            return { instruction: st.instruction, result };
          })
        );

        // Collect results
        for (let i = 0; i < wave.length; i++) {
          const st = wave[i];
          const wr = waveResults[i];
          if (wr.status === "fulfilled") {
            taskResults.set(st.id, wr.value);
          } else {
            taskResults.set(st.id, {
              instruction: st.instruction,
              result: `Failed: ${wr.reason?.message || "Unknown error"}`,
            });
          }
        }
      }

      // ── Step 3: Synthesizer compiles results ──
      console.log(`[mission] ${id} — Step 3: Synthesizing results`);

      await postActivity("synthesizing", "Compiling all findings into a report");

      const allResults = Array.from(taskResults.values());
      const finalReport = await runSynthesizer({
        objective,
        results: allResults,
        synthesizerPrompt: SYNTHESIZER_SYSTEM_PROMPT,
        model: model || undefined,
      });

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const succeeded = allResults.filter((r) => !r.result.startsWith("Failed:")).length;

      console.log(`[mission] ${id} — Done: ${succeeded}/${allResults.length} in ${elapsed}s`);

      await postActivity(
        `mission complete: "${objective.slice(0, 60)}"`,
        `${succeeded}/${allResults.length} sub-tasks, ${elapsed}s`
      );

      // Post final report to conversation
      await postResult(finalReport);

      console.log(`[mission] ${id} — Report posted (${finalReport.length} chars)`);

    } catch (err) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.error(`[mission] ${id} — Failed after ${elapsed}s:`, err.message);
      await postActivity(`mission failed`, err.message);
      await postResult(`# Mission Failed\n\n**${objective}**\n\nError: ${err.message}\n\nThe mission orchestrator encountered an error. Try breaking your request into simpler parts.`);
    }
  })();
});

// ---------------------------------------------------------------------------
// Cron management (openclaw CLI)
// ---------------------------------------------------------------------------
app.delete("/cron/remove", async (req, res) => {
  try {
    const { jobId } = req.body;
    if (!jobId) return res.status(400).json({ error: "jobId is required" });
    const { stdout } = await execFileAsync(OPENCLAW_BIN, ["cron", "rm", jobId], {
      timeout: 15_000, env: { ...process.env },
    });
    res.json({ ok: true, stdout: stdout.trim() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/cron/list", async (_req, res) => {
  try {
    const { stdout } = await execFileAsync(OPENCLAW_BIN, ["cron", "list", "--json"], {
      timeout: 15_000, env: { ...process.env },
    });
    try { res.json({ ok: true, jobs: JSON.parse(stdout) }); }
    catch { res.json({ ok: true, raw: stdout.trim() }); }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Health & status
// ---------------------------------------------------------------------------
app.get("/queue/status", (_req, res) => {
  res.json({ ok: true, depth: queue.length, running: queueRunning, delayMs: QUEUE_DELAY_MS });
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "ultron-cron-bridge",
    queueDepth: queue.length,
    queueRunning,
    skills: Object.keys(SKILLS).length,
    hasAnthropicKey: !!process.env.ANTHROPIC_API_KEY,
    hasBraveKey: !!process.env.BRAVE_API_KEY,
  });
});

// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`[cron-bridge] Listening on port ${PORT}`);
  console.log(`[cron-bridge] ${Object.keys(SKILLS).length} skills loaded`);
  console.log(`[cron-bridge] Anthropic API: ${process.env.ANTHROPIC_API_KEY ? "configured" : "NOT SET"}`);
  console.log(`[cron-bridge] Brave Search: ${process.env.BRAVE_API_KEY ? "configured" : "NOT SET"}`);
});
