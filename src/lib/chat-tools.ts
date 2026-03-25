/**
 * Tool definitions and executors for the chat LLM.
 *
 * When the model is called with these tools, it can invoke them mid-response
 * to fetch real data instead of hallucinating. The tool-call loop in
 * route.ts handles execution and feeds results back to the model.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { searchMemories } from "@/lib/agentMemory";
import { decrypt } from "@/lib/encryption";
import { listCronJobs, runCronJobs } from "@/lib/openclaw";
// Content rendering uses dynamic import: @/lib/content-renderer

// ─── Context passed to tool executors ────────────────────────────────────────

export interface ToolContext {
  supabase: SupabaseClient;   // service-role client for DB access
  userId: string;
}

// ─── Tool Schemas (OpenAI function-calling format) ───────────────────────────

export const CHAT_TOOLS = [
  // ── Web Search ──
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
  // ── Internal Data ──
  {
    type: "function" as const,
    function: {
      name: "lookup_leads",
      description:
        "Query the user's CRM leads. Use this to find leads by status, company, industry, score, or to get an overview of the pipeline. Returns lead details including name, company, title, score, status, research summary, and outreach history.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["new", "contacted", "qualified", "proposal", "won", "lost", "nurture"],
            description: "Filter by lead status. Omit to get all statuses.",
          },
          company: {
            type: "string",
            description: "Filter by company name (partial match, case-insensitive).",
          },
          industry: {
            type: "string",
            description: "Filter by industry (partial match, case-insensitive).",
          },
          min_score: {
            type: "number",
            description: "Minimum lead score (0-100). Use to find high-quality leads.",
          },
          limit: {
            type: "number",
            description: "Max leads to return (default 20, max 50).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_tasks",
      description:
        "Get the user's tasks from Mission Control. Use this to check what agents are working on, find task statuses, or review the backlog.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["inbox", "in_progress", "review", "done", "blocked"],
            description: "Filter by task status.",
          },
          assignee: {
            type: "string",
            description: "Filter by assigned agent (e.g. 'cortex', 'specter', 'striker').",
          },
          priority: {
            type: "string",
            enum: ["P0", "P1", "P2"],
            description: "Filter by priority level.",
          },
          limit: {
            type: "number",
            description: "Max tasks to return (default 20, max 50).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_company_profile",
      description:
        "Get the user's company profile data — business name, description, ICP, industry, company size, stage, competitors, voice/tone, and platforms. Use this when you need to reference the user's own business details.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_memories",
      description:
        "Search the agent memory system for past insights, research, decisions, or context. Uses semantic (meaning-based) search. Good for finding what agents have learned previously about a topic.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "What to search for — describe the topic, insight, or context you're looking for.",
          },
          agent: {
            type: "string",
            description: "Filter by agent name (e.g. 'cortex', 'specter'). Omit to search all.",
          },
          limit: {
            type: "number",
            description: "Max memories to return (default 5, max 15).",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_pipeline_stats",
      description:
        "Get aggregated pipeline statistics — lead counts by status, average scores, top industries, recent activity. Use this for dashboard-level overviews rather than individual lead details.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "calculate",
      description:
        "Evaluate a mathematical expression. Use this for burn rate calculations, revenue projections, metric computations, etc. Supports basic arithmetic (+, -, *, /), percentages, and common functions.",
      parameters: {
        type: "object",
        properties: {
          expression: {
            type: "string",
            description: "The math expression to evaluate (e.g. '50000 * 12', '(revenue - costs) / months').",
          },
          variables: {
            type: "object",
            description: "Named variables to use in the expression (e.g. { revenue: 150000, costs: 80000, months: 6 }).",
          },
        },
        required: ["expression"],
      },
    },
  },
  // ── External Integration Tools ──
  {
    type: "function" as const,
    function: {
      name: "enrich_lead",
      description:
        "Enrich a lead/contact with real data from Apollo.io. Returns verified email, title, company info, social profiles, and more. Use when you need accurate contact info or want to fill in missing lead details. Requires Apollo integration to be connected.",
      parameters: {
        type: "object",
        properties: {
          email: {
            type: "string",
            description: "The person's email address (best identifier).",
          },
          first_name: {
            type: "string",
            description: "First name of the person.",
          },
          last_name: {
            type: "string",
            description: "Last name of the person.",
          },
          company: {
            type: "string",
            description: "Company/organization name.",
          },
          linkedin_url: {
            type: "string",
            description: "LinkedIn profile URL.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_people",
      description:
        "Search for people/contacts matching criteria using Apollo.io. Find decision-makers at target companies, people with specific titles, or contacts in specific locations. Requires Apollo integration.",
      parameters: {
        type: "object",
        properties: {
          domains: {
            type: "array",
            items: { type: "string" },
            description: "Company domains to search within (e.g. ['hubspot.com', 'salesforce.com']).",
          },
          titles: {
            type: "array",
            items: { type: "string" },
            description: "Job titles to search for (e.g. ['VP Sales', 'Head of Marketing']).",
          },
          keywords: {
            type: "string",
            description: "Keywords to search for in profiles.",
          },
          locations: {
            type: "array",
            items: { type: "string" },
            description: "Locations to filter by (e.g. ['San Francisco', 'New York']).",
          },
          per_page: {
            type: "number",
            description: "Results per page (default 10, max 25).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_companies",
      description:
        "Search for companies/organizations matching criteria using Apollo.io. Find companies by industry keywords, location, or employee count. Requires Apollo integration.",
      parameters: {
        type: "object",
        properties: {
          keywords: {
            type: "array",
            items: { type: "string" },
            description: "Industry/business keywords (e.g. ['SaaS', 'fintech', 'healthcare']).",
          },
          locations: {
            type: "array",
            items: { type: "string" },
            description: "Company locations (e.g. ['United States', 'London']).",
          },
          employee_ranges: {
            type: "array",
            items: { type: "string" },
            description: "Employee count ranges (e.g. ['1,10', '11,50', '51,200', '201,1000']).",
          },
          per_page: {
            type: "number",
            description: "Results per page (default 10, max 25).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "verify_email",
      description:
        "Verify if an email address is valid and deliverable using ZeroBounce. Returns status (valid/invalid/catch-all/unknown), sub-status details, and suggested corrections. Requires ZeroBounce integration.",
      parameters: {
        type: "object",
        properties: {
          email: {
            type: "string",
            description: "The email address to verify.",
          },
        },
        required: ["email"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "scrape_website",
      description:
        "Extract content from a website URL. Gets the page title, text content, meta description, and key information. Use to research a company's website, read pricing pages, or extract specific data. Uses Browserbase for reliable rendering.",
      parameters: {
        type: "object",
        properties: {
          url: {
            type: "string",
            description: "The full URL to scrape (e.g. 'https://example.com/pricing').",
          },
          extract: {
            type: "string",
            description: "What specific information to look for (e.g. 'pricing plans', 'team members', 'product features'). Helps focus the extraction.",
          },
        },
        required: ["url"],
      },
    },
  },
  // ── Mission Orchestration ──
  {
    type: "function" as const,
    function: {
      name: "run_mission",
      description:
        "Launch a deep-research mission on the Hetzner server. Missions use multiple AI agents in parallel — an orchestrator breaks the objective into sub-tasks, specialized skill agents execute each one with web search and analysis tools, then a synthesizer compiles everything into an actionable report. Use this for complex requests that need thorough research: competitive analysis, market sizing, company deep dives, multi-company comparisons, lead qualification batches, content strategy, etc. The mission runs in the background (1-2 minutes) and posts results back to the conversation when done.",
      parameters: {
        type: "object",
        properties: {
          objective: {
            type: "string",
            description: "Clear description of what to research or accomplish. Be specific — include company names, criteria, and desired output format.",
          },
          user_context: {
            type: "string",
            description: "Additional context about the user's business, ICP, or situation to help agents tailor their research. Pull this from get_company_profile if available.",
          },
        },
        required: ["objective"],
      },
    },
  },
  // ── Document Generation ──
  {
    type: "function" as const,
    function: {
      name: "generate_document",
      description:
        "Generate a downloadable document (DOCX, XLSX, or PDF). Use this when the user asks you to create a report, spreadsheet, document, or export data. Returns a download link the user can click.",
      parameters: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: ["docx", "xlsx", "pdf"],
            description: "Document format: docx for Word documents/reports, xlsx for spreadsheets/data tables, pdf for formal documents.",
          },
          title: {
            type: "string",
            description: "Document title (used as filename and header).",
          },
          content: {
            type: "object",
            description: "Document content. For docx/pdf: { sections: [{ heading?: string, body: string }] }. For xlsx: { sheets: [{ name?: string, columns: string[], rows: (string|number|null)[][] }] }.",
          },
        },
        required: ["type", "title", "content"],
      },
    },
  },
  // ── Visual Deck / Carousel / Infographic Generation ──
  {
    type: "function" as const,
    function: {
      name: "generate_deck",
      description:
        "Generate a visual presentation deck, carousel, or infographic. Creates high-fidelity designed slides from text prompts using HTML rendering + browser screenshots. Use this when the user asks for: presentation decks, pitch decks, carousels, slide decks, visual summaries, social media carousels, infographics, or any multi-slide visual content. Each slide is rendered as a polished layout with professional typography. IMPORTANT: Each slide prompt should be a detailed, self-contained visual design brief describing the exact layout, content, colors, and style for that slide.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Deck title (used as filename and project name).",
          },
          style: {
            type: "string",
            description: "Visual style guide applied to all slides. E.g. 'dark theme, modern SaaS, orange accent (#DA4E24), clean typography, minimal' or 'light corporate, blue tones, professional, data-driven'.",
          },
          slides: {
            type: "array",
            description: "Array of slide definitions. Each slide has a detailed design prompt.",
            items: {
              type: "object",
              properties: {
                slidePrompt: {
                  type: "string",
                  description: "Detailed visual design prompt for this slide. Be specific about layout, content, typography, colors, and imagery. Example: 'Title slide with large bold heading \"Q4 Revenue Report\" centered, subtitle \"NXT Enterprises\" below, dark navy background #0a0a1a, accent line in orange #DA4E24'",
                },
              },
              required: ["slidePrompt"],
            },
          },
          format: {
            type: "string",
            enum: ["deck", "carousel", "infographic"],
            description: "Content format: 'deck' (1920x1080 slides), 'carousel' (1080x1080 social media), 'infographic' (1080x1920 tall). Default: deck.",
          },
          output: {
            type: "string",
            enum: ["carousel", "pdf", "both"],
            description: "Output format: 'carousel' shows slides inline in chat, 'pdf' generates a downloadable PDF deck, 'both' does both. Default: both.",
          },
        },
        required: ["title", "slides"],
      },
    },
  },
  // ── Slack Integration ──
  {
    type: "function" as const,
    function: {
      name: "slack_send_message",
      description:
        "Send a message to a Slack channel or user. Requires the user's Slack integration to be connected.",
      parameters: {
        type: "object",
        properties: {
          channel: {
            type: "string",
            description: "Channel name (e.g. '#general', '#sales') or user ID for DM.",
          },
          text: {
            type: "string",
            description: "Message text. Supports Slack markdown formatting.",
          },
        },
        required: ["channel", "text"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "slack_list_channels",
      description:
        "List Slack channels the bot has access to. Use to discover channels before sending messages. Requires Slack integration.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "Max channels to return (default 20, max 100).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "slack_search_messages",
      description:
        "Search Slack message history. Find past conversations, decisions, or mentions. Requires Slack integration.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query (e.g. 'project deadline', 'from:@john budget').",
          },
          count: {
            type: "number",
            description: "Number of results (default 10, max 20).",
          },
        },
        required: ["query"],
      },
    },
  },
  // ── Stripe Integration ──
  {
    type: "function" as const,
    function: {
      name: "stripe_list_customers",
      description:
        "List recent customers from the user's Stripe account. Use to check customer data, recent signups, or find a specific customer. Requires Stripe integration.",
      parameters: {
        type: "object",
        properties: {
          email: {
            type: "string",
            description: "Filter by customer email.",
          },
          limit: {
            type: "number",
            description: "Max results (default 10, max 100).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "stripe_list_payments",
      description:
        "List recent payments/charges from Stripe. Use for revenue checks, payment history, or finding specific transactions. Requires Stripe integration.",
      parameters: {
        type: "object",
        properties: {
          customer: {
            type: "string",
            description: "Filter by Stripe customer ID (cus_xxx).",
          },
          limit: {
            type: "number",
            description: "Max results (default 10, max 100).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "stripe_list_subscriptions",
      description:
        "List active subscriptions from Stripe. Use to check MRR, subscription statuses, or churn data. Requires Stripe integration.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["active", "past_due", "canceled", "trialing", "all"],
            description: "Filter by subscription status (default 'active').",
          },
          limit: {
            type: "number",
            description: "Max results (default 10, max 100).",
          },
        },
        required: [],
      },
    },
  },
  // ── HubSpot Integration ──
  {
    type: "function" as const,
    function: {
      name: "hubspot_search_contacts",
      description:
        "Search contacts in the user's HubSpot CRM. Find contacts by name, email, company. Requires HubSpot integration.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query — name, email, or company name.",
          },
          limit: {
            type: "number",
            description: "Max results (default 10, max 50).",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "hubspot_list_deals",
      description:
        "List deals from HubSpot CRM pipeline. See deal stages, amounts, and close dates. Requires HubSpot integration.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "Max results (default 10, max 50).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "hubspot_create_contact",
      description:
        "Create a new contact in HubSpot CRM. Requires HubSpot integration.",
      parameters: {
        type: "object",
        properties: {
          email: { type: "string", description: "Contact email (required)." },
          firstname: { type: "string", description: "First name." },
          lastname: { type: "string", description: "Last name." },
          company: { type: "string", description: "Company name." },
          phone: { type: "string", description: "Phone number." },
          jobtitle: { type: "string", description: "Job title." },
        },
        required: ["email"],
      },
    },
  },
  // ── Reddit Research ──
  {
    type: "function" as const,
    function: {
      name: "search_reddit",
      description:
        "Search Reddit for posts, discussions, and community insights. Use for market research, competitor analysis, product sentiment, industry trends, and finding what real users say about topics. No API key needed.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query (e.g. 'best CRM for startups', 'HubSpot vs Salesforce').",
          },
          subreddit: {
            type: "string",
            description: "Limit to a specific subreddit (e.g. 'SaaS', 'startups', 'smallbusiness'). Omit to search all of Reddit.",
          },
          sort: {
            type: "string",
            enum: ["relevance", "hot", "top", "new", "comments"],
            description: "Sort order (default 'relevance').",
          },
          time: {
            type: "string",
            enum: ["hour", "day", "week", "month", "year", "all"],
            description: "Time filter (default 'month').",
          },
          limit: {
            type: "number",
            description: "Number of results (default 10, max 25).",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_subreddit_posts",
      description:
        "Get hot/top/new posts from a specific subreddit. Use for monitoring communities, finding trending discussions, or researching niche topics.",
      parameters: {
        type: "object",
        properties: {
          subreddit: {
            type: "string",
            description: "Subreddit name without 'r/' prefix (e.g. 'SaaS', 'entrepreneur', 'webdev').",
          },
          sort: {
            type: "string",
            enum: ["hot", "top", "new", "rising"],
            description: "Sort order (default 'hot').",
          },
          time: {
            type: "string",
            enum: ["hour", "day", "week", "month", "year", "all"],
            description: "Time filter for 'top' sort (default 'week').",
          },
          limit: {
            type: "number",
            description: "Number of posts (default 10, max 25).",
          },
        },
        required: ["subreddit"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_reddit_comments",
      description:
        "Get top comments from a specific Reddit post. Use to dive deeper into discussions and understand community opinions.",
      parameters: {
        type: "object",
        properties: {
          permalink: {
            type: "string",
            description: "Reddit post permalink (e.g. '/r/SaaS/comments/abc123/title/' or full URL).",
          },
          limit: {
            type: "number",
            description: "Number of top comments (default 15, max 25).",
          },
        },
        required: ["permalink"],
      },
    },
  },
];

// Friendly labels shown to the user while tools execute — includes dynamic variants
export function getToolStatusLabel(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case "web_search":
      return `Searching: "${(args.query as string || "").slice(0, 60)}"`;
    case "web_search_multiple": {
      const queries = (args.queries as string[]) || [];
      return `Searching ${queries.length} queries...`;
    }
    case "lookup_leads": {
      const parts: string[] = [];
      if (args.status) parts.push(`status=${args.status}`);
      if (args.company) parts.push(`company="${args.company}"`);
      if (args.min_score) parts.push(`score>=${args.min_score}`);
      return parts.length > 0
        ? `Looking up leads (${parts.join(", ")})`
        : "Fetching leads from CRM";
    }
    case "get_tasks": {
      const parts: string[] = [];
      if (args.assignee) parts.push(args.assignee as string);
      if (args.status) parts.push(args.status as string);
      return parts.length > 0
        ? `Checking tasks (${parts.join(", ")})`
        : "Checking Mission Control tasks";
    }
    case "get_company_profile":
      return "Loading your company profile";
    case "search_memories":
      return `Searching memories: "${(args.query as string || "").slice(0, 50)}"`;
    case "get_pipeline_stats":
      return "Calculating pipeline statistics";
    case "calculate":
      return `Calculating: ${(args.expression as string || "").slice(0, 50)}`;
    case "enrich_lead": {
      const id = (args.email as string) || (args.company as string) || (args.linkedin_url as string) || "contact";
      return `Enriching lead: ${id.slice(0, 40)}`;
    }
    case "search_people": {
      const domains = (args.domains as string[]) || [];
      const titles = (args.titles as string[]) || [];
      const parts: string[] = [];
      if (domains.length) parts.push(domains.slice(0, 2).join(", "));
      if (titles.length) parts.push(titles.slice(0, 2).join(", "));
      return parts.length > 0
        ? `Finding contacts: ${parts.join(" — ")}`
        : "Searching for people";
    }
    case "search_companies": {
      const kw = (args.keywords as string[]) || [];
      return kw.length > 0
        ? `Finding companies: ${kw.slice(0, 3).join(", ")}`
        : "Searching companies";
    }
    case "verify_email":
      return `Verifying email: ${(args.email as string || "").slice(0, 40)}`;
    case "scrape_website":
      return `Reading: ${(args.url as string || "").slice(0, 50)}`;
    case "run_mission":
      return `Launching mission: "${(args.objective as string || "").slice(0, 50)}"`;
    case "generate_document": {
      const docType = (args.type as string || "document").toUpperCase();
      return `Generating ${docType}: "${(args.title as string || "").slice(0, 40)}"`;
    }
    case "generate_deck": {
      const slideCount = (args.slides as unknown[])?.length || 0;
      const fmt = (args.format as string) || "deck";
      return `Rendering ${slideCount} ${fmt} slides: "${(args.title as string || "").slice(0, 35)}"`;
    }
    case "slack_send_message":
      return `Sending Slack message to ${(args.channel as string || "channel").slice(0, 30)}`;
    case "slack_list_channels":
      return "Listing Slack channels";
    case "slack_search_messages":
      return `Searching Slack: "${(args.query as string || "").slice(0, 40)}"`;
    case "stripe_list_customers":
      return args.email ? `Finding Stripe customer: ${args.email}` : "Listing Stripe customers";
    case "stripe_list_payments":
      return "Fetching Stripe payments";
    case "stripe_list_subscriptions":
      return "Fetching Stripe subscriptions";
    case "hubspot_search_contacts":
      return `Searching HubSpot: "${(args.query as string || "").slice(0, 40)}"`;
    case "hubspot_list_deals":
      return "Fetching HubSpot deals";
    case "hubspot_create_contact":
      return `Creating HubSpot contact: ${(args.email as string || "").slice(0, 40)}`;
    case "search_reddit":
      return `Searching Reddit: "${(args.query as string || "").slice(0, 50)}"`;
    case "get_subreddit_posts":
      return `Browsing r/${(args.subreddit as string || "").slice(0, 30)}`;
    case "get_reddit_comments":
      return "Reading Reddit comments";
    default:
      return name;
  }
}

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

function formatSearchResults(results: SearchResult[]): string {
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

// ── Lead lookup ──

async function lookupLeads(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const limit = Math.min((args.limit as number) || 20, 50);

  let query = ctx.supabase
    .from("leads")
    .select("name, email, title, company, company_domain, industry, company_size, location, score, status, research_summary, notes, source, created_at, updated_at")
    .eq("user_id", ctx.userId)
    .order("score", { ascending: false })
    .limit(limit);

  if (args.status) query = query.eq("status", args.status as string);
  if (args.company) query = query.ilike("company", `%${args.company}%`);
  if (args.industry) query = query.ilike("industry", `%${args.industry}%`);
  if (args.min_score) query = query.gte("score", args.min_score as number);

  const { data, error } = await query;
  if (error) {
    console.error("[lookupLeads]", error.message);
    return `Error querying leads: ${error.message}`;
  }
  if (!data || data.length === 0) {
    return "No leads found matching the criteria.";
  }

  return `Found ${data.length} leads:\n` + data.map((l, i) => {
    const parts = [
      `${i + 1}. ${l.name || "Unknown"}`,
      l.title ? `Title: ${l.title}` : null,
      l.company ? `Company: ${l.company}` : null,
      l.industry ? `Industry: ${l.industry}` : null,
      `Score: ${l.score}/100 | Status: ${l.status}`,
      l.email ? `Email: ${l.email}` : null,
      l.research_summary ? `Research: ${l.research_summary.slice(0, 200)}` : null,
    ].filter(Boolean);
    return parts.join("\n   ");
  }).join("\n\n");
}

// ── Task lookup ──

async function getTasks(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const limit = Math.min((args.limit as number) || 20, 50);

  let query = ctx.supabase
    .from("mc_tasks")
    .select("id, title, description, status, assignee, priority, created_at, updated_at")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (args.status) query = query.eq("status", args.status as string);
  if (args.assignee) query = query.ilike("assignee", `%${args.assignee}%`);
  if (args.priority) query = query.eq("priority", args.priority as string);

  const { data, error } = await query;
  if (error) {
    console.error("[getTasks]", error.message);
    return `Error querying tasks: ${error.message}`;
  }
  if (!data || data.length === 0) {
    return "No tasks found matching the criteria.";
  }

  return `Found ${data.length} tasks:\n` + data.map((t, i) => {
    const parts = [
      `${i + 1}. [${t.priority || "P2"}] ${t.title} (${t.status})`,
      t.assignee ? `Assigned to: ${t.assignee}` : "Unassigned",
      t.description ? `Description: ${t.description.slice(0, 150)}` : null,
      `Updated: ${t.updated_at?.slice(0, 10) || t.created_at?.slice(0, 10)}`,
    ].filter(Boolean);
    return parts.join("\n   ");
  }).join("\n\n");
}

// ── Company profile ──

async function getCompanyProfile(ctx: ToolContext): Promise<string> {
  const { data, error } = await ctx.supabase
    .from("profiles")
    .select("full_name, business_name, business_description, website_url, icp_description, icp_template, platforms, voice_tone, voice_samples, company_size, company_stage, industry, strategy, competitors, business_profile")
    .eq("id", ctx.userId)
    .single();

  if (error || !data) {
    return "Could not load company profile.";
  }

  const sections = [
    data.business_name ? `Business: ${data.business_name}` : null,
    data.full_name ? `Founder/Owner: ${data.full_name}` : null,
    data.business_description ? `Description: ${data.business_description}` : null,
    data.website_url ? `Website: ${data.website_url}` : null,
    data.industry ? `Industry: ${data.industry}` : null,
    data.company_size ? `Company Size: ${data.company_size}` : null,
    data.company_stage ? `Stage: ${data.company_stage}` : null,
    data.icp_description ? `ICP: ${data.icp_description}` : null,
    data.competitors?.length ? `Competitors: ${data.competitors.join(", ")}` : null,
    data.platforms?.length ? `Platforms: ${data.platforms.join(", ")}` : null,
    data.voice_tone ? `Voice/Tone: ${data.voice_tone}` : null,
    data.strategy ? `Strategy: ${data.strategy}` : null,
    data.business_profile ? `Profile Data: ${JSON.stringify(data.business_profile)}` : null,
  ].filter(Boolean);

  return sections.join("\n");
}

// ── Memory search ──

async function searchMemoriesTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const query = (args.query as string) || "";
  const limit = Math.min((args.limit as number) || 5, 15);
  const agent = (args.agent as string) || undefined;

  try {
    const memories = await searchMemories(query, {
      limit,
      agent,
      userId: ctx.userId,
      threshold: 0.4,
    });

    if (memories.length === 0) {
      return "No relevant memories found.";
    }

    return `Found ${memories.length} relevant memories:\n` + memories.map((m, i) => {
      const sim = m.similarity ? ` (relevance: ${(m.similarity * 100).toFixed(0)}%)` : "";
      return `${i + 1}. [${m.agent}]${sim} ${m.text.slice(0, 300)}${m.tags?.length ? `\n   Tags: ${m.tags.join(", ")}` : ""}`;
    }).join("\n\n");
  } catch (err) {
    console.error("[searchMemoriesTool]", err);
    return "Memory search unavailable.";
  }
}

// ── Pipeline stats ──

async function getPipelineStats(ctx: ToolContext): Promise<string> {
  const { data: leads, error } = await ctx.supabase
    .from("leads")
    .select("status, score, industry, company, created_at")
    .eq("user_id", ctx.userId);

  if (error || !leads) {
    return "Could not load pipeline stats.";
  }

  if (leads.length === 0) {
    return "No leads in the pipeline yet.";
  }

  // Count by status
  const byStatus: Record<string, number> = {};
  let totalScore = 0;
  const industries: Record<string, number> = {};
  const recentCount = { week: 0, month: 0 };
  const now = Date.now();

  for (const l of leads) {
    byStatus[l.status] = (byStatus[l.status] || 0) + 1;
    totalScore += l.score || 0;
    if (l.industry) industries[l.industry] = (industries[l.industry] || 0) + 1;
    const age = now - new Date(l.created_at).getTime();
    if (age < 7 * 86400000) recentCount.week++;
    if (age < 30 * 86400000) recentCount.month++;
  }

  const avgScore = (totalScore / leads.length).toFixed(1);
  const topIndustries = Object.entries(industries)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([ind, count]) => `${ind}: ${count}`)
    .join(", ");

  const statusLines = Object.entries(byStatus)
    .map(([s, c]) => `  ${s}: ${c}`)
    .join("\n");

  return [
    `Pipeline: ${leads.length} total leads`,
    `Average Score: ${avgScore}/100`,
    `By Status:\n${statusLines}`,
    topIndustries ? `Top Industries: ${topIndustries}` : null,
    `New This Week: ${recentCount.week} | This Month: ${recentCount.month}`,
  ].filter(Boolean).join("\n");
}

// ── Calculator ──

async function calculateExpression(
  expression: string,
  variables?: Record<string, unknown>
): Promise<string> {
  try {
    // Replace variable names with values
    let expr = expression;
    if (variables) {
      for (const [key, val] of Object.entries(variables)) {
        if (typeof val === "number") {
          expr = expr.replace(new RegExp(`\\b${key}\\b`, "g"), String(val));
        }
      }
    }

    // Sanitize: only allow numbers, operators, parentheses, spaces, decimal points
    const sanitized = expr.replace(/[^0-9+\-*/().%\s]/g, "");
    if (sanitized !== expr.replace(/\s+/g, " ").trim().replace(/[^0-9+\-*/().%\s]/g, "")) {
      return `Invalid expression. Only numbers and basic operators (+, -, *, /, %, parentheses) are allowed.`;
    }

    // Handle percentage: convert "X%" to "(X/100)"
    const withPercent = sanitized.replace(/(\d+(?:\.\d+)?)%/g, "($1/100)");

    // Safe recursive descent parser (no eval/Function)
    const { safeCalculate } = await import("@/lib/security");
    return safeCalculate(expression);
  } catch (err) {
    return `Calculation error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ─── Main executor ───────────────────────────────────────────────────────────

/**
 * Execute a tool call and return the result string.
 * Tools that need DB access use the ToolContext.
 */
/** Side-channel data returned alongside tool results */
export interface ToolSideChannel {
  builderContent?: { title: string; code: string };
}

/** Stores side-channel data from the most recent tool execution */
let _lastSideChannel: ToolSideChannel = {};

/** Get and clear the side-channel data from the last executeTool call */
export function consumeToolSideChannel(): ToolSideChannel {
  const data = _lastSideChannel;
  _lastSideChannel = {};
  return data;
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx?: ToolContext
): Promise<string> {
  _lastSideChannel = {};
  switch (name) {
    case "web_search": {
      const query = (args.query as string) || "";
      const results = await braveSearchTool(query);
      return formatSearchResults(results);
    }
    case "web_search_multiple": {
      const queries = ((args.queries as string[]) || []).slice(0, 5);
      const allResults = await Promise.all(
        queries.map(async (q) => {
          const results = await braveSearchTool(q);
          return `### ${q}\n${formatSearchResults(results)}`;
        })
      );
      return allResults.join("\n\n");
    }
    case "lookup_leads": {
      if (!ctx) return "Internal error: no database context for lead lookup.";
      return lookupLeads(ctx, args);
    }
    case "get_tasks": {
      if (!ctx) return "Internal error: no database context for task lookup.";
      return getTasks(ctx, args);
    }
    case "get_company_profile": {
      if (!ctx) return "Internal error: no database context for profile lookup.";
      return getCompanyProfile(ctx);
    }
    case "search_memories": {
      if (!ctx) return "Internal error: no database context for memory search.";
      return searchMemoriesTool(ctx, args);
    }
    case "get_pipeline_stats": {
      if (!ctx) return "Internal error: no database context for pipeline stats.";
      return getPipelineStats(ctx);
    }
    case "calculate": {
      return calculateExpression(
        (args.expression as string) || "",
        args.variables as Record<string, unknown> | undefined
      );
    }
    // ── External integration tools ──
    case "enrich_lead": {
      if (!ctx) return "Internal error: no database context.";
      return enrichLeadTool(ctx, args);
    }
    case "search_people": {
      if (!ctx) return "Internal error: no database context.";
      return searchPeopleTool(ctx, args);
    }
    case "search_companies": {
      if (!ctx) return "Internal error: no database context.";
      return searchCompaniesTool(ctx, args);
    }
    case "verify_email": {
      if (!ctx) return "Internal error: no database context.";
      return verifyEmailTool(ctx, args);
    }
    case "scrape_website": {
      return scrapeWebsiteTool(args);
    }
    // ── Mission orchestration ──
    case "run_mission": {
      return runMissionTool(args);
    }
    // ── Visual deck/carousel/infographic generation ──
    case "generate_deck": {
      return generateDeckTool(args);
    }
    // ── Reddit research ──
    case "search_reddit": {
      const { searchReddit } = await import("@/lib/reddit");
      return searchReddit((args.query as string) || "", {
        subreddit: args.subreddit as string | undefined,
        sort: args.sort as "relevance" | "hot" | "top" | "new" | "comments" | undefined,
        time: args.time as "hour" | "day" | "week" | "month" | "year" | "all" | undefined,
        limit: (args.limit as number) || 10,
      });
    }
    case "get_subreddit_posts": {
      const { getSubredditPosts } = await import("@/lib/reddit");
      return getSubredditPosts((args.subreddit as string) || "", {
        sort: args.sort as "hot" | "top" | "new" | "rising" | undefined,
        time: args.time as "hour" | "day" | "week" | "month" | "year" | "all" | undefined,
        limit: (args.limit as number) || 10,
      });
    }
    case "get_reddit_comments": {
      const { getPostComments } = await import("@/lib/reddit");
      return getPostComments(
        (args.permalink as string) || "",
        (args.limit as number) || 15
      );
    }
    // ── Document generation ──
    case "generate_document": {
      const docType = args.type as string;
      const title = args.title as string;
      const content = args.content as Record<string, unknown>;
      if (!docType || !title || !content) {
        return "Error: generate_document requires type, title, and content.";
      }
      // Encode payload for the frontend download button
      const payload = JSON.stringify({ type: docType, title, content });
      const encodedPayload = Buffer.from(payload).toString("base64");
      // Tool result tells the model the document was generated successfully.
      // The __DOC_DOWNLOAD__ marker is parsed by the frontend to render a download button.
      return `Document generated successfully. The user can see a download button for "${title}" (${docType.toUpperCase()}) in the chat. Do NOT provide a link or say you cannot generate files — the download button is already visible to the user.\n__DOC_DOWNLOAD__${encodedPayload}`;
    }
    // ── Slack ──
    case "slack_send_message": {
      if (!ctx) return "Internal error: no database context.";
      return slackSendMessage(ctx, args);
    }
    case "slack_list_channels": {
      if (!ctx) return "Internal error: no database context.";
      return slackListChannels(ctx, args);
    }
    case "slack_search_messages": {
      if (!ctx) return "Internal error: no database context.";
      return slackSearchMessages(ctx, args);
    }
    // ── Stripe ──
    case "stripe_list_customers": {
      if (!ctx) return "Internal error: no database context.";
      return stripeListCustomers(ctx, args);
    }
    case "stripe_list_payments": {
      if (!ctx) return "Internal error: no database context.";
      return stripeListPayments(ctx, args);
    }
    case "stripe_list_subscriptions": {
      if (!ctx) return "Internal error: no database context.";
      return stripeListSubscriptions(ctx, args);
    }
    // ── HubSpot ──
    case "hubspot_search_contacts": {
      if (!ctx) return "Internal error: no database context.";
      return hubspotSearchContacts(ctx, args);
    }
    case "hubspot_list_deals": {
      if (!ctx) return "Internal error: no database context.";
      return hubspotListDeals(ctx, args);
    }
    case "hubspot_create_contact": {
      if (!ctx) return "Internal error: no database context.";
      return hubspotCreateContact(ctx, args);
    }
    default:
      return `Unknown tool: ${name}`;
  }
}

