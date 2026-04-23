/**
 * Skill Tools — definitions + executors for every tool a skill can use.
 *
 * Tool definitions follow Anthropic API format.
 * Executors call either external APIs or Ultron's own internal API routes.
 * Internal routes go through fetch() to keep Supabase access in one place.
 */

import type { ToolName } from "./types";

// ─── Types ───────────────────────────────────────────────────────────────────

interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
}

interface ToolContext {
  userId: string;
  workspaceCode: string;
}

// ─── Internal Helpers ────────────────────────────────────────────────────────

function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
  );
}

function internalHeaders(workspaceCode: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-webhook-secret": process.env.WEBHOOK_SECRET || "",
    "x-workspace-code": workspaceCode,
  };
}

async function internalPost(
  path: string,
  body: Record<string, unknown>,
  workspaceCode: string
): Promise<string> {
  try {
    const res = await fetch(`${getAppUrl()}${path}`, {
      method: "POST",
      headers: internalHeaders(workspaceCode),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return `API error ${res.status}: ${text.slice(0, 500)}`;
    }
    const data = await res.json();
    return JSON.stringify(data);
  } catch (err) {
    return `Request failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function internalGet(
  path: string,
  workspaceCode: string
): Promise<string> {
  try {
    const res = await fetch(`${getAppUrl()}${path}`, {
      method: "GET",
      headers: internalHeaders(workspaceCode),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return `API error ${res.status}: ${text.slice(0, 500)}`;
    }
    const data = await res.json();
    return JSON.stringify(data);
  } catch (err) {
    return `Request failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ─── External Tool Executors (reused from mission-engine patterns) ───────────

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
        if (r.extra_snippets?.length) {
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
    // SSRF protection: only allow http(s) and block private/localhost URLs
    const { isUrlSafe } = await import("@/lib/security");
    if (!isUrlSafe(url)) {
      return `Blocked: URL "${url}" is not allowed (must be public http/https).`;
    }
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

async function execCalculate(expression: string): Promise<string> {
  try {
    // Use safe recursive descent parser (no eval/Function constructor)
    const { safeCalculate } = await import("@/lib/security");
    return safeCalculate(expression);
  } catch (err) {
    return `Calculation error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ─── Apollo API Helpers ──────────────────────────────────────────────────────

async function apolloPost(endpoint: string, body: Record<string, unknown>): Promise<string> {
  const key = process.env.APOLLO_API_KEY;
  if (!key) return "Apollo API unavailable (APOLLO_API_KEY not set).";
  try {
    const res = await fetch(`https://api.apollo.io/v1/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        "X-Api-Key": key,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return `Apollo API error ${res.status}: ${text.slice(0, 500)}`;
    }
    const data = await res.json();
    return JSON.stringify(data);
  } catch (err) {
    return `Apollo request failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ─── Tool Definitions ────────────────────────────────────────────────────────

const TOOL_DEFINITIONS: Record<ToolName, ToolDefinition> = {
  web_search: {
    name: "web_search",
    description: "Search the web using Brave Search API. Returns titles, descriptions, and URLs.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        count: { type: "number", description: "Number of results (default 6, max 20)" },
      },
      required: ["query"],
    },
  },
  web_search_multiple: {
    name: "web_search_multiple",
    description:
      "Run multiple web searches in parallel. Use when you need to research several topics simultaneously.",
    input_schema: {
      type: "object",
      properties: {
        queries: {
          type: "array",
          items: { type: "string" },
          description: "Array of search queries to run in parallel",
        },
        count: { type: "number", description: "Results per query (default 5)" },
      },
      required: ["queries"],
    },
  },
  scrape_url: {
    name: "scrape_url",
    description: "Fetch and extract text content from a URL. Returns cleaned text, title, and meta description.",
    input_schema: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL to scrape" },
      },
      required: ["url"],
    },
  },
  search_memory: {
    name: "search_memory",
    description:
      "Search the user's memory store for relevant past context, facts, and preferences.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query for memory retrieval" },
        agent: { type: "string", description: "Agent/skill name to scope memories (optional)" },
      },
      required: ["query"],
    },
  },
  save_memory: {
    name: "save_memory",
    description:
      "Save an important fact, decision, or insight to the user's memory for future reference. Use layer to categorize: 'profile' for user/company identity, 'working' for active tasks/deals/sessions, 'knowledge' for research/insights/learnings.",
    input_schema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The memory content to save" },
        agent: { type: "string", description: "Agent/skill name that created this memory" },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Tags for categorization",
        },
        layer: {
          type: "string",
          enum: ["profile", "working", "knowledge"],
          description: "Memory layer: 'profile' = user/company identity & preferences, 'working' = active tasks/deals/pipeline, 'knowledge' = research/insights/market intel. Default: 'knowledge'.",
        },
      },
      required: ["text", "agent"],
    },
  },
  lookup_leads: {
    name: "lookup_leads",
    description: "Look up leads/contacts from the CRM. Can filter by status, company, score, etc.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", description: "Filter by lead status (e.g. 'active', 'qualified', 'closed')" },
        company: { type: "string", description: "Filter by company name" },
        minScore: { type: "number", description: "Minimum lead score" },
        limit: { type: "number", description: "Max results to return (default 20)" },
        query: { type: "string", description: "Free-text search across lead fields" },
      },
      required: [],
    },
  },
  save_lead: {
    name: "save_lead",
    description: "Save a new lead/contact to the CRM.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Full name" },
        email: { type: "string", description: "Email address" },
        company: { type: "string", description: "Company name" },
        title: { type: "string", description: "Job title" },
        linkedinUrl: { type: "string", description: "LinkedIn profile URL" },
        phone: { type: "string", description: "Phone number" },
        source: { type: "string", description: "Lead source (e.g. 'apollo', 'manual', 'web')" },
        notes: { type: "string", description: "Additional notes" },
      },
      required: ["name"],
    },
  },
  update_lead: {
    name: "update_lead",
    description: "Update an existing lead's status, score, or other fields.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Lead ID to update" },
        status: { type: "string", description: "New status" },
        score: { type: "number", description: "New score (0-100)" },
        notes: { type: "string", description: "Notes to append" },
        nextAction: { type: "string", description: "Next action to take" },
        nextActionDate: { type: "string", description: "Date for next action (ISO 8601)" },
      },
      required: ["id"],
    },
  },
  get_company_profile: {
    name: "get_company_profile",
    description: "Get the user's company profile including ICP, product info, and positioning.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  get_pipeline_stats: {
    name: "get_pipeline_stats",
    description:
      "Get aggregated pipeline statistics — deal counts by stage, total value, conversion rates.",
    input_schema: {
      type: "object",
      properties: {
        period: { type: "string", description: "Time period: 'week', 'month', 'quarter' (default 'month')" },
      },
      required: [],
    },
  },
  log_activity: {
    name: "log_activity",
    description: "Log an activity to the user's activity feed (visible in dashboard).",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short activity title" },
        description: { type: "string", description: "Detailed description of what happened" },
      },
      required: ["title", "description"],
    },
  },
  calculate: {
    name: "calculate",
    description:
      "Evaluate a mathematical expression. Supports +, -, *, /, %, parentheses. Use for scoring, percentages, etc.",
    input_schema: {
      type: "object",
      properties: {
        expression: { type: "string", description: "Math expression to evaluate, e.g. '(500000 * 0.15) + 2000'" },
      },
      required: ["expression"],
    },
  },
  create_task: {
    name: "create_task",
    description: "Create a task/to-do item in the user's task list.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Task title" },
        description: { type: "string", description: "Task description" },
        assignee: { type: "string", description: "Assignee name or email" },
        priority: { type: "string", description: "Priority: 'low', 'medium', 'high', 'urgent'" },
        dueDate: { type: "string", description: "Due date (ISO 8601)" },
      },
      required: ["title"],
    },
  },
  update_task: {
    name: "update_task",
    description: "Update a task's status or details.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Task ID" },
        status: { type: "string", description: "New status: 'todo', 'in-progress', 'done'" },
        title: { type: "string", description: "Updated title" },
        description: { type: "string", description: "Updated description" },
      },
      required: ["id"],
    },
  },
  save_content: {
    name: "save_content",
    description: "Save generated content (emails, posts, outlines) to the content library.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Content title" },
        body: { type: "string", description: "The full content" },
        category: {
          type: "string",
          description: "Category: 'email', 'linkedin', 'blog', 'social', 'report', 'other'",
        },
      },
      required: ["title", "body"],
    },
  },
  enrich_lead: {
    name: "enrich_lead",
    description:
      "Enrich a lead with data from Apollo — returns email, phone, title, company info.",
    input_schema: {
      type: "object",
      properties: {
        firstName: { type: "string", description: "First name" },
        lastName: { type: "string", description: "Last name" },
        domain: { type: "string", description: "Company domain (e.g. 'acme.com')" },
        email: { type: "string", description: "Email address (if known)" },
        linkedinUrl: { type: "string", description: "LinkedIn URL (if known)" },
      },
      required: [],
    },
  },
  search_people: {
    name: "search_people",
    description:
      "Search for people/contacts using Apollo. Filter by title, company, industry, location.",
    input_schema: {
      type: "object",
      properties: {
        personTitles: {
          type: "array",
          items: { type: "string" },
          description: "Job titles to search (e.g. ['CTO', 'VP Engineering'])",
        },
        organizationDomains: {
          type: "array",
          items: { type: "string" },
          description: "Company domains to filter by",
        },
        organizationLocations: {
          type: "array",
          items: { type: "string" },
          description: "Locations (e.g. ['San Francisco, CA'])",
        },
        organizationNumEmployeesRanges: {
          type: "array",
          items: { type: "string" },
          description: "Employee ranges (e.g. ['51-200', '201-500'])",
        },
        limit: { type: "number", description: "Max results (default 10)" },
      },
      required: [],
    },
  },
  search_companies: {
    name: "search_companies",
    description:
      "Search for companies using Apollo. Filter by industry, size, location, tech stack.",
    input_schema: {
      type: "object",
      properties: {
        organizationDomains: {
          type: "array",
          items: { type: "string" },
          description: "Specific domains to look up",
        },
        organizationLocations: {
          type: "array",
          items: { type: "string" },
          description: "Locations to filter by",
        },
        organizationNumEmployeesRanges: {
          type: "array",
          items: { type: "string" },
          description: "Employee count ranges",
        },
        organizationIndustryTagIds: {
          type: "array",
          items: { type: "string" },
          description: "Industry tags",
        },
        limit: { type: "number", description: "Max results (default 10)" },
      },
      required: [],
    },
  },
  verify_email: {
    name: "verify_email",
    description: "Verify whether an email address is valid and deliverable using ZeroBounce.",
    input_schema: {
      type: "object",
      properties: {
        email: { type: "string", description: "Email address to verify" },
      },
      required: ["email"],
    },
  },
  send_email: {
    name: "send_email",
    description: "Send an email via Gmail integration (personal 1:1 emails).",
    input_schema: {
      type: "object",
      properties: {
        to: { type: "string", description: "Recipient email address" },
        subject: { type: "string", description: "Email subject line" },
        body: { type: "string", description: "Email body (plain text or HTML)" },
        cc: { type: "string", description: "CC recipients (comma-separated)" },
        bcc: { type: "string", description: "BCC recipients (comma-separated)" },
      },
      required: ["to", "subject", "body"],
    },
  },
  send_brevo_email: {
    name: "send_brevo_email",
    description: "Send an email via Brevo (campaigns, transactional, with attachments). Use for outreach, delivering materials (lead magnets, blueprints as PDF/PNG), or bulk emails.",
    input_schema: {
      type: "object",
      properties: {
        to: { type: "string", description: "Recipient email (or comma-separated for multiple)" },
        subject: { type: "string", description: "Email subject line" },
        html: { type: "string", description: "Email body as HTML" },
        from: { type: "string", description: "Sender email (must be from verified domain). Defaults to noreply@51ultron.com" },
        reply_to: { type: "string", description: "Reply-to address" },
        attachments: {
          type: "array",
          items: {
            type: "object",
            properties: {
              content: { type: "string", description: "Base64-encoded file content" },
              name: { type: "string", description: "Filename" },
            },
          },
          description: "File attachments (base64)",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Tags for tracking",
        },
      },
      required: ["to", "subject", "html"],
    },
  },
  notion_action: {
    name: "notion_action",
    description: "Interact with the user's Notion workspace. Search pages/databases, read content, create/update pages, and query databases.",
    input_schema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["search", "get_page", "get_page_content", "create_page", "update_page", "append_blocks", "query_database", "get_database"],
          description: "The Notion action to perform.",
        },
        page_id: { type: "string", description: "Page or block ID." },
        database_id: { type: "string", description: "Database ID." },
        query: { type: "string", description: "Search query." },
        filter_type: { type: "string", enum: ["page", "database"], description: "Filter search results." },
        parent: { type: "object", description: "Parent for create_page." },
        properties: { type: "object", description: "Page properties." },
        children: { type: "array", description: "Block children." },
        filter: { type: "object", description: "Database query filter." },
        sorts: { type: "array", description: "Database query sorts." },
      },
      required: ["action"],
    },
  },
  create_event: {
    name: "create_event",
    description: "Create a calendar event via Google Calendar integration.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Event title" },
        start: { type: "string", description: "Start time (ISO 8601)" },
        end: { type: "string", description: "End time (ISO 8601)" },
        attendees: {
          type: "array",
          items: { type: "string" },
          description: "Attendee email addresses",
        },
        description: { type: "string", description: "Event description" },
        location: { type: "string", description: "Event location" },
      },
      required: ["title", "start", "end"],
    },
  },
  search_reddit: {
    name: "search_reddit",
    description:
      "Search Reddit for posts matching a query. Great for market research, competitor mentions, community sentiment, and trend analysis. No API key required.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query (e.g. 'best CRM for startups')" },
        subreddit: { type: "string", description: "Limit to a specific subreddit (e.g. 'SaaS', 'startups'). Omit to search all of Reddit." },
        sort: { type: "string", description: "Sort order: 'relevance', 'hot', 'top', 'new', 'comments' (default 'relevance')" },
        time: { type: "string", description: "Time filter: 'hour', 'day', 'week', 'month', 'year', 'all' (default 'month')" },
        limit: { type: "number", description: "Number of results (default 10, max 25)" },
      },
      required: ["query"],
    },
  },
  get_subreddit_posts: {
    name: "get_subreddit_posts",
    description:
      "Get hot/top/new posts from a specific subreddit. Use for monitoring communities relevant to the user's business.",
    input_schema: {
      type: "object",
      properties: {
        subreddit: { type: "string", description: "Subreddit name without 'r/' prefix (e.g. 'SaaS', 'entrepreneur')" },
        sort: { type: "string", description: "Sort: 'hot', 'top', 'new', 'rising' (default 'hot')" },
        time: { type: "string", description: "Time filter for 'top' sort: 'hour', 'day', 'week', 'month', 'year', 'all' (default 'week')" },
        limit: { type: "number", description: "Number of posts (default 10, max 25)" },
      },
      required: ["subreddit"],
    },
  },
  scrape_reddit: {
    name: "scrape_reddit",
    description:
      "One-shot Reddit snapshot: top N posts from a subreddit (optionally filtered by a search query) AND top 3 comments per post, all in one call. Uses Reddit's public .json endpoints — no API key, no OAuth. Prefer this over scrape_url for any reddit.com target. Ideal for market research, competitor mentions, sentiment analysis.",
    input_schema: {
      type: "object",
      properties: {
        subreddit: { type: "string", description: "Subreddit name without 'r/' prefix (e.g. 'SaaS', 'startups')" },
        query: { type: "string", description: "Optional search query scoped to the subreddit. Omit for a pure listing." },
        sort: { type: "string", description: "Sort: 'hot', 'top', 'new', 'rising' (default 'top'). 'rising' is ignored when a query is set." },
        time: { type: "string", description: "Time window: 'day', 'week', 'month', 'year' (default 'week')" },
        limit: { type: "number", description: "Number of posts (default 10, max 25)" },
        comments_per_post: { type: "number", description: "Top comments per post (default 3, max 5, 0 to skip)" },
      },
      required: ["subreddit"],
    },
  },
  render_slides: {
    name: "render_slides",
    description:
      "Render visual slides (deck, carousel, infographic) from text prompts. Generates professional HTML layouts and captures them as high-quality PNG images using a headless browser. Returns base64-encoded images.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Deck/carousel title" },
        style: { type: "string", description: "Visual style (e.g. 'dark theme, modern, orange accent #DA4E24')" },
        format: { type: "string", description: "'deck' (1920x1080), 'carousel' (1080x1080), or 'infographic' (1080x1920)" },
        slides: {
          type: "array",
          items: {
            type: "object",
            properties: {
              slidePrompt: { type: "string", description: "Visual design prompt describing the slide content and layout" },
            },
            required: ["slidePrompt"],
          },
          description: "Array of slide design prompts",
        },
      },
      required: ["title", "slides"],
    },
  },
  delegate_subagents: {
    name: "delegate_subagents",
    description:
      "Hand off a self-contained task to a cheaper subagent to save cost. Subagent has no context outside `task`. Use for bulk drafts (email variants, posts, copy), JSON extraction/reshaping, text transforms, summarizing provided text, template generation. DO NOT use for strategic reasoning or anything needing conversation/skill context. Returns the subagent's raw text output.",
    input_schema: {
      type: "object",
      properties: {
        task: { type: "string", description: "Self-contained task. Include all context the subagent needs." },
        subagent: {
          type: "string",
          enum: ["coder", "fast", "json", "reasoning"],
          description: "coder = code/SQL/templates/structured drafts. fast = short text (cheapest). json = clean JSON extraction. reasoning = harder multi-step logic.",
        },
      },
      required: ["task", "subagent"],
    },
  },
};

// ─── Tool Executors ──────────────────────────────────────────────────────────

const TOOL_EXECUTORS: Record<
  ToolName,
  (input: Record<string, unknown>, ctx: ToolContext) => Promise<string> | string
> = {
  web_search: async (input) => {
    return execWebSearch(
      (input.query as string) || "",
      (input.count as number) || 6
    );
  },

  web_search_multiple: async (input) => {
    const queries = (input.queries as string[]) || [];
    const count = (input.count as number) || 5;
    if (queries.length === 0) return "No queries provided.";
    const results = await Promise.all(
      queries.map(async (q) => {
        const res = await execWebSearch(q, count);
        return `### Search: "${q}"\n${res}`;
      })
    );
    return results.join("\n\n");
  },

  scrape_url: async (input) => {
    return execScrapeUrl((input.url as string) || "");
  },

  search_memory: async (input, ctx) => {
    return internalPost("/api/mc/memory", {
      action: "search",
      query: (input.query as string) || "",
      agent: (input.agent as string) || undefined,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  save_memory: async (input, ctx) => {
    const tags = (input.tags as string[]) || [];
    const layer = (input.layer as string) || "knowledge";
    // Always include the memory layer as a tag for filtering
    if (!tags.includes(layer)) {
      tags.push(layer);
    }
    return internalPost("/api/mc/memory", {
      action: "add",
      agent: (input.agent as string) || "skill",
      text: (input.text as string) || "",
      tags,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  lookup_leads: async (input, ctx) => {
    return internalPost("/api/mc/leads", {
      status: input.status,
      company: input.company,
      minScore: input.minScore,
      limit: input.limit || 20,
      query: input.query,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  save_lead: async (input, ctx) => {
    return internalPost("/api/mc/leads", {
      ...input,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  update_lead: async (input, ctx) => {
    return internalPost("/api/mc/leads/update", {
      ...input,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  get_company_profile: async (_input, ctx) => {
    return internalGet("/api/profile", ctx.workspaceCode);
  },

  get_pipeline_stats: async (input, ctx) => {
    // Derived from lookup_leads aggregation — fetch all leads and compute stats
    const leadsRaw = await internalPost("/api/mc/leads", {
      limit: 200,
      userId: ctx.userId,
      period: input.period || "month",
    }, ctx.workspaceCode);
    try {
      const leads = JSON.parse(leadsRaw);
      if (Array.isArray(leads)) {
        const byStatus: Record<string, number> = {};
        let totalValue = 0;
        for (const lead of leads) {
          const status = lead.status || "unknown";
          byStatus[status] = (byStatus[status] || 0) + 1;
          totalValue += lead.dealValue || 0;
        }
        return JSON.stringify({
          totalLeads: leads.length,
          byStatus,
          totalValue,
          period: input.period || "month",
        });
      }
      return leadsRaw;
    } catch {
      return leadsRaw;
    }
  },

  log_activity: async (input, ctx) => {
    return internalPost("/api/mc/activity", {
      title: (input.title as string) || "",
      description: (input.description as string) || "",
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  calculate: async (input) => {
    return await execCalculate((input.expression as string) || "");
  },

  create_task: async (input, ctx) => {
    return internalPost("/api/mc/task-create", {
      title: (input.title as string) || "",
      description: (input.description as string) || "",
      assignee: input.assignee,
      priority: input.priority || "medium",
      dueDate: input.dueDate,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  update_task: async (input, ctx) => {
    return internalPost("/api/mc/task-update", {
      id: (input.id as string) || "",
      status: input.status,
      title: input.title,
      description: input.description,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  save_content: async (input, ctx) => {
    return internalPost("/api/mc/content-drop", {
      title: (input.title as string) || "",
      body: (input.body as string) || "",
      category: (input.category as string) || "other",
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  enrich_lead: async (input) => {
    return apolloPost("people/match", {
      first_name: input.firstName,
      last_name: input.lastName,
      domain: input.domain,
      email: input.email,
      linkedin_url: input.linkedinUrl,
      reveal_personal_emails: false,
    });
  },

  search_people: async (input) => {
    return apolloPost("mixed_people/search", {
      person_titles: input.personTitles || [],
      q_organization_domains: input.organizationDomains
        ? (input.organizationDomains as string[]).join("\n")
        : undefined,
      person_locations: input.organizationLocations,
      organization_num_employees_ranges: input.organizationNumEmployeesRanges,
      page: 1,
      per_page: (input.limit as number) || 10,
    });
  },

  search_companies: async (input) => {
    return apolloPost("mixed_companies/search", {
      q_organization_domains: input.organizationDomains
        ? (input.organizationDomains as string[]).join("\n")
        : undefined,
      organization_locations: input.organizationLocations,
      organization_num_employees_ranges: input.organizationNumEmployeesRanges,
      organization_industry_tag_ids: input.organizationIndustryTagIds,
      page: 1,
      per_page: (input.limit as number) || 10,
    });
  },

  verify_email: async (input) => {
    const key = process.env.ZEROBOUNCE_API_KEY;
    if (!key) return "Email verification unavailable (ZEROBOUNCE_API_KEY not set).";
    const email = (input.email as string) || "";
    try {
      const res = await fetch(
        `https://api.zerobounce.net/v2/validate?api_key=${key}&email=${encodeURIComponent(email)}`,
        { signal: AbortSignal.timeout(10000) }
      );
      if (!res.ok) return `ZeroBounce API error: HTTP ${res.status}`;
      const data = await res.json();
      return JSON.stringify({
        email,
        status: data.status,
        subStatus: data.sub_status,
        freeEmail: data.free_email,
        didYouMean: data.did_you_mean,
      });
    } catch (err) {
      return `Email verification failed: ${err instanceof Error ? err.message : String(err)}`;
    }
  },

  send_email: async (input, ctx) => {
    return internalPost("/api/mc/gmail", {
      workspace_code: ctx.workspaceCode,
      action: "send",
      params: {
        to: input.to,
        subject: input.subject,
        body: input.body,
        cc: input.cc,
        bcc: input.bcc,
      },
    }, ctx.workspaceCode);
  },

  send_brevo_email: async (input, ctx) => {
    return internalPost("/api/mc/brevo", {
      workspace_code: ctx.workspaceCode,
      action: "send",
      params: {
        to: input.to,
        subject: input.subject,
        html: input.html,
        from: input.from,
        replyTo: input.reply_to,
        attachments: input.attachments,
        tags: input.tags,
      },
    }, ctx.workspaceCode);
  },

  notion_action: async (input, ctx) => {
    return internalPost("/api/integrations/credentials", {
      workspace_code: ctx.workspaceCode,
      provider: "notion",
      action: input.action,
      params: input,
    }, ctx.workspaceCode);
  },

  create_event: async (input, ctx) => {
    return internalPost("/api/mc/calendar", {
      title: input.title,
      start: input.start,
      end: input.end,
      attendees: input.attendees || [],
      description: input.description,
      location: input.location,
      userId: ctx.userId,
    }, ctx.workspaceCode);
  },

  search_reddit: async (input) => {
    const { searchReddit } = await import("@/lib/reddit");
    return searchReddit((input.query as string) || "", {
      subreddit: input.subreddit as string | undefined,
      sort: input.sort as "relevance" | "hot" | "top" | "new" | "comments" | undefined,
      time: input.time as "hour" | "day" | "week" | "month" | "year" | "all" | undefined,
      limit: (input.limit as number) || 10,
    });
  },

  get_subreddit_posts: async (input) => {
    const { getSubredditPosts } = await import("@/lib/reddit");
    return getSubredditPosts((input.subreddit as string) || "", {
      sort: input.sort as "hot" | "top" | "new" | "rising" | undefined,
      time: input.time as "hour" | "day" | "week" | "month" | "year" | "all" | undefined,
      limit: (input.limit as number) || 10,
    });
  },

  scrape_reddit: async (input) => {
    const { scrapeReddit } = await import("@/lib/reddit");
    return scrapeReddit({
      subreddit: (input.subreddit as string) || "",
      query: input.query as string | undefined,
      sort: input.sort as "hot" | "top" | "new" | "rising" | undefined,
      time: input.time as "day" | "week" | "month" | "year" | undefined,
      limit: (input.limit as number) || 10,
      commentsPerPost: typeof input.comments_per_post === "number" ? (input.comments_per_post as number) : 3,
    });
  },

  render_slides: async (input) => {
    const { renderSlides } = await import("@/lib/content-renderer");
    const slides = (input.slides as Array<{ slidePrompt: string }>) || [];
    if (!slides.length) return "No slides provided.";
    const results = await renderSlides({
      title: (input.title as string) || "Untitled",
      style: (input.style as string) || undefined,
      format: (input.format as "deck" | "carousel" | "infographic") || "deck",
      slides,
    });
    return JSON.stringify({
      title: input.title,
      slideCount: results.length,
      slides: results.map(r => ({ index: r.index, label: r.label, hasImage: !!r.image })),
      message: `Rendered ${results.length} slides successfully.`,
    });
  },

  delegate_subagents: async (input) => {
    const { callSubagent } = await import("@/lib/cloudflare-ai");
    const slot = input.subagent as "coder" | "fast" | "json" | "reasoning";
    const task = (input.task as string) || "";
    if (!task) return "delegate_subagents: 'task' is required.";
    if (!["coder", "fast", "json", "reasoning"].includes(slot)) {
      return `delegate_subagents: invalid subagent '${slot}'. Choose coder | fast | json | reasoning.`;
    }
    const result = await callSubagent({ slot, task });
    if (!result.ok) return `Subagent (${slot}) failed: ${result.error || "unknown"}`;
    return result.output || "";
  },
};

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Get Anthropic API tool definitions for the requested tool names.
 */
export function getToolDefinitions(toolNames: ToolName[]): ToolDefinition[] {
  return toolNames
    .filter((name) => TOOL_DEFINITIONS[name])
    .map((name) => TOOL_DEFINITIONS[name]);
}

/**
 * Execute a tool by name with the given input and user context.
 * Returns a string result (always — errors are stringified too).
 */
export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  context: ToolContext
): Promise<string> {
  const executor = TOOL_EXECUTORS[name as ToolName];
  if (!executor) {
    return `Unknown tool: ${name}`;
  }
  try {
    const result = await executor(input, context);
    return result;
  } catch (err) {
    return `Tool '${name}' failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}
