/**
 * Agent Loop Engine
 *
 * This is the core execution engine — the same pattern Claude Code uses.
 * Each "agent" is a Claude API conversation with tools. The loop:
 *
 *   1. Send messages to Claude API
 *   2. If response contains tool_use → execute tool → feed result back → repeat
 *   3. If response is text → done, return the text
 *
 * No CLI. No processes. Each agent is just HTTP requests.
 * Multiple agents can run in parallel via Promise.all().
 *
 * Env vars:
 *   ANTHROPIC_API_KEY — Anthropic API key
 *   BRAVE_API_KEY     — for web_search tool
 */

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const BRAVE_API_KEY = process.env.BRAVE_API_KEY || "";
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-4-5-20251001";

// ─── Tool Executors ──────────────────────────────────────────────────────────

/**
 * Execute a web search via Brave Search API.
 */
async function execWebSearch(query, count = 6) {
  if (!BRAVE_API_KEY) {
    return "Web search unavailable (BRAVE_API_KEY not set). Use your training knowledge but flag it as unverified.";
  }

  try {
    const res = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}&extra_snippets=true`,
      {
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip",
          "X-Subscription-Token": BRAVE_API_KEY,
        },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) return `Search failed (HTTP ${res.status})`;

    const data = await res.json();
    const results = data.web?.results || [];

    if (results.length === 0) return "No search results found.";

    return results
      .map((r) => {
        let line = `- ${r.title}: ${r.description} [${r.url}]`;
        if (r.extra_snippets?.length > 0) {
          line += "\n" + r.extra_snippets.map((s) => `  > ${s}`).join("\n");
        }
        return line;
      })
      .join("\n");
  } catch (err) {
    return `Search error: ${err.message}`;
  }
}

/**
 * Scrape text content from a URL.
 */
async function execScrapeUrl(url) {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; UltronBot/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
    });

    if (!res.ok) return `Failed to fetch ${url}: HTTP ${res.status}`;

    const html = await res.text();

    const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || "";
    const metaDesc =
      html.match(/<meta[^>]*name="description"[^>]*content="([^"]+)"/i)?.[1]?.trim() || "";

    let text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, "")
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, " ")
      .trim();

    if (text.length > 4000) text = text.slice(0, 4000) + "... [truncated]";

    return [
      title ? `Title: ${title}` : null,
      metaDesc ? `Description: ${metaDesc}` : null,
      `URL: ${url}`,
      `\n${text}`,
    ]
      .filter(Boolean)
      .join("\n");
  } catch (err) {
    return `Scrape failed: ${err.message}`;
  }
}

/**
 * Safe math evaluator.
 */
function execCalculate(expression) {
  try {
    const sanitized = expression.replace(/[^0-9+\-*/().%\s]/g, "");
    const withPercent = sanitized.replace(/(\d+(?:\.\d+)?)%/g, "($1/100)");
    const result = new Function(`return (${withPercent})`)();
    if (typeof result !== "number" || !isFinite(result)) {
      return `Invalid result: ${result}`;
    }
    return `${expression} = ${Number.isInteger(result) ? result.toLocaleString() : result.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
  } catch (err) {
    return `Calculation error: ${err.message}`;
  }
}

/**
 * Execute a tool call and return the result string.
 */
async function executeTool(name, input) {
  switch (name) {
    case "web_search":
      return execWebSearch(input.query || "");
    case "scrape_url":
      return execScrapeUrl(input.url || "");
    case "calculate":
      return execCalculate(input.expression || "");
    default:
      return `Unknown tool: ${name}`;
  }
}

// ─── Agent Loop ──────────────────────────────────────────────────────────────

/**
 * Run a single agent: Claude API call with tool-use loop.
 *
 * @param {object} options
 * @param {string} options.system - System prompt
 * @param {string} options.userMessage - User message (the task)
 * @param {Array} options.tools - Tool definitions (Anthropic format)
 * @param {number} options.maxTurns - Max tool-use rounds (default 5)
 * @param {string} options.model - Model ID (default haiku)
 * @param {function} options.onToolUse - Callback when a tool is called: (toolName, input) => void
 * @returns {Promise<string>} - The agent's final text response
 */