// ─── Integration API Helper ─────────────────────────────────────────────────

/**
 * Decrypt a stored integration key and return it.
 * Returns null if the integration isn't connected.
 */
async function getIntegrationKey(
  ctx: ToolContext,
  provider: string
): Promise<string | null> {
  const { data } = await ctx.supabase
    .from("integrations")
    .select("api_key_encrypted")
    .eq("user_id", ctx.userId)
    .eq("provider", provider)
    .eq("status", "active")
    .single();

  if (!data?.api_key_encrypted) return null;

  try {
    return decrypt(data.api_key_encrypted);
  } catch (err) {
    console.error(`[chat-tools] Failed to decrypt ${provider} key:`, err);
    return null;
  }
}

// ─── External Tool Executors ─────────────────────────────────────────────────

// ── Apollo: Enrich Lead ──

async function enrichLeadTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const apiKey = await getIntegrationKey(ctx, "apollo");
  if (!apiKey) {
    return "Apollo integration is not connected. The user needs to connect it in Settings → Integrations to use lead enrichment. For now, try web_search to find this person's info.";
  }

  try {
    const res = await fetch("https://api.apollo.io/v1/people/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        email: args.email || undefined,
        first_name: args.first_name || undefined,
        last_name: args.last_name || undefined,
        organization_name: args.company || undefined,
        linkedin_url: args.linkedin_url || undefined,
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = await res.json();
    if (!res.ok) return `Apollo error: ${data.error || res.status}`;

    const p = data.person;
    if (!p) return "No matching person found in Apollo.";

    const parts = [
      `${p.first_name || ""} ${p.last_name || ""}`,
      p.title ? `Title: ${p.title}` : null,
      p.organization?.name ? `Company: ${p.organization.name}` : null,
      p.email ? `Email: ${p.email} (${p.email_status || "unknown"})` : null,
      p.phone_numbers?.length ? `Phone: ${p.phone_numbers[0].sanitized_number}` : null,
      p.linkedin_url ? `LinkedIn: ${p.linkedin_url}` : null,
      p.city || p.state || p.country
        ? `Location: ${[p.city, p.state, p.country].filter(Boolean).join(", ")}`
        : null,
      p.organization?.estimated_num_employees
        ? `Company Size: ~${p.organization.estimated_num_employees} employees`
        : null,
      p.organization?.industry ? `Industry: ${p.organization.industry}` : null,
      p.organization?.annual_revenue_printed
        ? `Revenue: ${p.organization.annual_revenue_printed}`
        : null,
    ].filter(Boolean);

    return parts.join("\n");
  } catch (err) {
    console.error("[enrichLeadTool]", err);
    return "Apollo enrichment failed. Try web_search as a fallback.";
  }
}

