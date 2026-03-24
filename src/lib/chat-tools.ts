/**
 * Tool definitions and executors for the chat LLM.
 *
 * When the model is called with these tools, it can invoke them mid-response
 * to fetch real data instead of hallucinating. The tool-call loop in
 * route.ts handles execution and feeds results back to the model.
 */

// ─── Tool Schemas (OpenAI function-calling format) ───────────────────────────

export const CHAT_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "web_search",
      description:
        "Search the web for current information about companies, products, pricing, market data, news, statistics, or any factual query. Use this whenever you need real-time or specific data you're not confident about.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "The search query. Be specific — include company names, product names, and what you're looking for (e.g. 'HubSpot Sales Hub pricing plans 2026').",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "web_search_multiple",
      description:
        "Run multiple web searches in parallel. Use this when comparing products/companies or when you need data about several entities at once.",
      parameters: {
        type: "object",
        properties: {
          queries: {
            type: "array",
            items: { type: "string" },
            description:
              "Array of search queries to run in parallel (max 5).",
          },
        },
        required: ["queries"],
      },
    },
  },
];

// Friendly labels shown to the user while tools execute
export const TOOL_STATUS_LABELS: Record<string, string> = {
  web_search: "Searching the web",
  web_search_multiple: "Running multiple searches",
};

// ─── Tool Executors ──────────────────────────────────────────────────────────

interface SearchResult {
  title: string;
  url: string;
  description: string;
  extra_snippets: string[];
}

async function braveSearchTool(
  query: string,
  count = 6
): Promise<SearchResult[]> {
  const key = process.env.BRAVE_API_KEY;
  if (!key) {
    console.warn("[braveSearchTool] BRAVE_API_KEY not set");
    return [];
  }
  try {
    console.log(`[braveSearchTool] searching: "${query}"`);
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
    if (!res.ok) {
      console.warn(`[braveSearchTool] HTTP ${res.status}`);
      return [];
    }
    const data = await res.json();
    const results = (data.web?.results || []).map(
      (r: {
        title?: string;
        url?: string;
        description?: string;
        extra_snippets?: string[];
      }) => ({
        title: r.title || "",
        url: r.url || "",
        description: r.description || "",
        extra_snippets: r.extra_snippets || [],
      })
    );
    console.log(`[braveSearchTool] ${results.length} results for: "${query}"`);
    return results;
  } catch (err) {
    console.warn("[braveSearchTool] failed:", err);
    return [];
  }
}

function formatResults(results: SearchResult[]): string {
  if (results.length === 0)
    return "No results found. Use your general knowledge but clearly note which claims should be verified.";
  return results
    .map((r) => {
      let line = `- ${r.title}: ${r.description} [${r.url}]`;
      if (r.extra_snippets.length > 0) {
        line += "\n" + r.extra_snippets.map((s) => `  > ${s}`).join("\n");
      }
      return line;
    })
    .join("\n");
}

/**
 * Execute a tool call and return the result string.
 */
export async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  switch (name) {
    case "web_search": {
      const query = (args.query as string) || "";
      const results = await braveSearchTool(query);
      return formatResults(results);
    }
    case "web_search_multiple": {
      const queries = ((args.queries as string[]) || []).slice(0, 5);
      const allResults = await Promise.all(
        queries.map(async (q) => {
          const results = await braveSearchTool(q);
          return `### ${q}\n${formatResults(results)}`;
        })
      );
      return allResults.join("\n\n");
    }
    default:
      return `Unknown tool: ${name}`;
  }
}
