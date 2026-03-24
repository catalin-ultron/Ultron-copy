/**
 * Mission Engine — Anthropic API agent loop in TypeScript.
 *
 * This is the "Claude Code pattern": call Claude API → if tool_use → execute
 * tool → feed result back → repeat. No CLI, no processes, just HTTP requests.
 *
 * Runs entirely on Vercel. Each function call is <30s.
 *
 * Env: ANTHROPIC_API_KEY
 */

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-4-5-20251001";

// ─── Tool Executors ──────────────────────────────────────────────────────────

interface ToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

async function execWebSearch(query: string, count = 6): Promise<string> {
  const key = process.env.BRAVE_API_KEY;
  if (!key) {
    return "Web search unavailable (BRAVE_API_KEY not set). Use your training knowledge but flag it as unverified.";
  }

  try {
    const res = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}&extra_snippets=true`,
      {
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip",
          "X-Subscription-Token": key,
        },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) return `Search failed (HTTP ${res.status})`;

    const data = await res.json();
    const results = data.web?.results || [];

    if (results.length === 0) return "No search results found.";

    return results
      .map((r: { title?: string; description?: string; url?: string; extra_snippets?: string[] }) => {
        let line = `- ${r.title}: ${r.description} [${r.url}]`;
        if (r.extra_snippets && r.extra_snippets.length > 0) {
          line += "\n" + r.extra_snippets.map((s: string) => `  > ${s}`).join("\n");
        }
        return line;
      })
      .join("\n");
  } catch (err) {
    return `Search error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function execScrapeUrl(url: string): Promise<string> {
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
    return `Scrape failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

function execCalculate(expression: string): string {
  try {
    const sanitized = expression.replace(/[^0-9+\-*/().%\s]/g, "");
    const withPercent = sanitized.replace(/(\d+(?:\.\d+)?)%/g, "($1/100)");
    const result = new Function(`return (${withPercent})`)();
    if (typeof result !== "number" || !isFinite(result)) {
      return `Invalid result: ${result}`;
    }
    return `${expression} = ${Number.isInteger(result) ? result.toLocaleString() : result.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
  } catch (err) {
    return `Calculation error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function executeTool(name: string, input: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "web_search":
      return execWebSearch((input.query as string) || "");
    case "scrape_url":
      return execScrapeUrl((input.url as string) || "");
    case "calculate":
      return execCalculate((input.expression as string) || "");
    default:
      return `Unknown tool: ${name}`;
  }
}

// ─── Agent Loop ──────────────────────────────────────────────────────────────

interface ContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
}

interface RunAgentOptions {
  system: string;
  userMessage: string;
  tools?: ToolDefinition[];
  maxTurns?: number;
  model?: string;
}

/**
 * Run a single agent: Claude API call with tool-use loop.
 */
export async function runAgent({
  system,
  userMessage,
  tools = [],
  maxTurns = 5,
  model = DEFAULT_MODEL,
}: RunAgentOptions): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }

  const messages: Array<{ role: string; content: string | ContentBlock[] }> = [
    { role: "user", content: userMessage },
  ];

  for (let turn = 0; turn < maxTurns; turn++) {
    const body: Record<string, unknown> = {
      model,
      max_tokens: 4096,
      system,
      messages,
    };

    // Only include tools if we have them and aren't on the last turn
    if (tools.length > 0 && turn < maxTurns - 1) {
      body.tools = tools;
    }

    const res = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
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
    const content: ContentBlock[] = data.content || [];
    const stopReason = data.stop_reason;

    const textBlocks = content.filter((b) => b.type === "text");
    const toolUseBlocks = content.filter((b) => b.type === "tool_use");

    if (stopReason === "tool_use" && toolUseBlocks.length > 0) {
      messages.push({ role: "assistant", content });

      const toolResults: Array<{ type: string; tool_use_id: string; content: string }> = [];
      for (const toolBlock of toolUseBlocks) {
        const result = await executeTool(toolBlock.name!, toolBlock.input || {});
        toolResults.push({
          type: "tool_result",
          tool_use_id: toolBlock.id!,
          content: result,
        });
      }

      messages.push({ role: "user", content: toolResults as unknown as ContentBlock[] });
      continue;
    }

    const finalText = textBlocks.map((b) => b.text).join("\n\n");
    return finalText || "(Agent returned empty response)";
  }

  return "(Agent reached maximum turns without completing)";
}

/**
 * Run the orchestrator: returns a structured plan.
 */
export async function runOrchestrator({
  objective,
  orchestratorPrompt,
  userContext = "",
  model = DEFAULT_MODEL,
}: {
  objective: string;
  orchestratorPrompt: string;
  userContext?: string;
  model?: string;
}): Promise<{ plan_summary: string; sub_tasks: Array<{ id: string; skill: string; instruction: string; depends_on: string[] }> }> {
  const userMessage = userContext
    ? `OBJECTIVE: ${objective}\n\nUSER CONTEXT:\n${userContext}`
    : `OBJECTIVE: ${objective}`;

  const text = await runAgent({
    system: orchestratorPrompt,
    userMessage,
    tools: [],
    maxTurns: 1,
    model,
  });

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(`Orchestrator did not return valid JSON: ${text.slice(0, 300)}`);
  }

  const plan = JSON.parse(jsonMatch[0]);
  if (!plan.sub_tasks || !Array.isArray(plan.sub_tasks)) {
    throw new Error("Plan missing sub_tasks array");
  }
  return plan;
}

/**
 * Run the synthesizer: compiles results into a final report.
 */
export async function runSynthesizer({
  objective,
  results,
  synthesizerPrompt,
  model = DEFAULT_MODEL,
}: {
  objective: string;
  results: Array<{ instruction: string; result: string }>;
  synthesizerPrompt: string;
  model?: string;
}): Promise<string> {
  const resultText = results
    .map((r, i) => `### Sub-task ${i + 1}: ${r.instruction}\n\n${r.result}`)
    .join("\n\n---\n\n");

  const userMessage = `MISSION OBJECTIVE: ${objective}\n\nSUB-TASK RESULTS:\n\n${resultText}`;

  return runAgent({
    system: synthesizerPrompt,
    userMessage,
    tools: [],
    maxTurns: 1,
    model,
  });
}

export { DEFAULT_MODEL };
export type { ToolDefinition };