// ── Apollo: Search People ──

async function searchPeopleTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const apiKey = await getIntegrationKey(ctx, "apollo");
  if (!apiKey) {
    return "Apollo integration is not connected. The user needs to connect it in Settings → Integrations. Try web_search as a fallback.";
  }

  try {
    const res = await fetch("https://api.apollo.io/v1/mixed_people/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        q_organization_domains: args.domains || [],
        q_keywords: args.keywords || undefined,
        person_titles: args.titles || [],
        person_locations: args.locations || [],
        page: 1,
        per_page: Math.min(Number(args.per_page) || 10, 25),
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = await res.json();
    if (!res.ok) return `Apollo error: ${data.error || res.status}`;

    const people = data.people || [];
    if (people.length === 0) return "No people found matching the criteria.";

    const total = data.pagination?.total_entries || people.length;
    return `Found ${total} people (showing ${people.length}):\n\n` + people.map((p: Record<string, unknown>, i: number) => {
      const org = p.organization as Record<string, unknown> | undefined;
      const parts = [
        `${i + 1}. ${p.first_name || ""} ${p.last_name || ""}`,
        p.title ? `   Title: ${p.title}` : null,
        org?.name ? `   Company: ${org.name}` : null,
        p.email ? `   Email: ${p.email}` : null,
        p.linkedin_url ? `   LinkedIn: ${p.linkedin_url}` : null,
        p.city ? `   Location: ${[p.city, p.state, p.country].filter(Boolean).join(", ")}` : null,
      ].filter(Boolean);
      return parts.join("\n");
    }).join("\n\n");
  } catch (err) {
    console.error("[searchPeopleTool]", err);
    return "Apollo people search failed.";
  }
}