async function runAgent({
  system,
  userMessage,
  tools = [],
  maxTurns = 5,
  model = DEFAULT_MODEL,
  onToolUse = null,
}) {
  if (!ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }

  const messages = [{ role: "user", content: userMessage }];

  for (let turn = 0; turn < maxTurns; turn++) {
    // Build request
    const body = {
      model,
      max_tokens: 4096,
      system,
      messages,
    };

    // Only include tools if we have them and aren't on the last turn
    if (tools.length > 0 && turn < maxTurns - 1) {
      body.tools = tools;
    }

    // Call Anthropic API
    const res = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Anthropic API error ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const content = data.content || [];
    const stopReason = data.stop_reason;

    // Extract text blocks
    const textBlocks = content.filter((b) => b.type === "text");
    const toolUseBlocks = content.filter((b) => b.type === "tool_use");

    // If there are tool calls, execute them and continue
    if (stopReason === "tool_use" && toolUseBlocks.length > 0) {
      // Add assistant message with all content blocks
      messages.push({ role: "assistant", content });

      // Execute tools and build result blocks
      const toolResults = [];
      for (const toolBlock of toolUseBlocks) {
        if (onToolUse) {
          onToolUse(toolBlock.name, toolBlock.input);
        }

        const result = await executeTool(toolBlock.name, toolBlock.input || {});

        toolResults.push({
          type: "tool_result",
          tool_use_id: toolBlock.id,
          content: result,
        });
      }

      // Add tool results as user message
      messages.push({ role: "user", content: toolResults });
      continue;
    }

    // No tool calls — return the text response
    const finalText = textBlocks.map((b) => b.text).join("\n\n");
    return finalText || "(Agent returned empty response)";
  }

  // Hit max turns — extract whatever text we have from the last response
  return "(Agent reached maximum turns without completing)";
}

/**
 * Run the orchestrator: takes an objective and returns a structured plan.
 *
 * @param {string} objective - The mission objective
 * @param {string} orchestratorPrompt - System prompt for the orchestrator
 * @param {string} userContext - Additional context (company info, etc.)
 * @param {string} model - Model ID
 * @returns {Promise<object>} - Parsed plan { plan_summary, sub_tasks }
 */
async function runOrchestrator({ objective, orchestratorPrompt, userContext = "", model = DEFAULT_MODEL }) {
  const userMessage = userContext
    ? `OBJECTIVE: ${objective}\n\nUSER CONTEXT:\n${userContext}`
    : `OBJECTIVE: ${objective}`;

  const text = await runAgent({
    system: orchestratorPrompt,
    userMessage,
    tools: [], // Orchestrator doesn't need tools — just plans
    maxTurns: 1,
    model,
  });

  // Parse JSON from response (may be wrapped in markdown code fences)
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(`Orchestrator did not return valid JSON: ${text.slice(0, 300)}`);
  }

  try {
    const plan = JSON.parse(jsonMatch[0]);
    if (!plan.sub_tasks || !Array.isArray(plan.sub_tasks)) {
      throw new Error("Plan missing sub_tasks array");
    }
    return plan;
  } catch (err) {
    throw new Error(`Failed to parse orchestrator plan: ${err.message}\nRaw: ${text.slice(0, 500)}`);
  }
}

/**
 * Run the synthesizer: takes sub-task results and produces a final report.
 *
 * @param {string} objective - Original objective
 * @param {Array} results - Array of { instruction, result } from sub-tasks
 * @param {string} synthesizerPrompt - System prompt
 * @param {string} model - Model ID
 * @returns {Promise<string>} - Final synthesized report
 */
async function runSynthesizer({ objective, results, synthesizerPrompt, model = DEFAULT_MODEL }) {
  const resultText = results
    .map((r, i) => `### Sub-task ${i + 1}: ${r.instruction}\n\n${r.result}`)
    .join("\n\n---\n\n");

  const userMessage = `MISSION OBJECTIVE: ${objective}\n\nSUB-TASK RESULTS:\n\n${resultText}`;

  return runAgent({
    system: synthesizerPrompt,
    userMessage,
    tools: [], // Synthesizer doesn't need tools — just writing
    maxTurns: 1,
    model,
  });
}

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  runAgent,
  runOrchestrator,
  runSynthesizer,
  executeTool,
  DEFAULT_MODEL,
};