// ── Apollo: Search Companies ──

async function searchCompaniesTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const apiKey = await getIntegrationKey(ctx, "apollo");
  if (!apiKey) {
    return "Apollo integration is not connected. The user needs to connect it in Settings → Integrations. Try web_search as a fallback.";
  }

  try {
    const res = await fetch("https://api.apollo.io/v1/mixed_companies/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        q_organization_keyword_tags: args.keywords || [],
        organization_locations: args.locations || [],
        organization_num_employees_ranges: args.employee_ranges || [],
        page: 1,
        per_page: Math.min(Number(args.per_page) || 10, 25),
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = await res.json();
    if (!res.ok) return `Apollo error: ${data.error || res.status}`;

    const orgs = data.organizations || [];
    if (orgs.length === 0) return "No companies found matching the criteria.";

    const total = data.pagination?.total_entries || orgs.length;
    return `Found ${total} companies (showing ${orgs.length}):\n\n` + orgs.map((o: Record<string, unknown>, i: number) => {
      const parts = [
        `${i + 1}. ${o.name || "Unknown"}`,
        o.website_url ? `   Website: ${o.website_url}` : null,
        o.industry ? `   Industry: ${o.industry}` : null,
        o.estimated_num_employees ? `   Employees: ~${o.estimated_num_employees}` : null,
        o.annual_revenue_printed ? `   Revenue: ${o.annual_revenue_printed}` : null,
        o.city ? `   Location: ${[o.city, o.state, o.country].filter(Boolean).join(", ")}` : null,
        o.short_description ? `   ${(o.short_description as string).slice(0, 150)}` : null,
      ].filter(Boolean);
      return parts.join("\n");
    }).join("\n\n");
  } catch (err) {
    console.error("[searchCompaniesTool]", err);
    return "Apollo company search failed.";
  }
}

// ── ZeroBounce: Verify Email ──

async function verifyEmailTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const apiKey = await getIntegrationKey(ctx, "zerobounce");
  if (!apiKey) {
    return "ZeroBounce integration is not connected. The user needs to connect it in Settings → Integrations to verify emails.";
  }

  const email = args.email as string;
  if (!email) return "No email address provided.";

  try {
    const res = await fetch(
      `https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(apiKey)}&email=${encodeURIComponent(email)}`,
      { signal: AbortSignal.timeout(10000) }
    );

    const data = await res.json();
    if (!res.ok) return `ZeroBounce error: ${res.status}`;

    const parts = [
      `Email: ${data.address || email}`,
      `Status: ${data.status}${data.sub_status ? ` (${data.sub_status})` : ""}`,
      data.free_email !== undefined ? `Free email: ${data.free_email ? "Yes" : "No"}` : null,
      data.did_you_mean ? `Did you mean: ${data.did_you_mean}` : null,
      data.firstname ? `Name: ${data.firstname} ${data.lastname || ""}` : null,
      data.domain_age_days ? `Domain age: ${data.domain_age_days} days` : null,
    ].filter(Boolean);

    return parts.join("\n");
  } catch (err) {
    console.error("[verifyEmailTool]", err);
    return "Email verification failed.";
  }
}

// ── Browserbase: Scrape Website ──

async function scrapeWebsiteTool(
  args: Record<string, unknown>
): Promise<string> {
  const url = args.url as string;
  if (!url) return "No URL provided.";

  // Try simple fetch first (faster, works for most pages)
  try {
    console.log(`[scrapeWebsiteTool] fetching: ${url}`);
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; UltronBot/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
    });

    if (!res.ok) {
      return `Failed to fetch ${url}: HTTP ${res.status}`;
    }

    const html = await res.text();

    // Extract useful content from HTML
    const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || "";
    const metaDesc = html.match(/<meta[^>]*name="description"[^>]*content="([^"]+)"/i)?.[1]?.trim() || "";

    // Strip HTML tags, scripts, styles to get text
    let text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, "")
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, "")
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, " ")
      .trim();

    // Truncate to reasonable length
    if (text.length > 4000) {
      text = text.slice(0, 4000) + "... [truncated]";
    }

    const parts = [
      title ? `Title: ${title}` : null,
      metaDesc ? `Description: ${metaDesc}` : null,
      `URL: ${url}`,
      `\nContent:\n${text}`,
    ].filter(Boolean);

    return parts.join("\n");
  } catch (err) {
    console.error("[scrapeWebsiteTool]", err);
    return `Failed to scrape ${url}: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ─── Mission Tool Executor ────────────────────────────────────────────────────

async function runMissionTool(
  args: Record<string, unknown>
): Promise<string> {
  const bridgeUrl = process.env.CRON_BRIDGE_URL;
  if (!bridgeUrl) {
    return "Mission system unavailable (CRON_BRIDGE_URL not set). Try using web_search for quick research instead.";
  }

  const objective = (args.objective as string) || "";
  if (!objective) return "No objective provided for the mission.";

  // Get conversation_id and workspace_code from context if available
  // These are injected by the route handler via the tool context
  const conversationId = (args._conversation_id as string) || "";
  const workspaceCode = (args._workspace_code as string) || "";

  const missionId = `mission-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    const baseUrl = bridgeUrl.replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/mission/run`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": process.env.WEBHOOK_SECRET || "",
      },
      body: JSON.stringify({
        mission_id: missionId,
        conversation_id: conversationId,
        workspace_code: workspaceCode,
        objective,
        user_context: (args.user_context as string) || "",
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return `Mission dispatch failed (HTTP ${res.status}): ${errText.slice(0, 200)}`;
    }

    const data = await res.json();
    return `Mission dispatched successfully!\n\nMission ID: ${data.mission_id || missionId}\nObjective: ${objective}\n\nThe mission is running in the background with multiple AI agents working in parallel. Results will be posted to this conversation in 1-2 minutes. You can continue chatting while it runs.`;
  } catch (err) {
    console.error("[runMissionTool]", err);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("timeout") || msg.includes("AbortError")) {
      return "Cannot reach the Hetzner mission server (timeout). The server may be down.";
    }
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return "Cannot connect to the Hetzner mission server. It appears to be offline.";
    }
    return `Mission dispatch failed: ${msg}`;
  }
}

// ─── Visual Content Generation (HTML → Playwright Screenshots) ──────────────

async function generateDeckTool(
  args: Record<string, unknown>
): Promise<string> {
  const title = args.title as string;
  const style = (args.style as string) || "dark theme, modern, clean, professional";
  const slides = args.slides as Array<{ slidePrompt: string }>;
  const format = (args.format as "deck" | "carousel" | "infographic") || "deck";
  const output = (args.output as string) || "both";

  if (!title || !slides?.length) {
    return "Error: generate_deck requires title and at least one slide.";
  }

  try {
    const { renderSlides } = await import("@/lib/content-renderer");
    const rendered = await renderSlides({
      title,
      style,
      format,
      slides,
    });

    if (rendered.length === 0) {
      return "Failed to generate any slides.";
    }

    // Build carousel data for the frontend
    const carouselSlides = rendered.map((r) => ({
      index: r.index,
      image: r.image,
      label: r.label,
    }));

    const carouselPayload = JSON.stringify({
      title,
      slides: carouselSlides,
      output,
      format,
    });
    const encoded = Buffer.from(carouselPayload).toString("base64");

    // Generate React component code for the Builder canvas (via side-channel)
    const builderCode = generateBuilderReactCode(title, style, slides, format);
    _lastSideChannel = { builderContent: { title, code: builderCode } };

    return `Deck "${title}" generated successfully with ${rendered.length} ${format} slides. The user can see the slides in the chat and edit them in the Builder panel. Do NOT describe the slides in detail — they are already visible.\n__DECK_CAROUSEL__${encoded}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[generateDeckTool]", err);
    return `Content generation error: ${msg}`;
  }
}

// ─── Builder React Code Generator ────────────────────────────────────────────

function generateBuilderReactCode(
  title: string,
  style: string,
  slides: Array<{ slidePrompt: string }>,
  format: "deck" | "carousel" | "infographic"
): string {
  const isLight = style.includes("light");
  const bg = isLight ? "#ffffff" : "#0a0a0a";
  const cardBg = isLight ? "#f5f5f5" : "#151515";
  const text = isLight ? "#1a1a1a" : "#ffffff";
  const muted = isLight ? "rgba(0,0,0,0.4)" : "rgba(255,255,255,0.4)";
  const border = isLight ? "rgba(0,0,0,0.1)" : "rgba(255,255,255,0.08)";
  const accentMatch = style.match(/#[0-9a-fA-F]{6}/);
  const accent = accentMatch ? accentMatch[0] : "#DA4E24";
  const maxW = format === "carousel" ? 540 : format === "infographic" ? 480 : 960;
  const ar = format === "carousel" ? "1 / 1" : format === "infographic" ? "9 / 16" : "16 / 9";

  // Parse slide prompts into structured content — no manual escaping, JSON.stringify handles it
  const slideData = slides.map((s, i) => {
    const lines = s.slidePrompt.split(/[.\n]+/).map(l => l.trim()).filter(Boolean);
    const heading = lines[0] || ("Slide " + (i + 1));
    const bullets = lines.slice(1).filter(l => l.length > 5);
    return { id: i, heading, bullets };
  });

  // Embed as JSON — valid JS literal since JSON is a subset of JS
  const dataLiteral = JSON.stringify(slideData);
  const safeTitle = JSON.stringify(title); // produces "quoted string"

  return `function App() {
  var _s = React.useState(0), idx = _s[0], setIdx = _s[1];
  var slides = ${dataLiteral};
  var s = slides[idx] || slides[0];
  var total = slides.length;

  return React.createElement("div", {
    style: { background: "${bg}", color: "${text}", fontFamily: "'Inter', sans-serif", minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "24px" }
  },
    React.createElement("div", {
      style: { width: "100%", maxWidth: ${maxW}, aspectRatio: "${ar}", background: "${cardBg}", borderRadius: 16, border: "1px solid ${border}", position: "relative", overflow: "hidden" }
    },
      React.createElement("div", { style: { position: "absolute", top: 0, left: 0, right: 0, height: 4, background: "${accent}" } }),
      React.createElement("div", { style: { position: "absolute", inset: 0, padding: "40px 48px", display: "flex", flexDirection: "column", justifyContent: "space-between" } },
        React.createElement("div", null,
          React.createElement("div", { style: { fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "${muted}", marginBottom: 4 } }, ${safeTitle}),
          React.createElement("div", { style: { fontSize: 10, color: "${muted}", marginBottom: 24 } }, (idx + 1) + " / " + total),
          React.createElement("h2", { style: { fontSize: 28, fontWeight: 700, lineHeight: 1.25, color: idx === 0 ? "${accent}" : "${text}", marginBottom: 16 } }, s.heading)
        ),
        React.createElement("div", { style: { flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" } },
          s.bullets.length > 0
            ? s.bullets.map(function(b, i) {
                return React.createElement("div", { key: i, style: { display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 } },
                  React.createElement("div", { style: { width: 8, height: 8, borderRadius: "50%", background: "${accent}", marginTop: 6, flexShrink: 0 } }),
                  React.createElement("span", { style: { fontSize: 15, lineHeight: 1.6, opacity: 0.8 } }, b)
                );
              })
            : React.createElement("p", { style: { fontSize: 15, lineHeight: 1.6, opacity: 0.6 } }, s.heading)
        ),
        React.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 16, borderTop: "1px solid ${border}" } },
          React.createElement("span", { style: { fontSize: 10, color: "${muted}", textTransform: "uppercase", letterSpacing: "0.05em" } }, "Built with Ultron"),
          React.createElement("div", { style: { display: "flex", gap: 6 } },
            slides.map(function(_, i) {
              return React.createElement("button", {
                key: i,
                onClick: function() { setIdx(i); },
                style: { width: i === idx ? 24 : 8, height: 8, borderRadius: 4, background: i === idx ? "${accent}" : "${border}", border: "none", cursor: "pointer", transition: "all 0.2s" }
              });
            })
          )
        )
      )
    ),
    React.createElement("div", { style: { display: "flex", gap: 12, marginTop: 20 } },
      React.createElement("button", {
        onClick: function() { setIdx(Math.max(0, idx - 1)); },
        disabled: idx === 0,
        style: { padding: "8px 16px", background: "${accent}22", color: "${accent}", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 500, opacity: idx === 0 ? 0.3 : 1 }
      }, "← Prev"),
      React.createElement("button", {
        onClick: function() { setIdx(Math.min(total - 1, idx + 1)); },
        disabled: idx === total - 1,
        style: { padding: "8px 16px", background: "${accent}22", color: "${accent}", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 500, opacity: idx === total - 1 ? 0.3 : 1 }
      }, "Next →")
    )
  );
}

export default App;
`;
}

// ─── Hetzner Server Tool Executors ───────────────────────────────────────────

const AGENT_JOB_NAMES: Record<string, string> = {
  sentinel: "Ultron Cron — sentinel",
  cortex: "Ultron Cron — cortex",
  specter: "Ultron Cron — specter",
  striker: "Ultron Cron — striker",
  pulse: "Ultron Cron — pulse",
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function triggerAgentTool(args: Record<string, unknown>): Promise<string> {
  const agent = (args.agent as string) || "";
  const jobName = AGENT_JOB_NAMES[agent];
  if (!jobName) {
    return `Unknown agent: ${agent}. Valid agents: ${Object.keys(AGENT_JOB_NAMES).join(", ")}`;
  }

  if (!process.env.CRON_BRIDGE_URL) {
    return "Hetzner cron bridge is not configured (CRON_BRIDGE_URL not set).";
  }

  try {
    console.log(`[triggerAgentTool] triggering ${agent} (${jobName})`);
    const result = await runCronJobs([jobName]);

    if (result.ok) {
      const queued = result.queued || 1;
      return `Agent "${agent}" triggered successfully. ${queued} job(s) queued on Hetzner. The agent will check for tasks and begin working.${result.batchId ? ` Batch ID: ${result.batchId}` : ""}`;
    } else {
      return `Failed to trigger ${agent}: ${JSON.stringify(result)}`;
    }
  } catch (err) {
    console.error("[triggerAgentTool]", err);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("CRON_BRIDGE_URL") || msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return "Cannot reach the Hetzner server. It may be down or the tunnel is disconnected.";
    }
    return `Failed to trigger ${agent}: ${msg}`;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function listAgentJobsTool(): Promise<string> {
  if (!process.env.CRON_BRIDGE_URL) {
    return "Hetzner cron bridge is not configured (CRON_BRIDGE_URL not set).";
  }

  try {
    const result = await listCronJobs();
    const jobs = result.jobs || [];

    if (jobs.length === 0) {
      return "No cron jobs found on the Hetzner server. The agents may need to be set up via /api/ops/cron-sync.";
    }

    return `${jobs.length} cron jobs on Hetzner:\n\n` + jobs.map((j, i) => {
      return `${i + 1}. ${j.name || "Unnamed"}${j.id ? ` (ID: ${j.id})` : ""}`;
    }).join("\n");
  } catch (err) {
    console.error("[listAgentJobsTool]", err);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return "Cannot reach the Hetzner server. It may be down or the tunnel is disconnected.";
    }
    return `Failed to list jobs: ${msg}`;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function serverHealthTool(): Promise<string> {
  const bridgeUrl = process.env.CRON_BRIDGE_URL;
  if (!bridgeUrl) {
    return "Hetzner cron bridge is not configured (CRON_BRIDGE_URL not set).";
  }

  const baseUrl = bridgeUrl.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "x-webhook-secret": process.env.WEBHOOK_SECRET || "",
  };

  try {
    // Fetch health and queue status in parallel
    const [healthRes, queueRes] = await Promise.all([
      fetch(`${baseUrl}/health`, { headers, signal: AbortSignal.timeout(5000) }),
      fetch(`${baseUrl}/queue/status`, { headers, signal: AbortSignal.timeout(5000) }).catch(() => null),
    ]);

    const healthData = await healthRes.json().catch(() => ({}));
    const queueData = queueRes ? await queueRes.json().catch(() => ({})) : {};

    const parts = [
      `Server: ${healthRes.ok ? "Healthy" : "Unhealthy"} (HTTP ${healthRes.status})`,
      (healthData as Record<string, unknown>).uptime ? `Uptime: ${(healthData as Record<string, unknown>).uptime}` : null,
      `Queue: ${(queueData as Record<string, unknown>).pending || 0} pending, ${(queueData as Record<string, unknown>).running || 0} running`,
      `URL: ${baseUrl}`,
    ].filter(Boolean);

    return parts.join("\n");
  } catch (err) {
    console.error("[serverHealthTool]", err);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("timeout") || msg.includes("AbortError")) {
      return `Hetzner server at ${baseUrl} is not responding (timeout after 5s). The server may be down or the Cloudflare tunnel is disconnected.`;
    }
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return `Cannot connect to Hetzner server at ${baseUrl}. The server appears to be offline.`;
    }
    return `Health check failed: ${msg}`;
  }
}

// ─── Slack Integration Executors ─────────────────────────────────────────────

async function slackSendMessage(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "slack");
  if (!token) return "Slack integration is not connected. Ask the user to connect Slack via the Tools panel (+).";

  const channel = (args.channel as string) || "";
  const text = (args.text as string) || "";

  // If channel starts with #, look up channel ID first
  let channelId = channel;
  if (channel.startsWith("#")) {
    const listRes = await fetch("https://slack.com/api/conversations.list", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const listData = await listRes.json();
    if (listData.ok) {
      const found = listData.channels?.find((c: { name: string }) => c.name === channel.slice(1));
      if (found) channelId = found.id;
      else return `Channel ${channel} not found. Use slack_list_channels to see available channels.`;
    }
  }

  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ channel: channelId, text }),
  });
  const data = await res.json();
  if (!data.ok) return `Slack error: ${data.error}`;
  return `Message sent to ${channel} successfully.`;
}

async function slackListChannels(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "slack");
  if (!token) return "Slack integration is not connected. Ask the user to connect Slack via the Tools panel (+).";

  const limit = Math.min((args.limit as number) || 20, 100);
  const res = await fetch(`https://slack.com/api/conversations.list?limit=${limit}&types=public_channel,private_channel`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!data.ok) return `Slack error: ${data.error}`;

  const channels = data.channels || [];
  if (channels.length === 0) return "No channels found.";

  return `Found ${channels.length} channels:\n` + channels.map((c: { name: string; purpose?: { value?: string }; num_members?: number }) =>
    `• #${c.name} (${c.num_members || 0} members)${c.purpose?.value ? ` — ${c.purpose.value.slice(0, 80)}` : ""}`
  ).join("\n");
}

async function slackSearchMessages(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "slack");
  if (!token) return "Slack integration is not connected. Ask the user to connect Slack via the Tools panel (+).";

  const query = (args.query as string) || "";
  const count = Math.min((args.count as number) || 10, 20);

  const res = await fetch(`https://slack.com/api/search.messages?query=${encodeURIComponent(query)}&count=${count}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!data.ok) return `Slack error: ${data.error}`;

  const matches = data.messages?.matches || [];
  if (matches.length === 0) return `No Slack messages found for "${query}".`;

  return `Found ${data.messages.total} results (showing ${matches.length}):\n` + matches.map((m: { text: string; username: string; channel: { name: string }; ts: string }) =>
    `• [#${m.channel?.name}] @${m.username}: ${(m.text || "").slice(0, 200)}`
  ).join("\n\n");
}

// ─── Stripe Integration Executors ────────────────────────────────────────────

async function stripeListCustomers(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "stripe");
  if (!token) return "Stripe integration is not connected. Ask the user to connect Stripe via the Tools panel (+).";

  const limit = Math.min((args.limit as number) || 10, 100);
  const params = new URLSearchParams({ limit: String(limit) });
  if (args.email) params.set("email", args.email as string);

  const res = await fetch(`https://api.stripe.com/v1/customers?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (data.error) return `Stripe error: ${data.error.message}`;

  const customers = data.data || [];
  if (customers.length === 0) return args.email ? `No Stripe customer found with email: ${args.email}` : "No customers found.";

  return `Found ${customers.length} customers:\n` + customers.map((c: { id: string; email: string; name: string; created: number; metadata?: Record<string, string> }, i: number) =>
    `${i + 1}. ${c.name || "No name"} (${c.email || "no email"})\n   ID: ${c.id} | Created: ${new Date(c.created * 1000).toISOString().slice(0, 10)}`
  ).join("\n");
}

async function stripeListPayments(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "stripe");
  if (!token) return "Stripe integration is not connected. Ask the user to connect Stripe via the Tools panel (+).";

  const limit = Math.min((args.limit as number) || 10, 100);
  const params = new URLSearchParams({ limit: String(limit) });
  if (args.customer) params.set("customer", args.customer as string);

  const res = await fetch(`https://api.stripe.com/v1/payment_intents?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (data.error) return `Stripe error: ${data.error.message}`;

  const payments = data.data || [];
  if (payments.length === 0) return "No payments found.";

  return `Found ${payments.length} payments:\n` + payments.map((p: { id: string; amount: number; currency: string; status: string; created: number; description?: string }, i: number) =>
    `${i + 1}. ${(p.amount / 100).toFixed(2)} ${p.currency.toUpperCase()} — ${p.status}\n   ID: ${p.id} | ${new Date(p.created * 1000).toISOString().slice(0, 10)}${p.description ? ` | ${p.description}` : ""}`
  ).join("\n");
}

async function stripeListSubscriptions(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "stripe");
  if (!token) return "Stripe integration is not connected. Ask the user to connect Stripe via the Tools panel (+).";

  const limit = Math.min((args.limit as number) || 10, 100);
  const status = (args.status as string) || "active";
  const params = new URLSearchParams({ limit: String(limit) });
  if (status !== "all") params.set("status", status);

  const res = await fetch(`https://api.stripe.com/v1/subscriptions?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (data.error) return `Stripe error: ${data.error.message}`;

  const subs = data.data || [];
  if (subs.length === 0) return `No ${status} subscriptions found.`;

  return `Found ${subs.length} subscriptions:\n` + subs.map((s: { id: string; status: string; current_period_end: number; items: { data: { price: { unit_amount: number; currency: string; recurring?: { interval: string } } }[] } }, i: number) => {
    const item = s.items?.data?.[0];
    const price = item ? `${((item.price?.unit_amount || 0) / 100).toFixed(2)} ${(item.price?.currency || "usd").toUpperCase()}/${item.price?.recurring?.interval || "month"}` : "unknown price";
    return `${i + 1}. ${s.id} — ${s.status} — ${price}\n   Renews: ${new Date(s.current_period_end * 1000).toISOString().slice(0, 10)}`;
  }).join("\n");
}

// ─── HubSpot Integration Executors ───────────────────────────────────────────

async function hubspotSearchContacts(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "hubspot");
  if (!token) return "HubSpot integration is not connected. Ask the user to connect HubSpot via the Tools panel (+).";

  const query = (args.query as string) || "";
  const limit = Math.min((args.limit as number) || 10, 50);

  const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      limit,
      properties: ["email", "firstname", "lastname", "company", "jobtitle", "phone", "lifecyclestage"],
    }),
  });
  const data = await res.json();
  if (data.status === "error") return `HubSpot error: ${data.message}`;

  const contacts = data.results || [];
  if (contacts.length === 0) return `No HubSpot contacts found for "${query}".`;

  return `Found ${data.total || contacts.length} contacts:\n` + contacts.map((c: { id: string; properties: Record<string, string> }, i: number) => {
    const p = c.properties;
    return `${i + 1}. ${p.firstname || ""} ${p.lastname || ""} (${p.email || "no email"})\n   Company: ${p.company || "—"} | Title: ${p.jobtitle || "—"} | Stage: ${p.lifecyclestage || "—"}`;
  }).join("\n");
}

async function hubspotListDeals(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "hubspot");
  if (!token) return "HubSpot integration is not connected. Ask the user to connect HubSpot via the Tools panel (+).";

  const limit = Math.min((args.limit as number) || 10, 50);

  const res = await fetch(`https://api.hubapi.com/crm/v3/objects/deals?limit=${limit}&properties=dealname,amount,dealstage,closedate,pipeline`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (data.status === "error") return `HubSpot error: ${data.message}`;

  const deals = data.results || [];
  if (deals.length === 0) return "No deals found in HubSpot.";

  return `Found ${data.total || deals.length} deals:\n` + deals.map((d: { id: string; properties: Record<string, string> }, i: number) => {
    const p = d.properties;
    return `${i + 1}. ${p.dealname || "Untitled"}\n   Amount: ${p.amount ? `$${Number(p.amount).toLocaleString()}` : "—"} | Stage: ${p.dealstage || "—"} | Close: ${p.closedate?.slice(0, 10) || "—"}`;
  }).join("\n");
}

async function hubspotCreateContact(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = await getIntegrationKey(ctx, "hubspot");
  if (!token) return "HubSpot integration is not connected. Ask the user to connect HubSpot via the Tools panel (+).";

  const properties: Record<string, string> = {};
  if (args.email) properties.email = args.email as string;
  if (args.firstname) properties.firstname = args.firstname as string;
  if (args.lastname) properties.lastname = args.lastname as string;
  if (args.company) properties.company = args.company as string;
  if (args.phone) properties.phone = args.phone as string;
  if (args.jobtitle) properties.jobtitle = args.jobtitle as string;

  const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ properties }),
  });
  const data = await res.json();
  if (data.status === "error") return `HubSpot error: ${data.message}`;

  return `Contact created in HubSpot: ${args.firstname || ""} ${args.lastname || ""} (${args.email})\nHubSpot ID: ${data.id}`;
}
