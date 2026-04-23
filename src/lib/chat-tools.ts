/**
 * Tool definitions and executors for the chat LLM.
 *
 * When the model is called with these tools, it can invoke them mid-response
 * to fetch real data instead of hallucinating. The tool-call loop in
 * route.ts handles execution and feeds results back to the model.
 */

import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BrowserAction } from "@/lib/browserbase";
import { searchMemories } from "@/lib/agentMemory";
import { decrypt } from "@/lib/encryption";
import { listCronJobs, runCronJobs } from "@/lib/openclaw";
import { runSkillMission } from "@/lib/skills/engine";
import type { SkillProgressCallback } from "@/lib/skills/engine";
import { getSkillRoutes } from "@/lib/skills/registry";
import { refreshGoogleToken } from "@/lib/google";
import { generateAgreementPDF, getTemplateContent, listTemplates } from "@/lib/agreement-pdf";
import type { TemplateVariables } from "@/lib/agreement-pdf";
import { BRAIN_FILE_TOOLS, executeBrainFileTool } from "@/lib/brain-tools";
import { SHARING_TOOLS, executeSharingTool } from "@/lib/sharing-tools";
import {
  EMAIL_AUTOMATION_TOOLS,
  executeEmailAutomationTool,
} from "@/lib/email-automation-tools";
import {
  FUNDRAISING_TOOLS,
  executeFundraisingTool,
} from "@/lib/fundraising-tools";
import { executeTool as composioExecute } from "@/lib/composio";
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
        "Search the agent memory system for past insights, research, decisions, or context. Uses semantic (meaning-based) search. Memory layers: 'profile' = user/company identity & preferences, 'working' = active tasks/deals/sessions, 'knowledge' = research/insights/market intel.",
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
          layer: {
            type: "string",
            enum: ["profile", "working", "knowledge"],
            description: "Filter by memory layer: 'profile' for user/company info, 'working' for active tasks, 'knowledge' for research. Omit to search all.",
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
        "Browse a URL with a real Chromium browser (Browserbase). Renders JavaScript, handles SPAs, dynamic content. Extracts page content, can take screenshots. Use for: researching company websites, reading pricing pages, extracting data from any URL.\n\nReddit: if you pass a reddit.com URL here, it is automatically routed through Reddit's public .json endpoints (no browser, no auth) and you get clean structured post/comment data back. For structured subreddit research, prefer the dedicated scrape_reddit tool — it returns posts with top comments in a single call.",
      parameters: {
        type: "object",
        properties: {
          url: {
            type: "string",
            description: "The full URL to visit (e.g. 'https://example.com/pricing').",
          },
          extract: {
            type: "string",
            description: "What specific information to look for. Helps focus the extraction.",
          },
          screenshot: {
            type: "boolean",
            description: "Take a screenshot of the rendered page. Default: false.",
          },
          wait_for: {
            type: "string",
            description: "CSS selector to wait for before extracting content (e.g. '.pricing-table', '#results'). Useful for pages that load content dynamically.",
          },
        },
        required: ["url"],
      },
    },
  },
  // ── Browser Action (full Playwright automation via Browserbase) ──
  {
    type: "function" as const,
    function: {
      name: "browser_action",
      description:
        "Execute multi-step browser automation with full Playwright control via Browserbase. Can click, type, navigate, fill forms, take screenshots, extract data, and scroll. Use for: multi-page research, form submission, login flows, interactive sites, anything requiring more than reading a single page.",
      parameters: {
        type: "object",
        properties: {
          start_url: {
            type: "string",
            description: "Initial URL to open before running actions.",
          },
          actions: {
            type: "array",
            description: "Sequence of browser actions to execute in order.",
            items: {
              type: "object",
              properties: {
                action: {
                  type: "string",
                  enum: ["navigate", "click", "type", "screenshot", "extract", "wait", "scroll", "select"],
                  description: "Action type. navigate: go to URL. click: click element (CSS selector or visible text). type: fill an input field. screenshot: capture current page. extract: get text from element. wait: wait for element or time. scroll: scroll down. select: choose dropdown option.",
                },
                url: { type: "string", description: "URL for navigate action." },
                selector: { type: "string", description: "CSS selector, placeholder text, or visible text to target." },
                text: { type: "string", description: "Text to type (for type action)." },
                value: { type: "string", description: "Value to select (for select action)." },
              },
              required: ["action"],
            },
          },
        },
        required: ["actions"],
      },
    },
  },
  // ── Skill Execution (THE key tool — bridges chat to sub-agent skills) ──
  {
    type: "function" as const,
    function: {
      name: "run_skill",
      description:
        `Activate a specialized skill as a sub-agent. Skills run independently with their own tools, memory access, and multi-step reasoning. They can READ and WRITE (save leads, create tasks, send emails, etc.) — the chat layer cannot. Use this whenever the user's request matches a skill's purpose. Available skills:\n${getSkillRoutes().map(s => `- ${s.id}: ${s.name} (${s.category}) — ${s.description}`).join("\n")}`,
      parameters: {
        type: "object",
        properties: {
          skill_id: {
            type: "string",
            enum: getSkillRoutes().map(s => s.id),
            description: "Which skill to activate.",
          },
          objective: {
            type: "string",
            description: "Clear description of what to accomplish. Be specific — include company names, criteria, desired output format, and any user preferences.",
          },
          conversation_context: {
            type: "string",
            description: "Relevant conversation context to pass to the skill (recent messages, user preferences, prior research results). The skill runs in a separate context and needs this to stay informed.",
          },
        },
        required: ["skill_id", "objective"],
      },
    },
  },
  // ── Mission Orchestration (legacy — prefer run_skill for targeted tasks) ──
  {
    type: "function" as const,
    function: {
      name: "run_mission",
      description:
        "Launch a deep-research mission using multiple AI agents in parallel. An orchestrator breaks the objective into sub-tasks, specialized agents execute each one with web search and analysis tools, then a synthesizer compiles everything into an actionable report. Use this for complex requests that need thorough research across MULTIPLE topics simultaneously. For targeted single-skill tasks (competitive analysis, cold email, lead scoring, etc.), prefer run_skill instead.",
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
  // DISABLED: generate_deck is replaced by inline canvas JSON blocks.
  // Canvas types (lead_magnet, sales_blueprint, infographic, etc.) render
  // directly in the frontend without needing Browserbase/Playwright.
  // Keeping the handler code intact for potential future carousel/PDF use.
  // {
  //   type: "function" as const,
  //   function: {
  //     name: "generate_deck",
  //     ...
  //   },
  // },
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
  // ── Stripe Deal Operations ──
  {
    type: "function" as const,
    function: {
      name: "stripe_create_payment_link",
      description: "Create a Stripe payment link for a deal. Returns a URL the client can use to pay. Use when a deal needs a quick payment collection.",
      parameters: {
        type: "object" as const,
        properties: {
          deal_id: { type: "string", description: "Deal ID to attach payment to" },
          amount: { type: "number", description: "Amount in USD" },
          company: { type: "string", description: "Company/client name" },
          description: { type: "string", description: "Description of what they are paying for" },
        },
        required: ["amount", "company"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "stripe_create_invoice",
      description: "Create and send a Stripe invoice for a deal. Creates a professional invoice with line items and payment terms.",
      parameters: {
        type: "object" as const,
        properties: {
          deal_id: { type: "string", description: "Deal ID to attach invoice to" },
          email: { type: "string", description: "Client email to send invoice to" },
          name: { type: "string", description: "Client name" },
          items: {
            type: "array",
            description: "Invoice line items",
            items: {
              type: "object",
              properties: {
                description: { type: "string" },
                amount: { type: "number", description: "Amount in USD" },
              },
              required: ["description", "amount"],
            },
          },
          days_until_due: { type: "number", description: "Payment terms in days (default 30)" },
          send: { type: "boolean", description: "Send invoice immediately (default true)" },
        },
        required: ["email", "items"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "stripe_create_subscription",
      description: "Create a recurring Stripe subscription for a deal. Use when closing a deal with recurring billing (monthly or annual).",
      parameters: {
        type: "object" as const,
        properties: {
          deal_id: { type: "string", description: "Deal ID to attach subscription to" },
          email: { type: "string", description: "Client email" },
          name: { type: "string", description: "Client name" },
          amount: { type: "number", description: "Amount per billing period in USD" },
          interval: { type: "string", enum: ["month", "year"], description: "Billing interval" },
          product_name: { type: "string", description: "Product or service name" },
          trial_days: { type: "number", description: "Free trial period in days" },
        },
        required: ["email", "amount", "interval"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "stripe_revenue_metrics",
      description: "Get revenue metrics from Stripe: MRR, ARR, total collected (30d), outstanding invoices, active subscriptions. Use to answer questions about revenue, billing, and financial health.",
      parameters: {
        type: "object" as const,
        properties: {},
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
  // ── n8n Workflow Automation ──
  {
    type: "function" as const,
    function: {
      name: "n8n_list_workflows",
      description: "List all n8n workflows with their name, ID, and active/inactive status. Use to discover available automations. Requires n8n integration.",
      parameters: {
        type: "object" as const,
        properties: {
          limit: { type: "number", description: "Max results (default 50, max 100)." },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "n8n_trigger_workflow",
      description: "Trigger an n8n workflow by sending a payload to its webhook URL. Use when the user wants to run an automation with specific data. Requires n8n integration.",
      parameters: {
        type: "object" as const,
        properties: {
          webhook_url: { type: "string", description: "The webhook URL of the workflow to trigger." },
          payload: {
            type: "object",
            description: "JSON payload to send to the workflow.",
          },
        },
        required: ["webhook_url"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "n8n_manage_workflow",
      description: "Activate or deactivate an n8n workflow. Use to enable/disable automations. Requires n8n integration.",
      parameters: {
        type: "object" as const,
        properties: {
          workflow_id: { type: "string", description: "The workflow ID." },
          active: { type: "boolean", description: "true to activate, false to deactivate." },
        },
        required: ["workflow_id", "active"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "n8n_get_executions",
      description: "Get recent execution history for an n8n workflow. Shows run status (success/error/running), timing, and errors. Use to check if automations ran successfully. Requires n8n integration.",
      parameters: {
        type: "object" as const,
        properties: {
          workflow_id: { type: "string", description: "Filter by workflow ID (optional)." },
          limit: { type: "number", description: "Max results (default 10, max 50)." },
        },
        required: [],
      },
    },
  },
  // ── Calendly Scheduling ──
  {
    type: "function" as const,
    function: {
      name: "calendly_list_event_types",
      description: "List all Calendly event types (meeting templates) with name, duration, URL, and active status. Use to see what meetings the user offers. Requires Calendly integration.",
      parameters: {
        type: "object" as const,
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "calendly_list_events",
      description: "List upcoming or past Calendly events (scheduled meetings). Shows who booked, when, and status. Use to check the user's calendar. Requires Calendly integration.",
      parameters: {
        type: "object" as const,
        properties: {
          status: { type: "string", enum: ["active", "canceled"], description: "Filter by event status (default 'active')." },
          count: { type: "number", description: "Max results (default 20, max 50)." },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "calendly_get_event_details",
      description: "Get details about a specific Calendly event including invitees, time, and status. Use to look up a particular meeting. Requires Calendly integration.",
      parameters: {
        type: "object" as const,
        properties: {
          event_uuid: { type: "string", description: "The UUID of the event to look up." },
        },
        required: ["event_uuid"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "calendly_create_link",
      description: "Create a single-use scheduling link for a specific event type. Use to generate a booking link to share with a lead or client. Requires Calendly integration.",
      parameters: {
        type: "object" as const,
        properties: {
          event_type_uri: { type: "string", description: "The event type URI to create a link for. Get from calendly_list_event_types." },
          max_event_count: { type: "number", description: "Max bookings allowed (default 1)." },
        },
        required: ["event_type_uri"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "calendly_cancel_event",
      description: "Cancel a scheduled Calendly event. Use when a meeting needs to be cancelled. Requires Calendly integration.",
      parameters: {
        type: "object" as const,
        properties: {
          event_uuid: { type: "string", description: "The UUID of the event to cancel." },
          reason: { type: "string", description: "Cancellation reason (optional)." },
        },
        required: ["event_uuid"],
      },
    },
  },
  // ── Gmail ──
  {
    type: "function" as const,
    function: {
      name: "gmail_send_email",
      description: "Send an email from the user's connected Gmail account. Use for personal 1:1 emails. Supports attachments. For bulk/campaign emails, use brevo_send_email instead. Requires Gmail integration.\n\nIMPORTANT for agreements/contracts: do NOT compose the agreement email by hand with this tool. Use crm_manage_agreements with action='generate' first (which creates the PDF + signing tokens + agreement record), then either let it send the signing email itself (preferred) or, if the user explicitly wants it sent from their Gmail, attach the generated PDF to this tool via the `attachments` field and include the signing URL returned by `generate` in the body.\n\nBody formatting: the `body` field is rendered as HTML. If you pass plain text with newlines, we preserve line breaks automatically (via white-space:pre-wrap), so your formatting will NOT collapse — but for anything richer than paragraphs (lists, links, bold), emit real HTML tags.",
      parameters: {
        type: "object" as const,
        properties: {
          to: { type: "string", description: "Recipient email address." },
          subject: { type: "string", description: "Email subject line." },
          body: { type: "string", description: "Email body. Either HTML (use <p>, <br>, <a>, <strong>, etc.) or plain text with \\n newlines — both render correctly." },
          cc: { type: "string", description: "CC recipients (comma-separated, optional)." },
          bcc: { type: "string", description: "BCC recipients (comma-separated, optional)." },
          attachments: {
            type: "array",
            items: {
              type: "object",
              properties: {
                content: { type: "string", description: "Base64-encoded file content" },
                name: { type: "string", description: "Filename (e.g. 'report.pdf')" },
                contentType: { type: "string", description: "MIME type (e.g. 'application/pdf', 'image/png')" },
              },
              required: ["content", "name", "contentType"],
            },
            description: "File attachments (base64-encoded). Optional.",
          },
        },
        required: ["to", "subject", "body"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "gmail_read_emails",
      description: "Read recent emails from the user's Gmail inbox. Use when the user asks to check email, see recent messages, or search for specific emails. Requires Gmail integration.",
      parameters: {
        type: "object" as const,
        properties: {
          query: { type: "string", description: "Gmail search query (e.g. 'from:john@example.com', 'subject:invoice', 'is:unread'). Omit for recent inbox." },
          max_results: { type: "number", description: "Number of emails to return (default 10, max 20)." },
        },
        required: [],
      },
    },
  },
  // ── Brevo (Campaign / Transactional Email) ──
  {
    type: "function" as const,
    function: {
      name: "brevo_send_email",
      description:
        "Send an email via Brevo (transactional/campaign). Supports attachments (base64). Use for outreach emails, sending deliverables (lead magnets, blueprints as PDF/PNG), campaign emails, or any email that needs attachments. The user's domain must be verified in Brevo.",
      parameters: {
        type: "object" as const,
        properties: {
          to: { type: "string", description: "Recipient email address (or comma-separated for multiple)." },
          subject: { type: "string", description: "Email subject line." },
          html: { type: "string", description: "Email body as HTML." },
          from: { type: "string", description: "Sender email (must be from a verified domain). Optional — defaults to noreply@51ultron.com." },
          reply_to: { type: "string", description: "Reply-to address. Optional." },
          cc: { type: "string", description: "CC recipients (comma-separated). Optional." },
          bcc: { type: "string", description: "BCC recipients (comma-separated). Optional." },
          attachments: {
            type: "array",
            items: {
              type: "object",
              properties: {
                content: { type: "string", description: "Base64-encoded file content" },
                name: { type: "string", description: "Filename (e.g. 'report.pdf')" },
                contentType: { type: "string", description: "MIME type (e.g. 'application/pdf', 'image/png')" },
              },
              required: ["content", "name", "contentType"],
            },
            description: "File attachments (base64-encoded). Optional.",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Tags for tracking (e.g. ['outreach', 'lead-magnet']). Optional.",
          },
        },
        required: ["to", "subject", "html"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "brevo_manage_domain",
      description:
        "Manage email sending domains in Brevo. Add a domain, list domains, verify DNS, or remove a domain. Users must verify their domain before sending from it.",
      parameters: {
        type: "object" as const,
        properties: {
          action: {
            type: "string",
            enum: ["add", "list", "verify", "remove"],
            description: "add: register new domain, list: show all domains, verify: check DNS verification status, remove: delete domain",
          },
          domain: { type: "string", description: "Domain name (e.g. 'acme.com'). Required for add/verify/remove." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "brevo_dns_setup",
      description:
        "Automatically set up DNS records for Brevo domain verification via Cloudflare. Only works for domains on Cloudflare. Use check_zone first to verify.",
      parameters: {
        type: "object" as const,
        properties: {
          action: {
            type: "string",
            enum: ["check_zone", "auto_setup"],
            description: "check_zone: check if domain is on Cloudflare, auto_setup: create DNS records automatically",
          },
          domain: { type: "string", description: "Domain name to set up." },
        },
        required: ["action", "domain"],
      },
    },
  },
  // ── Notion ──
  {
    type: "function" as const,
    function: {
      name: "notion_action",
      description:
        "Interact with the user's Notion workspace. Search pages/databases, read content, create/update pages, insert blocks, and query databases. Requires Notion integration.",
      parameters: {
        type: "object" as const,
        properties: {
          action: {
            type: "string",
            enum: ["search", "get_page", "get_page_content", "create_page", "update_page", "append_blocks", "query_database", "get_database"],
            description:
              "search: find pages/databases by keyword. get_page: fetch page properties. get_page_content: read blocks/content of a page. create_page: create a new page in a database or as child of page. update_page: update page properties. append_blocks: add content blocks to a page. query_database: filter/sort database entries. get_database: get database schema.",
          },
          page_id: { type: "string", description: "Page or block ID (for get_page, get_page_content, update_page, append_blocks)." },
          database_id: { type: "string", description: "Database ID (for query_database, get_database)." },
          query: { type: "string", description: "Search query (for search action)." },
          filter_type: { type: "string", enum: ["page", "database"], description: "Filter search to pages or databases only." },
          parent: {
            type: "object",
            description: "Parent for create_page. Use {database_id: '...'} to add row to DB or {page_id: '...'} for sub-page.",
          },
          properties: {
            type: "object",
            description: "Page properties (for create_page, update_page). Format depends on parent database schema.",
          },
          children: {
            type: "array",
            description: "Block children for create_page or append_blocks. Notion block objects.",
          },
          filter: { type: "object", description: "Notion filter object (for query_database)." },
          sorts: { type: "array", description: "Sort criteria (for query_database)." },
          page_size: { type: "number", description: "Number of results (default 10 for search, 100 for queries)." },
        },
        required: ["action"],
      },
    },
  },
  // ── Google Calendar ──
  {
    type: "function" as const,
    function: {
      name: "gcal_list_events",
      description: "List upcoming events from the user's Google Calendar. Use when the user asks about their schedule, availability, or upcoming meetings. Requires Google Calendar integration.",
      parameters: {
        type: "object" as const,
        properties: {
          max_results: { type: "number", description: "Max events to return (default 10, max 50)." },
          time_min: { type: "string", description: "Start of time range (ISO 8601). Defaults to now." },
          time_max: { type: "string", description: "End of time range (ISO 8601). Optional." },
          query: { type: "string", description: "Free text search for events." },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "gcal_create_event",
      description: "Create a new event on the user's Google Calendar. Use when the user asks to schedule, book, or add a meeting/event. Requires Google Calendar integration.",
      parameters: {
        type: "object" as const,
        properties: {
          summary: { type: "string", description: "Event title." },
          start: { type: "string", description: "Start time (ISO 8601, e.g. '2025-03-28T14:00:00-05:00')." },
          end: { type: "string", description: "End time (ISO 8601). If omitted, defaults to 1 hour after start." },
          description: { type: "string", description: "Event description/notes." },
          location: { type: "string", description: "Event location." },
          attendees: { type: "string", description: "Comma-separated email addresses of attendees." },
        },
        required: ["summary", "start"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "gcal_delete_event",
      description: "Delete/cancel an event from the user's Google Calendar. Use when the user asks to cancel or remove a calendar event. Requires Google Calendar integration.",
      parameters: {
        type: "object" as const,
        properties: {
          event_id: { type: "string", description: "The event ID to delete. Get from gcal_list_events." },
          send_updates: { type: "string", enum: ["all", "externalOnly", "none"], description: "Whether to send cancellation notifications (default 'all')." },
        },
        required: ["event_id"],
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
  {
    type: "function" as const,
    function: {
      name: "scrape_reddit",
      description:
        "One-shot Reddit snapshot: given a subreddit (and optional search query), returns the top N posts with metadata AND the top 3 comments per post, all in one call. Hits Reddit's public .json endpoints — no auth, no API key, no browser. Prefer this over scrape_website/browser_action whenever the target is reddit.com. Ideal for market research, sentiment analysis, community pulse checks.",
      parameters: {
        type: "object",
        properties: {
          subreddit: {
            type: "string",
            description: "Subreddit name without 'r/' prefix (e.g. 'SaaS', 'startups', 'entrepreneur').",
          },
          query: {
            type: "string",
            description: "Optional search query scoped to the subreddit. Omit for a pure top/hot listing.",
          },
          sort: {
            type: "string",
            enum: ["hot", "top", "new", "rising"],
            description: "Sort method (default 'top'). 'rising' is ignored when a query is provided.",
          },
          time: {
            type: "string",
            enum: ["day", "week", "month", "year"],
            description: "Time window (default 'week').",
          },
          limit: {
            type: "number",
            description: "Number of posts to pull (default 10, max 25).",
          },
          comments_per_post: {
            type: "number",
            description: "Top comments to include per post (default 3, max 5, 0 to skip).",
          },
        },
        required: ["subreddit"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "reddit_submit_post",
      description:
        "Submit a new post to a subreddit on behalf of the connected user. Requires the user to have Reddit connected in the Tools menu. Supports self (text) posts and link posts.",
      parameters: {
        type: "object",
        properties: {
          subreddit: { type: "string", description: "Subreddit name without r/ prefix." },
          title: { type: "string", description: "Post title." },
          text: { type: "string", description: "Body text for self-posts." },
          url: { type: "string", description: "URL for link posts (mutually exclusive with text)." },
          flair_id: { type: "string", description: "Optional flair ID if the subreddit requires one." },
        },
        required: ["subreddit", "title"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "reddit_comment_on_post",
      description:
        "Post a comment on a Reddit thread on behalf of the connected user. Requires the user to have Reddit connected.",
      parameters: {
        type: "object",
        properties: {
          thing_id: {
            type: "string",
            description: "The full name of the post/comment to reply to, e.g. 't3_abc123' for a post, 't1_abc123' for a comment.",
          },
          text: { type: "string", description: "Comment body (Markdown)." },
        },
        required: ["thing_id", "text"],
      },
    },
  },
  // ── Delegation to cheaper subagents ──
  {
    type: "function" as const,
    function: {
      name: "delegate_subagents",
      description:
        "Hand off a self-contained, non-reasoning task to a cheaper subagent to save cost and latency. The subagent DOES NOT see conversation history — include all context it needs inside `task`. Use for: bulk content drafts (emails, posts, copy variations), JSON extraction/reshaping, log/CSV parsing, markdown↔HTML conversion, summarizing provided text, generating templates, mechanical transforms. DO NOT use for: strategic reasoning, debugging logic, architectural choices, decisions that need to reference broader conversation context. The tool returns the subagent's text output as-is — you review it and integrate into your final response.",
      parameters: {
        type: "object",
        properties: {
          task: {
            type: "string",
            description: "Self-contained task description. Include every relevant input (the text to transform, the schema to fill, the style guide, the count, etc.). The subagent starts with zero context.",
          },
          subagent: {
            type: "string",
            enum: ["coder", "fast", "json", "reasoning"],
            description: "Which subagent slot to use. coder = code/SQL/templates/structured drafts. fast = short text, cheapest (best for quick paraphrases, tiny rewrites, one-line generations). json = reliable JSON extraction or reshaping. reasoning = harder multi-step logic that still doesn't need conversation context.",
          },
        },
        required: ["task", "subagent"],
      },
    },
  },
  // ── Marketing Swarm (Cloudflare Worker — carousels, hooks, captions, user format library) ──
  {
    type: "function" as const,
    function: {
      name: "generate_carousel",
      description:
        "Generate a full multi-slide carousel (Instagram/LinkedIn/Threads) through the Marketing Swarm. Returns an artifact with hook, caption, swipeable slides, and a combined preview URL. When you call this, emit the returned artifact as a ```json {\"type\":\"swarm_carousel\", \"data\": ARTIFACT_JSON_HERE } ``` block so Ultron renders it inline. DO NOT paraphrase or drop fields from the artifact — pass the entire object through. Use for: case studies, listicles, explainers, tutorials, announcements, comparisons. Typically 6-10 slides.",
      parameters: {
        type: "object",
        properties: {
          goal: { type: "string", description: "The carousel's purpose in one sentence (e.g. 'case study: how we replaced a 3-person SDR team with Claude Code')." },
          research: { type: "string", description: "Optional supporting context (quotes, stats, screenshots) the narrator should weave in." },
          slides: { type: "number", description: "Slide count (4-10). Default 6." },
          format: {
            type: "string",
            enum: ["instagram-square", "linkedin-square", "threads-4x5", "tiktok-9x16", "story-9x16", "wide-16x9"],
            description: "Output canvas size / platform fit.",
          },
          recipe_hint: { type: "string", enum: ["teach", "story", "data", "contrarian", "listicle"], description: "Optional pacing style." },
          surface_hint: { type: "string", description: "Background family hint (dark, paper, light, gradient, ember, pastel, neon, white)." },
          accent_hint: { type: "string", description: "Accent color hint (orange, teal, blue, violet, …)." },
          font_hint: { type: "string", description: "Font family hint (minimal, editorial, clean, mono, condensed)." },
          include_pdf: { type: "boolean", description: "Also produce a bundled PDF via the Remotion studio." },
        },
        required: ["goal"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "generate_hook",
      description:
        "Generate ONE viral hook line from the swarm's hook library (992 templates). Cheap, fast. Use when the user wants a scroll-stopping opener for a post, email subject, cold open, or thumbnail text. Returns { hook, template_id, category } — you can mention the hook verbatim in your reply.",
      parameters: {
        type: "object",
        properties: {
          goal: { type: "string", description: "What the hook should be about (e.g. 'our new referral program, saving founders 10h/week')." },
          category: { type: "string", enum: ["Educational", "Storytelling", "Myth_Busting", "Authority", "Comparison", "Day_In_The_Life"], description: "Hook category to sample from." },
          tags: { type: "array", items: { type: "string" }, description: "Optional tags to bias selection (e.g. ['tone_bold','hook_mechanic_curiosity_gap'])." },
        },
        required: ["goal"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "generate_caption",
      description:
        "Generate ONE polished caption from the swarm's caption library (148 templates). Returns ready-to-post prose with hashtags. Use when the user already has the carousel/image and just needs the written caption.",
      parameters: {
        type: "object",
        properties: {
          goal: { type: "string", description: "What the caption is about." },
          tone: { type: "string", description: "Optional tone (bold, vulnerable, cheeky, encouraging, urgent, curious)." },
          length_target: { type: "string", enum: ["short", "medium", "long"], description: "Caption length target." },
          tags: { type: "array", items: { type: "string" } },
        },
        required: ["goal"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "list_my_templates",
      description:
        "List the user's personal carousel templates PLUS public/community templates stored in the Marketing Swarm. Use to show the user what formats are available before generating, or to retrieve a specific template by filter. Returns compact metadata (id, name, jtbd, recipe, slide_count, preview_url, tags).",
      parameters: {
        type: "object",
        properties: {
          jtbd: { type: "string", enum: ["case_study", "listicle", "tutorial", "explainer", "announcement", "comparison"] },
          recipe: { type: "string", enum: ["teach", "story", "data", "contrarian", "listicle"] },
          tags: { type: "array", items: { type: "string" } },
          limit: { type: "number", description: "Default 20." },
        },
      },
    },
  },
  // ── Composio meta-tools (one per toolkit; pick the action slug from the description) ──
  {
    type: "function" as const,
    function: {
      name: "outlook_action",
      description:
        "Act on the user's connected Outlook account. Set `action` to the specific Composio action (case-insensitive, prefix optional). Common actions: OUTLOOK_SEND_EMAIL, OUTLOOK_SEARCH_MESSAGES, OUTLOOK_REPLY_EMAIL, OUTLOOK_UPDATE_EMAIL, OUTLOOK_LIST_CONTACTS, OUTLOOK_CREATE_DRAFT_REPLY, OUTLOOK_LIST_CALENDARS, UPDATE_CALENDAR_EVENT. Pass all other fields (recipient_email, subject, body, message_id, …) at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The Outlook action to run (e.g. SEND_EMAIL)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "google_drive_action",
      description:
        "Act on the user's Google Drive. Set `action`. Common actions: LIST_FILES, GET_FILE_METADATA, CREATE_FILE_FROM_TEXT, CREATE_FOLDER, UPLOAD_FILE, DOWNLOAD_FILE, UPDATE_FILE_PUT, GOOGLE_DRIVE_DELETE_FOLDER_OR_FILE_ACTION, UPDATE_PERMISSION. Pass file_id, mime_type, content, parent_folder_id etc. at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The Drive action to run (e.g. LIST_FILES)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "google_sheets_action",
      description:
        "Act on the user's Google Sheets. Set `action`. Common actions: SEARCH_SPREADSHEETS, GET_SPREADSHEET_INFO, GET_SHEET_NAMES, BATCH_GET, BATCH_UPDATE, SPREADSHEETS_VALUES_APPEND, CREATE_GOOGLE_SHEET1, CREATE_SPREADSHEET_ROW, CREATE_CHART. Pass spreadsheet_id, ranges, values etc. at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The Sheets action to run (e.g. BATCH_GET)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "google_docs_action",
      description:
        "Act on the user's Google Docs. Set `action`. Common actions: SEARCH_DOCUMENTS, GET_DOCUMENT_BY_ID, CREATE_DOCUMENT, CREATE_DOCUMENT_MARKDOWN, UPDATE_DOCUMENT_MARKDOWN, UPDATE_EXISTING_DOCUMENT, DELETE_CONTENT_RANGE. Pass document_id, title, content etc. at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The Docs action to run (e.g. CREATE_DOCUMENT_MARKDOWN)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "google_analytics_action",
      description:
        "Act on the user's Google Analytics. Set `action`. Common actions: LIST_ACCOUNTS, GET_ACCOUNT, LIST_AUDIENCES, CREATE_EXPANDED_DATA_SET. Pass account_id, property_id, date_range etc. at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The GA action to run (e.g. LIST_ACCOUNTS)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "google_meet_action",
      description:
        "Act on the user's Google Meet. Set `action`. Common actions: CREATE_MEET, GET_MEET, LIST_CONFERENCE_RECORDS, GET_RECORDINGS_BY_CONFERENCE_RECORD_ID, GET_TRANSCRIPTS_BY_CONFERENCE_RECORD_ID, UPDATE_SPACE. Pass space_id, conference_id etc. at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The Meet action to run (e.g. CREATE_MEET)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "zoom_action",
      description:
        "Act on the user's Zoom account. Set `action`. Common actions: CREATE_A_MEETING, GET_A_MEETING, LIST_MEETINGS, UPDATE_A_MEETING, LIST_ALL_RECORDINGS, GET_MEETING_RECORDINGS, GET_A_MEETING_SUMMARY, LIST_WEBINAR_PARTICIPANTS. Pass meeting_id, topic, start_time, duration etc. at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The Zoom action to run (e.g. CREATE_A_MEETING)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "microsoft_teams_action",
      description:
        "Act on the user's Microsoft Teams. Set `action`. Common actions: TEAMS_LIST, GET_TEAM, LIST_TEAM_MEMBERS, GET_CHANNEL, TEAMS_CREATE_CHANNEL, CHATS_GET_ALL_CHATS, CHATS_GET_ALL_MESSAGES, TEAMS_POST_MESSAGE_REPLY, CREATE_MEETING. Pass team_id, channel_id, message_id, content etc. at the top level.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", description: "The Teams action to run (e.g. TEAMS_LIST)." },
        },
        required: ["action"],
      },
    },
  },
  // ── Content Hub Tools ──
  {
    type: "function" as const,
    function: {
      name: "content_create_post",
      description:
        "Create a new social media post. Can save as draft or schedule for publishing. Use when the user asks you to write, create, draft, or schedule a social media post. You can target specific platforms and set a publish time.",
      parameters: {
        type: "object",
        properties: {
          plain_text: {
            type: "string",
            description: "The post content/text. Write engaging, platform-appropriate copy.",
          },
          platforms: {
            type: "array",
            items: { type: "string", enum: ["instagram", "linkedin", "x", "tiktok", "youtube", "discord", "telegram", "slack"] },
            description: "Target platforms. Use get_company_profile to check which platforms the user has. Omit or empty for draft without platform assignment.",
          },
          status: {
            type: "string",
            enum: ["draft", "scheduled"],
            description: "Post status. 'draft' saves without scheduling. 'scheduled' requires scheduled_at.",
          },
          scheduled_at: {
            type: "string",
            description: "ISO 8601 datetime for when to publish (e.g. '2026-04-01T10:00:00Z'). Required if status is 'scheduled'.",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Tags/labels for organizing (e.g. ['launch', 'product', 'tips']).",
          },
          media_urls: {
            type: "array",
            items: { type: "string" },
            description: "URLs of media to attach (images, videos). Use media already in the user's library.",
          },
        },
        required: ["plain_text"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "content_list_posts",
      description:
        "List and search the user's social media posts. Filter by status, platform, date range, or search text. Use to check what's scheduled, review drafts, find published content, or get an overview of the content pipeline.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["draft", "scheduled", "publishing", "published", "failed", "cancelled"],
            description: "Filter by post status. Omit to get all.",
          },
          platform: {
            type: "string",
            description: "Filter by platform (e.g. 'linkedin', 'x'). Only returns posts targeting this platform.",
          },
          search: {
            type: "string",
            description: "Search text content (partial match, case-insensitive).",
          },
          days: {
            type: "number",
            description: "Only return posts from the last N days (based on created_at). Default: all.",
          },
          limit: {
            type: "number",
            description: "Max posts to return (default 20, max 50).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "content_update_post",
      description:
        "Update an existing social media post. Can change text, platforms, schedule, status, or tags. Use when the user wants to edit, reschedule, or change the status of a post.",
      parameters: {
        type: "object",
        properties: {
          post_id: {
            type: "string",
            description: "The ID of the post to update. Use content_list_posts to find it first.",
          },
          plain_text: {
            type: "string",
            description: "New post text (replaces existing).",
          },
          platforms: {
            type: "array",
            items: { type: "string" },
            description: "New target platforms (replaces existing).",
          },
          status: {
            type: "string",
            enum: ["draft", "scheduled", "cancelled"],
            description: "New status.",
          },
          scheduled_at: {
            type: "string",
            description: "New scheduled time (ISO 8601). Set status to 'scheduled' when providing this.",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "New tags (replaces existing).",
          },
        },
        required: ["post_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "content_delete_post",
      description:
        "Delete a social media post. Use when the user explicitly asks to remove or delete a post.",
      parameters: {
        type: "object",
        properties: {
          post_id: {
            type: "string",
            description: "The ID of the post to delete.",
          },
        },
        required: ["post_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "content_get_analytics",
      description:
        "Get content performance analytics — impressions, likes, comments, shares, clicks, engagement rates, and top-performing posts. Use when the user asks about content performance, what's working, engagement stats, or wants a content report.",
      parameters: {
        type: "object",
        properties: {
          days: {
            type: "number",
            description: "Time range in days (default 30, max 90).",
          },
          platform: {
            type: "string",
            description: "Filter analytics to a specific platform.",
          },
          post_id: {
            type: "string",
            description: "Get analytics for a specific post only.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "content_get_calendar",
      description:
        "Get the content calendar — shows scheduled and published posts organized by date. Use when the user asks about their content schedule, upcoming posts, what's planned, or wants to see the calendar.",
      parameters: {
        type: "object",
        properties: {
          days_ahead: {
            type: "number",
            description: "How many days ahead to look (default 14, max 60).",
          },
          days_back: {
            type: "number",
            description: "How many days back to include (default 7, max 30).",
          },
          platform: {
            type: "string",
            description: "Filter to a specific platform.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "content_list_accounts",
      description:
        "List the user's connected social media accounts. Shows which platforms are connected, account status, usernames, and last sync time. Use to check which platforms are available before creating posts.",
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
      name: "content_create_automation",
      description:
        "Create a content automation rule. Automations trigger actions based on events (e.g. cross-post when engagement hits a threshold, notify on publish, run on a schedule). Use when the user wants to automate content workflows.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Rule name (e.g. 'Cross-post to LinkedIn on high engagement').",
          },
          description: {
            type: "string",
            description: "What this rule does.",
          },
          trigger_type: {
            type: "string",
            enum: ["post_published", "engagement_threshold", "new_follower", "keyword_mention", "schedule"],
            description: "What triggers this rule.",
          },
          trigger_config: {
            type: "object",
            description: "Trigger configuration. For engagement_threshold: { metric: 'likes'|'comments'|'shares'|'impressions', threshold: number }. For schedule: { interval_minutes: number }. For keyword_mention: { keywords: 'word1,word2' }.",
          },
          action_type: {
            type: "string",
            enum: ["repost", "notify", "webhook", "create_post", "auto_reply"],
            description: "What action to take when triggered.",
          },
          action_config: {
            type: "object",
            description: "Action configuration. For repost: { target_platform: string }. For webhook: { webhook_url: string }. For auto_reply: { message: string }. For create_post: { template: string }.",
          },
          platforms: {
            type: "array",
            items: { type: "string" },
            description: "Which platforms this rule applies to. Empty means all.",
          },
        },
        required: ["name", "trigger_type", "action_type"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "content_list_automations",
      description:
        "List the user's content automation rules. Shows rule names, triggers, actions, status (active/inactive), and trigger counts. Use when the user asks about their automations or wants to review/manage them.",
      parameters: {
        type: "object",
        properties: {
          active_only: {
            type: "boolean",
            description: "If true, only return active rules. Default: false (all rules).",
          },
        },
        required: [],
      },
    },
  },
  // ── CRM Advanced Tools ──────────────────────────────────────────────────────
  {
    type: "function" as const,
    function: {
      name: "crm_save_lead",
      description:
        "Save a lead to the CRM from research, web searches, or user input. Use this whenever you discover a potential lead — from Apollo searches, web research, competitor analysis, etc. Always save leads you find to the CRM.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Full name of the contact" },
          email: { type: "string", description: "Email address" },
          title: { type: "string", description: "Job title" },
          company: { type: "string", description: "Company name" },
          company_domain: { type: "string", description: "Company website domain" },
          linkedin_url: { type: "string", description: "LinkedIn profile URL" },
          company_size: { type: "string", description: "Company size range" },
          industry: { type: "string", description: "Industry" },
          location: { type: "string", description: "Location" },
          score: { type: "number", description: "Lead score 0-100. Rate based on fit." },
          status: { type: "string", enum: ["new", "enriched", "contacted", "qualified", "nurture"], description: "Initial status. Default: new" },
          research_summary: { type: "string", description: "Your research notes about this lead" },
          source: { type: "string", description: "Where you found this lead (e.g. 'web_search', 'apollo', 'linkedin', 'referral')" },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "crm_log_activity",
      description:
        "Log an activity on a lead — notes, calls, emails, meetings, status changes. Use after any interaction with or about a lead.",
      parameters: {
        type: "object",
        properties: {
          lead_id: { type: "string", description: "Lead UUID" },
          type: { type: "string", enum: ["note", "email", "call", "meeting", "task", "status_change", "score_change", "enrichment", "system"] },
          title: { type: "string", description: "Short title for the activity" },
          description: { type: "string", description: "Detailed description" },
        },
        required: ["lead_id", "type", "title"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "crm_manage_tasks",
      description:
        "Create, update, or list tasks on a deal. Use to track action items, follow-ups, and deadlines.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list", "create", "complete", "update"], description: "Action to perform" },
          deal_id: { type: "string", description: "Deal UUID (required for list/create)" },
          task_id: { type: "string", description: "Task UUID (required for complete/update)" },
          title: { type: "string", description: "Task title (for create)" },
          description: { type: "string", description: "Task description (for create)" },
          due_date: { type: "string", description: "Due date ISO string (for create/update)" },
          priority: { type: "string", enum: ["low", "medium", "high", "urgent"], description: "Priority level" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "crm_email_sequences",
      description:
        "Manage email sequences — create sequences with subject, body, timing, attachments, and provider choice. List existing ones, enroll leads. Use for automated outreach campaigns. Supports attaching canvas exports (lead magnets, blueprints) as PDF/PNG.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list", "get", "create", "update", "enroll", "pause", "activate", "add_step", "update_step", "remove_step", "reorder_steps", "mark_replied", "set_exit_on_reply"], description: "Action to perform. Granular mutations (add_step/update_step/remove_step/reorder_steps) let you change one step without resending the whole sequence. mark_replied flags a lead as having replied so the sequence stops sending if exit_on_reply is on." },
          lead_id: { type: "string", description: "Lead UUID (for mark_replied — flags this lead's enrollment as replied)" },
          exit_on_reply: { type: "boolean", description: "Whether the sequence should stop sending to a lead after they reply. Default: true (for create/update/set_exit_on_reply)." },
          sequence_id: { type: "string", description: "Sequence UUID (required for get/update/enroll/pause/activate and all step mutations)" },
          name: { type: "string", description: "Sequence name (for create/update)" },
          sender_id: { type: "string", description: "Primary sender UUID (for create/update). Required when sender_ids is empty." },
          sender_ids: { type: "array", items: { type: "string" }, description: "Optional list of additional sender UUIDs for inbox rotation (for create/update). When set, the cron deterministically picks a sender per lead using a hash to spread sending volume across multiple warmed mailboxes." },
          step_order: { type: "number", description: "Order index of the step to mutate (for update_step/remove_step)" },
          after_order: { type: "number", description: "Order index to insert AFTER (for add_step). Omit to append at the end." },
          step: {
            type: "object",
            description: "Single step payload (for add_step/update_step). Partial fields allowed for update_step — only provided fields are merged.",
            properties: {
              type: { type: "string", enum: ["email", "wait"] },
              subject: { type: "string" },
              body: { type: "string" },
              delay_days: { type: "number" },
              send_via: { type: "string", enum: ["gmail", "brevo"] },
            },
          },
          new_order: {
            type: "array",
            items: { type: "number" },
            description: "Desired order of step indices (for reorder_steps). E.g. [2,0,1] moves step 2 to the front.",
          },
          steps: {
            type: "array",
            items: {
              type: "object",
              properties: {
                order: { type: "number" },
                type: { type: "string", enum: ["email", "wait"] },
                subject: { type: "string", description: "Email subject line. Use {{first_name}}, {{company}} for merge fields." },
                body: { type: "string", description: "Email body (HTML). Use {{first_name}}, {{company}}, {{title}}, {{industry}} for merge fields." },
                delay_days: { type: "number", description: "Days to wait before sending this step." },
                send_via: { type: "string", enum: ["gmail", "brevo"], description: "Email provider. Default: brevo for campaigns, gmail for personal." },
                attachments: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      storage_path: { type: "string", description: "Supabase Storage path (e.g. 'user-id/lead-magnet-123.pdf')" },
                      name: { type: "string", description: "Display filename" },
                      content_type: { type: "string", description: "MIME type (application/pdf, image/png)" },
                    },
                    required: ["storage_path", "name", "content_type"],
                  },
                  description: "Attachments from Supabase Storage (canvas exports, PDFs, images)",
                },
              },
            },
            description: "Sequence steps (for create). Each email step has subject, body, delay, provider, and optional attachments.",
          },
          lead_ids: { type: "array", items: { type: "string" }, description: "Lead UUIDs to enroll (for enroll)" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "show_sequence_builder",
      description:
        "Show an interactive sequence builder card in the chat UI. Call this when the user wants to create a new email sequence. The card lets them choose sender, goal, steps, timeline, tone, and whether to write the message or have Ultron generate it.",
      parameters: {
        type: "object",
        properties: {
          defaults: {
            type: "object",
            description: "Pre-fill card defaults",
            properties: {
              goal: { type: "string", enum: ["cold_outreach", "follow_up", "nurture", "re_engage"] },
              steps: { type: "number" },
              timeline: { type: "string", enum: ["1_week", "2_weeks", "1_month"] },
              tone: { type: "string", enum: ["professional", "direct", "warm", "casual"] },
            },
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "crm_segments",
      description:
        "Create and manage lead segments — dynamic groups based on filters. Use to organize leads by criteria like score, industry, status, etc.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list", "create", "preview"], description: "Action to perform" },
          name: { type: "string", description: "Segment name (for create)" },
          description: { type: "string", description: "Segment description" },
          match_type: { type: "string", enum: ["all", "any"], description: "Match all or any filter. Default: all" },
          filters: {
            type: "array",
            items: {
              type: "object",
              properties: {
                field: { type: "string", description: "Lead field name (name, email, company, industry, location, score, status, company_size)" },
                operator: { type: "string", enum: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "not_contains", "starts_with", "in", "not_in", "is_null", "is_not_null"] },
                value: { description: "Filter value (string, number, or string array)" },
              },
            },
            description: "Filter conditions",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "crm_workflows",
      description:
        "Create and manage CRM automation workflows — trigger-based rules that auto-update leads, create tasks, send notifications, etc.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list", "create", "activate", "pause"], description: "Action to perform" },
          workflow_id: { type: "string", description: "Workflow UUID (for activate/pause)" },
          name: { type: "string", description: "Workflow name (for create)" },
          trigger: {
            type: "object",
            properties: {
              type: { type: "string", enum: ["lead_created", "lead_score_changed", "lead_status_changed", "deal_stage_changed", "deal_created", "task_due", "email_replied"] },
              conditions: { type: "object", description: "Trigger conditions (e.g. { min_score: 80 })" },
            },
            description: "Workflow trigger (for create)",
          },
          actions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                type: { type: "string", enum: ["update_lead", "update_deal", "create_task", "send_email", "add_tag", "enroll_sequence", "notify", "webhook"] },
                config: { type: "object", description: "Action configuration" },
                order: { type: "number" },
              },
            },
            description: "Actions to execute (for create)",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "crm_deduplicate",
      description:
        "Scan for duplicate leads in the CRM and merge them. Finds leads with matching emails or similar names+companies.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["scan", "merge"], description: "scan to find duplicates, merge to combine them" },
          keep_id: { type: "string", description: "Lead UUID to keep (for merge)" },
          merge_ids: { type: "array", items: { type: "string" }, description: "Lead UUIDs to merge into kept lead (for merge)" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "crm_pipeline_velocity",
      description:
        "Get pipeline velocity metrics — conversion rates between stages, average time in each stage, win rate, average deal cycle, and deal value stats.",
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
      name: "crm_manage_deals",
      description: "Create, list, update, and manage deals in the sales pipeline. Use this to track opportunities from discovery to close.",
      parameters: {
        type: "object" as const,
        properties: {
          action: { type: "string", enum: ["list", "create", "update", "convert_lead"], description: "Action to perform" },
          deal_id: { type: "string", description: "Deal ID (for update)" },
          lead_id: { type: "string", description: "Lead ID to link or convert from" },
          company: { type: "string", description: "Company name" },
          contact_name: { type: "string", description: "Primary contact name" },
          contact_email: { type: "string", description: "Primary contact email" },
          value: { type: "number", description: "Deal value in USD" },
          stage: { type: "string", enum: ["discovery", "proposal", "negotiation", "verbal", "contract", "won", "lost"], description: "Pipeline stage" },
          next_action: { type: "string", description: "Next action item" },
          notes: { type: "string", description: "Deal notes" },
          loss_reason: { type: "string", description: "Reason for loss (when stage=lost)" },
          filter_stage: { type: "string", description: "Filter deals by stage (for list action)" },
        },
        required: ["action"],
      },
    },
  },
  // ── Typed Sandbox Tools ──
  {
    type: "function" as const,
    function: {
      name: "code_task",
      description:
        "Write, run, test, or debug code in a real cloud environment. Creates files, installs packages, executes scripts, runs tests. Use for any programming task that needs actual execution.",
      parameters: {
        type: "object",
        properties: {
          task: { type: "string", description: "Detailed coding task description." },
          language: { type: "string", description: "Primary language (optional hint)." },
        },
        required: ["task"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "research_task",
      description:
        "Web research, document analysis, fact-checking, competitive research. Returns structured findings with citations. Use when deep multi-source research is needed.",
      parameters: {
        type: "object",
        properties: {
          task: { type: "string", description: "Research question or goal." },
          depth: { type: "string", enum: ["quick", "deep"], description: "quick = fast scan, deep = thorough multi-source." },
        },
        required: ["task"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "data_task",
      description:
        "Data analysis, CSV/JSON processing, statistical analysis. Writes and executes analysis scripts in the sandbox.",
      parameters: {
        type: "object",
        properties: {
          task: { type: "string", description: "Analysis goal." },
          data: { type: "string", description: "Inline data or description of what to analyze." },
        },
        required: ["task"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "multi_agent_task",
      description:
        "Complex tasks that benefit from parallel sub-agents. The sandbox orchestrator breaks the goal into sub-tasks and runs them in parallel. Use for large projects.",
      parameters: {
        type: "object",
        properties: {
          task: { type: "string", description: "High-level goal to decompose into sub-agents." },
          max_agents: { type: "number", description: "Max parallel sub-agents (default 3)." },
        },
        required: ["task"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "deploy_task",
      description:
        "Deploy code, manage GitHub repos, push to Vercel, manage infrastructure. Requires deployment credentials.",
      parameters: {
        type: "object",
        properties: {
          task: { type: "string", description: "Deployment goal." },
          github_token: { type: "string", description: "GitHub PAT if needed." },
        },
        required: ["task"],
      },
    },
  },
  // ── Agreement Management ──
  {
    type: "function" as const,
    function: {
      name: "crm_manage_agreements",
      description:
        "Create, list, send, and manage agreements/contracts. Links to deals for full pipeline lifecycle. Use this to send documents for e-signature, check signing status, or create agreements from deal context.",
      parameters: {
        type: "object" as const,
        properties: {
          action: {
            type: "string",
            enum: [
              "list", "create", "send", "status", "create_for_deal",
              "generate", "generate_and_send", "remind", "void",
              "bulk_send", "download",
            ],
            description:
              "Action: list (all agreements), create (new draft), send (send for signing), status (check signing progress), create_for_deal (create linked to a deal), generate (create PDF from content/template + create agreement), generate_and_send (generate + create + send in one step), remind (send reminder to unsigned signers), void (cancel/expire agreement), bulk_send (create agreements for multiple recipients), download (get signed document URL)",
          },
          agreement_id: { type: "string", description: "Agreement ID (for send, status, remind, void, download)" },
          deal_id: { type: "string", description: "Deal ID to link agreement to" },
          title: { type: "string", description: "Agreement title" },
          file_name: { type: "string", description: "File name for the agreement" },
          file_path: { type: "string", description: "Storage path of uploaded PDF" },
          recipients: {
            type: "string",
            description:
              'JSON array of recipients, e.g. [{"name":"John","email":"john@example.com","role":"signer"}]',
          },
          filter_status: { type: "string", description: "Filter by status: draft, pending, completed, expired" },
          content: {
            type: "string",
            description:
              "Full agreement text content for PDF generation (for generate/generate_and_send). Sections separated by double newlines. Section headers in ALL CAPS.",
          },
          template: {
            type: "string",
            enum: ["nda", "consulting", "service", "freelance"],
            description:
              "Built-in template name. If provided, content is generated from this template with variables filled in. Available: nda, consulting, service, freelance.",
          },
          variables: {
            type: "string",
            description:
              'JSON object of template variables: party_a, party_b, company_a, company_b, effective_date, duration, amount, scope, jurisdiction, payment_terms. E.g. {"party_a":"John Doe","company_a":"Acme Inc","amount":"$5,000"}',
          },
          company_name: { type: "string", description: "Company name for PDF branding/footer" },
          void_reason: { type: "string", description: "Reason for voiding (optional, for void action)" },
          notify: { type: "string", enum: ["true", "false"], description: "Whether to notify recipients (for void/remind). Defaults to true." },
        },
        required: ["action"],
      },
    },
  },
  // ── Complex Execution Engine (generic fallback) ──
  {
    type: "function" as const,
    function: {
      name: "complex_execution",
      description:
        "Generic fallback for sandbox execution that doesn't fit code_task / research_task / data_task / deploy_task / multi_agent_task. Run a complex autonomous task in a cloud sandbox with Claude Code CLI. Only use this when none of the specialized tools apply.",
      parameters: {
        type: "object",
        properties: {
          task: {
            type: "string",
            description:
              "Detailed task description for Claude Code to execute in the sandbox. Be specific about what to build, run, or investigate.",
          },
          mcp_servers: {
            type: "string",
            description:
              "Optional JSON string of MCP server configurations. Keys are server names, values are { command, args?, env? } objects. Example: '{\"github\":{\"command\":\"npx\",\"args\":[\"-y\",\"@modelcontextprotocol/server-github\"],\"env\":{\"GITHUB_TOKEN\":\"...\"}}}'",
          },
        },
        required: ["task"],
      },
    },
  },
  // ── Brain Notes ──
  {
    type: "function" as const,
    function: {
      name: "brain_manage_notes",
      description:
        "Create, read, update, delete, and AI-edit personal notes and memories. Use this to help the user manage their saved notes, jot down ideas, or refine existing content with AI assistance.",
      parameters: {
        type: "object" as const,
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "read", "update", "delete", "ai_edit"],
            description:
              "Action to perform: list = recent notes, create = new note, read = get by ID, update = replace content, delete = remove, ai_edit = AI-assisted rewrite.",
          },
          note_id: {
            type: "string",
            description: "Note ID (required for read, update, delete, ai_edit).",
          },
          content: {
            type: "string",
            description: "HTML content for the note (used by create and update).",
          },
          title: {
            type: "string",
            description: "Optional title or summary for the note (used by create).",
          },
          instruction: {
            type: "string",
            description:
              "Editing instruction for ai_edit (e.g. 'make paragraph 2 more concise', 'add a conclusion').",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: 'Optional tags to categorize the note (e.g. ["meeting", "product"]).',
          },
        },
        required: ["action"],
      },
    },
  },
  // ── Outreach Pipeline ──
  {
    type: "function" as const,
    function: {
      name: "outreach_pipeline",
      description:
        "ONLY for customer/prospect outreach — NEVER for investors or fundraising. Manages customer sales campaigns and the intelligence pipeline (SOURCE → FILTER → ENRICH → RESEARCH → SYNTHESIZE → ACTIVATE). Create campaigns with ICP criteria, add leads, run pipeline phases, enrich emails, and view results. Use 'save_linkedin_cookie' to store a user's li_at cookie for LinkedIn email enrichment.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "add_leads", "run", "status", "results", "save_linkedin_cookie", "check_linkedin_cookie"],
            description: "Action to perform. Use 'save_linkedin_cookie' to store the user's LinkedIn li_at cookie for email enrichment. Use 'check_linkedin_cookie' to verify if one is stored.",
          },
          campaign_id: { type: "string", description: "Campaign UUID (for add_leads/run/status/results)" },
          name: { type: "string", description: "Campaign name (for create)" },
          icp_criteria: {
            type: "object",
            description: "Ideal Customer Profile criteria (for create): { industry, employee_range, revenue_range, tech_stack, geo, keywords, exclusions, blocklist_domains }",
          },
          sender_context: { type: "string", description: "Your company pitch / value proposition for outreach generation (for create)" },
          sequence_id: { type: "string", description: "Existing sequence UUID to auto-enroll activated leads (for create)" },
          leads: {
            type: "array",
            items: {
              type: "object",
              properties: {
                company_name: { type: "string" },
                company_url: { type: "string" },
                contact_name: { type: "string" },
                contact_email: { type: "string" },
                contact_title: { type: "string" },
                contact_linkedin: { type: "string" },
              },
            },
            description: "Leads to add to the campaign (for add_leads)",
          },
          phase: {
            type: "string",
            enum: ["all", "filter", "enrich", "research", "synthesize", "activate"],
            description: "Pipeline phase to run (for run). 'all' runs the full pipeline including email enrichment.",
          },
          li_at: { type: "string", description: "LinkedIn li_at session cookie value (for save_linkedin_cookie)" },
        },
        required: ["action"],
      },
    },
  },
  // ── Gemma Delegated Tasks ──
  {
    type: "function" as const,
    function: {
      name: "gemma_repurpose_content",
      description:
        "Repurpose content across platforms using Gemma AI. Feed it a blog post, article, email, or any content and get back platform-optimized variants (tweets, LinkedIn posts, newsletter intros, Instagram captions). Runs in the background via Cloudflare Workers AI — cheap and fast.",
      parameters: {
        type: "object",
        properties: {
          content: {
            type: "string",
            description: "The source content to repurpose (blog post, article, email, notes, etc.)",
          },
          source_type: {
            type: "string",
            enum: ["blog_post", "article", "email", "meeting_notes", "product_update", "case_study", "other"],
            description: "Type of the source content.",
          },
          platforms: {
            type: "array",
            items: { type: "string", enum: ["twitter", "linkedin", "newsletter", "instagram"] },
            description: "Target platforms to generate variants for.",
          },
          save_as_drafts: {
            type: "boolean",
            description: "If true, save generated variants as draft social posts in the CRM. Default: false.",
          },
        },
        required: ["content", "source_type", "platforms"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "gemma_draft_reply",
      description:
        "Draft a reply to an incoming email using Gemma AI. Provide the email to reply to, and optionally a lead ID to pull dossier/CRM context. Gemma analyzes sentiment, buying signals, objections, and generates a tailored reply with alternative tones.",
      parameters: {
        type: "object",
        properties: {
          incoming_email: {
            type: "string",
            description: "The email text that needs a reply.",
          },
          thread_context: {
            type: "string",
            description: "Previous emails in the thread for context (optional).",
          },
          lead_id: {
            type: "string",
            description: "Lead UUID — if provided, pulls dossier and CRM activity for context.",
          },
          sender_context: {
            type: "string",
            description: "Your company pitch/value prop. If omitted, pulls from company profile.",
          },
        },
        required: ["incoming_email"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "gemma_meeting_brief",
      description:
        "Generate a pre-call meeting brief using Gemma AI. Provide a meeting title and attendees, and optionally a lead ID. Gemma produces an executive summary, talking points, questions to ask, landmines to avoid, and suggested next steps — all based on CRM data and lead intelligence.",
      parameters: {
        type: "object",
        properties: {
          meeting_title: {
            type: "string",
            description: "Title or subject of the meeting.",
          },
          attendees: {
            type: "string",
            description: "Comma-separated list of attendee names/companies.",
          },
          lead_id: {
            type: "string",
            description: "Lead UUID — pulls dossier and CRM activity for the brief.",
          },
          company_name: {
            type: "string",
            description: "Company name (used to find lead if lead_id not provided).",
          },
          meeting_date: {
            type: "string",
            description: "Meeting date/time (for context in the brief).",
          },
        },
        required: ["meeting_title", "attendees"],
      },
    },
  },
  // ── Clarification ──
  {
    type: 'function' as const,
    function: {
      name: 'ask_clarification',
      description:
        'Ask the user a clarifying question before taking action. Use this ONLY when you are genuinely uncertain which tool or action the user wants and proceeding incorrectly would waste time or cause side-effects (e.g. you cannot tell if they mean investor outreach vs customer outreach). Provide 2-4 short, mutually-exclusive options. Do NOT use this for open-ended questions — only when a concrete set of options exists.',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'The clarifying question to ask the user.',
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: 'Short option labels (2-5 words each, 2-4 total). The user will click one.',
          },
        },
        required: ['question', 'options'],
      },
    },
  },
  // ── Fundraising & Actor Tools ──
  ...FUNDRAISING_TOOLS,
  // ── Brain File Search ──
  ...BRAIN_FILE_TOOLS,
  // ── Sharing ──
  ...SHARING_TOOLS,
  // ── Email automation (sender groups, history log, pending queue) ──
  ...EMAIL_AUTOMATION_TOOLS,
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
      return `Browsing: ${(args.url as string || "").slice(0, 50)}${args.screenshot ? " (with screenshot)" : ""}`;
    case "browser_action": {
      const acts = (args.actions as Array<{ action: string }>) || [];
      const summary = acts.slice(0, 3).map(a => a.action).join(" → ");
      return `Browser: ${summary}${acts.length > 3 ? ` (+${acts.length - 3} more)` : ""} ${args.start_url ? `on ${(args.start_url as string).slice(0, 40)}` : ""}`;
    }
    case "run_skill": {
      const skillId = (args.skill_id as string) || "unknown";
      const skillRoutes = getSkillRoutes();
      const skillName = skillRoutes.find(s => s.id === skillId)?.name || skillId;
      return `Running skill: ${skillName} — "${(args.objective as string || "").slice(0, 40)}"`;
    }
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
    case "stripe_create_payment_link":
      return `Creating payment link: $${args.amount || ""}`;
    case "stripe_create_invoice":
      return `Creating invoice for ${(args.email as string || "").slice(0, 30)}`;
    case "stripe_create_subscription":
      return `Creating subscription: $${args.amount || ""}/${args.interval || "month"}`;
    case "stripe_revenue_metrics":
      return "Fetching revenue metrics";
    case "hubspot_search_contacts":
      return `Searching HubSpot: "${(args.query as string || "").slice(0, 40)}"`;
    case "hubspot_list_deals":
      return "Fetching HubSpot deals";
    case "hubspot_create_contact":
      return `Creating HubSpot contact: ${(args.email as string || "").slice(0, 40)}`;
    // n8n
    case "n8n_list_workflows":
      return "Listing n8n workflows";
    case "n8n_trigger_workflow":
      return "Triggering n8n workflow";
    case "n8n_manage_workflow":
      return `${args.active ? "Activating" : "Deactivating"} n8n workflow`;
    case "n8n_get_executions":
      return "Fetching n8n executions";
    // Calendly
    case "calendly_list_event_types":
      return "Listing Calendly event types";
    case "calendly_list_events":
      return "Fetching Calendly events";
    case "calendly_get_event_details":
      return "Getting Calendly event details";
    case "calendly_create_link":
      return "Creating Calendly scheduling link";
    case "calendly_cancel_event":
      return "Cancelling Calendly event";
    // Gmail
    case "gmail_send_email":
      return `Sending email to ${(args.to as string || "").slice(0, 30)}`;
    case "gmail_read_emails":
      return args.query ? `Searching Gmail: "${(args.query as string).slice(0, 40)}"` : "Reading recent emails";
    // Brevo
    case "brevo_send_email":
      return `Sending email via Brevo to ${(args.to as string || "").slice(0, 30)}`;
    case "brevo_manage_domain":
      return `${(args.action as string || "Managing")} domain${args.domain ? `: ${args.domain}` : ""}`;
    case "brevo_dns_setup":
      return `${args.action === "auto_setup" ? "Setting up" : "Checking"} DNS for ${(args.domain as string || "").slice(0, 30)}`;
    // Notion
    case "notion_action": {
      const a = args.action as string;
      if (a === "search") return `Searching Notion: "${(args.query as string || "").slice(0, 40)}"`;
      if (a === "create_page") return "Creating Notion page";
      if (a === "update_page") return "Updating Notion page";
      if (a === "append_blocks") return "Adding content to Notion page";
      if (a === "query_database") return "Querying Notion database";
      return `Notion: ${a}`;
    }
    // Composio meta-tools
    case "outlook_action":
      return `Outlook: ${(args.action as string || "").replace(/^OUTLOOK_/, "").toLowerCase()}`;
    case "google_drive_action":
      return `Drive: ${(args.action as string || "").replace(/^GOOGLEDRIVE_/, "").toLowerCase()}`;
    case "google_sheets_action":
      return `Sheets: ${(args.action as string || "").replace(/^GOOGLESHEETS_/, "").toLowerCase()}`;
    case "google_docs_action":
      return `Docs: ${(args.action as string || "").replace(/^GOOGLEDOCS_/, "").toLowerCase()}`;
    case "google_analytics_action":
      return `Analytics: ${(args.action as string || "").replace(/^GOOGLE_ANALYTICS_/, "").toLowerCase()}`;
    case "google_meet_action":
      return `Meet: ${(args.action as string || "").replace(/^GOOGLEMEET_/, "").toLowerCase()}`;
    case "zoom_action":
      return `Zoom: ${(args.action as string || "").replace(/^ZOOM_/, "").toLowerCase()}`;
    case "microsoft_teams_action":
      return `Teams: ${(args.action as string || "").replace(/^MICROSOFT_TEAMS_/, "").toLowerCase()}`;
    case "delegate_subagents": {
      const slot = args.subagent as string | undefined;
      const preview = ((args.task as string) || "").replace(/\s+/g, " ").slice(0, 60);
      if (!slot) return "Subagent · preparing…";
      if (!preview) return `Subagent · ${slot}`;
      return `Subagent · ${slot} · ${preview}`;
    }
    case "generate_carousel": {
      const goal = ((args.goal as string) || "").replace(/\s+/g, " ").slice(0, 60);
      return goal ? `Generating carousel: ${goal}` : "Generating carousel";
    }
    case "generate_hook": {
      const goal = ((args.goal as string) || "").replace(/\s+/g, " ").slice(0, 50);
      return goal ? `Generating hook: ${goal}` : "Generating hook";
    }
    case "generate_caption": {
      const goal = ((args.goal as string) || "").replace(/\s+/g, " ").slice(0, 50);
      return goal ? `Generating caption: ${goal}` : "Generating caption";
    }
    case "list_my_templates":
      return "Fetching your carousel templates";
    // Google Calendar
    case "gcal_list_events":
      return "Checking calendar events";
    case "gcal_create_event":
      return `Creating event: ${(args.summary as string || "").slice(0, 40)}`;
    case "gcal_delete_event":
      return "Deleting calendar event";
    case "search_reddit":
      return `Searching Reddit: "${(args.query as string || "").slice(0, 50)}"`;
    case "get_subreddit_posts":
      return `Browsing r/${(args.subreddit as string || "").slice(0, 30)}`;
    case "get_reddit_comments":
      return "Reading Reddit comments";
    case "scrape_reddit": {
      const sub = (args.subreddit as string || "").slice(0, 30);
      const q = (args.query as string || "").slice(0, 40);
      return q ? `Scraping r/${sub} for "${q}"` : `Scraping r/${sub} (top posts + comments)`;
    }
    case "reddit_submit_post":
      return `Posting to r/${((args.subreddit as string) || "").replace(/^r\//, "").slice(0, 30)}`;
    case "reddit_comment_on_post":
      return "Commenting on Reddit";
    // ── Content Hub ──
    case "content_create_post":
      return `Creating ${(args.status as string) === "scheduled" ? "scheduled" : "draft"} post for ${((args.platforms as string[]) || []).join(", ") || "Content Hub"}`;
    case "content_list_posts": {
      const parts: string[] = [];
      if (args.status) parts.push(args.status as string);
      if (args.platform) parts.push(args.platform as string);
      if (args.search) parts.push(`"${(args.search as string).slice(0, 30)}"`);
      return parts.length > 0 ? `Fetching posts (${parts.join(", ")})` : "Fetching content posts";
    }
    case "content_update_post":
      return `Updating post ${((args.post_id as string) || "").slice(0, 12)}`;
    case "content_delete_post":
      return `Deleting post ${((args.post_id as string) || "").slice(0, 12)}`;
    case "content_get_analytics": {
      const d = (args.days as number) || 30;
      return args.post_id ? "Fetching post analytics" : `Analyzing content performance (${d}d)`;
    }
    case "content_get_calendar":
      return "Loading content calendar";
    case "content_list_accounts":
      return "Checking connected social accounts";
    case "content_create_automation":
      return `Creating automation: "${(args.name as string || "").slice(0, 40)}"`;
    case "content_list_automations":
      return "Fetching automation rules";
    // ── CRM Advanced ──
    case "crm_save_lead": {
      const name_ = (args.name as string) || (args.email as string) || "lead";
      return `Saving lead: ${name_.slice(0, 40)}`;
    }
    case "crm_log_activity": {
      const aType = (args.type as string) || "activity";
      return `Logging ${aType} on lead`;
    }
    case "crm_manage_tasks": {
      const action_ = (args.action as string) || "list";
      return action_ === "list" ? "Fetching deal tasks" : `${action_} deal task`;
    }
    case "show_sequence_builder":
      return "Opening sequence builder";
    case "crm_email_sequences": {
      const action_ = (args.action as string) || "list";
      if (action_ === "enroll") return "Enrolling leads in sequence";
      if (action_ === "list") return "Fetching email sequences";
      if (action_ === "get") return "Fetching sequence details";
      if (action_ === "add_step") return "Adding step to sequence";
      if (action_ === "update_step") return `Updating step ${args.step_order ?? ""}`.trim();
      if (action_ === "remove_step") return `Removing step ${args.step_order ?? ""}`.trim();
      if (action_ === "reorder_steps") return "Reordering sequence steps";
      if (action_ === "mark_replied") return "Marking lead as replied";
      if (action_ === "set_exit_on_reply") return "Updating exit-on-reply setting";
      return `${action_} email sequence`;
    }
    case "crm_segments": {
      const action_ = (args.action as string) || "list";
      return action_ === "list" ? "Fetching segments" : action_ === "preview" ? "Previewing segment" : `${action_} segment`;
    }
    case "crm_workflows": {
      const action_ = (args.action as string) || "list";
      return action_ === "list" ? "Fetching workflows" : `${action_} workflow`;
    }
    case "crm_deduplicate": {
      const action_ = (args.action as string) || "scan";
      return action_ === "merge" ? "Merging duplicate leads" : "Scanning for duplicate leads";
    }
    case "crm_pipeline_velocity":
      return "Calculating pipeline velocity metrics";
    case "crm_manage_deals": {
      const action = args.action as string || "list";
      if (action === "convert_lead") return "Converting lead to deal";
      if (action === "create") return `Creating deal: ${((args.company as string) || "").slice(0, 40)}`;
      if (action === "update") return "Updating deal";
      return "Listing deals";
    }
    case "crm_manage_agreements": {
      const action = args.action as string || "list";
      if (action === "create" || action === "create_for_deal") return "Creating agreement";
      if (action === "generate") return "Generating agreement PDF";
      if (action === "generate_and_send") return "Generating & sending agreement";
      if (action === "send") return "Sending agreement for signing";
      if (action === "status") return "Checking agreement status";
      if (action === "remind") return "Sending signing reminder";
      if (action === "void") return "Voiding agreement";
      if (action === "bulk_send") return "Creating bulk agreements";
      if (action === "download") return "Getting agreement document";
      return "Listing agreements";
    }
    case "code_task":
      return `Coding: "${((args.task as string) || "").slice(0, 50)}..."`;
    case "research_task":
      return `Researching: "${((args.task as string) || "").slice(0, 50)}..."`;
    case "data_task":
      return `Analyzing data: "${((args.task as string) || "").slice(0, 50)}..."`;
    case "multi_agent_task":
      return `Running parallel agents: "${((args.task as string) || "").slice(0, 50)}..."`;
    case "deploy_task":
      return `Deploying: "${((args.task as string) || "").slice(0, 50)}..."`;
    case "complex_execution":
      return `Running in sandbox: "${((args.task as string) || "").slice(0, 50)}..."`;
    case "brain_manage_notes": {
      const action_ = (args.action as string) || "list";
      switch (action_) {
        case "list":
          return "Fetching recent notes";
        case "create":
          return `Creating note${args.title ? `: "${(args.title as string).slice(0, 40)}"` : ""}`;
        case "read":
          return `Reading note ${(args.note_id as string || "").slice(0, 12)}`;
        case "update":
          return `Updating note ${(args.note_id as string || "").slice(0, 12)}`;
        case "delete":
          return `Deleting note ${(args.note_id as string || "").slice(0, 12)}`;
        case "ai_edit":
          return `AI editing note: "${(args.instruction as string || "").slice(0, 40)}"`;
        default:
          return "Managing notes";
      }
    }
    case "brain_search_files":
      return `Searching files: "${((args.query as string) || "").slice(0, 50)}"`;
    case "brain_list_files":
      return "Listing uploaded files";
    case "brain_reprocess_file":
      return `Reprocessing file: ${(args.file_name as string) || (args.id as string) || ""}`;
    case "share_create":
      return `Creating share link for ${(args.resource_type as string) || "resource"}`;
    case "share_list":
      return "Listing shared links";
    case "share_revoke":
      return "Revoking share link";
    case "share_stats":
      return "Fetching share analytics";
    case "email_groups_manage": {
      const a = (args.action as string) || "list";
      if (a === "list") return "Listing sender groups";
      if (a === "create") return `Creating sender group "${(args.name as string) || ""}"`;
      if (a === "add_sender") return `Adding sender to group`;
      if (a === "remove_sender") return "Removing sender from group";
      if (a === "delete_group") return "Deleting sender group";
      if (a === "test_sender") return `Testing sender "${(args.from as string) || ""}"`;
      return "Managing sender groups";
    }
    case "email_automation_history":
      return "Reviewing automation history";
    case "email_pending_actions": {
      const a = (args.action as string) || "list";
      if (a === "list") return "Listing pending email actions";
      if (a === "approve") return "Approving pending action";
      if (a === "cancel") return "Cancelling pending action";
      return "Managing pending actions";
    }
    case "outreach_pipeline": {
      const a = (args.action as string) || "list";
      if (a === "create") return "Creating outreach campaign";
      if (a === "add_leads") return "Adding leads to campaign";
      if (a === "run") return "Running pipeline";
      if (a === "status") return "Checking campaign status";
      if (a === "results") return "Fetching pipeline results";
      return "Listing outreach campaigns";
    }
    case "gemma_repurpose_content":
      return `Repurposing content for ${((args.platforms as string[]) || []).join(", ") || "multiple platforms"}`;
    case "gemma_draft_reply":
      return "Drafting email reply with Gemma";
    case "gemma_meeting_brief":
      return `Preparing meeting brief: ${(args.meeting_title as string || "").slice(0, 40)}`;
    case "fundraising_outreach": {
      const a = (args.action as string) || "start";
      if (a === "start") return "Starting fundraising pipeline";
      if (a === "status") return "Checking fundraising job status";
      return "Fundraising outreach";
    }
    case "linkedin_prospector":
      return `Prospecting LinkedIn: "${(args.search_query as string || "").slice(0, 50)}"`;
    case "twitter_angel_scraper":
      return `Scraping Twitter angels: "${(args.search_query as string || "").slice(0, 50)}"`;
    case "email_finder":
      return `Finding emails for ${((args.linkedin_urls as unknown[]) || []).length} profiles`;
    case "check_fundraising_job":
      return `Checking fundraising job status...`;
    case "ask_clarification":
      return `Asking: "${(args.question as string || "").slice(0, 60)}"`;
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
  const layer = (args.layer as string) || undefined;
  // If a layer filter is specified, pass it as a tag filter
  const tags = layer ? [layer] : undefined;

  try {
    const memories = await searchMemories(query, {
      limit,
      agent,
      tags,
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

    // Safe recursive descent parser (no eval/Function)
    const { safeCalculate } = await import("@/lib/security");
    return safeCalculate(expression);
  } catch (err) {
    return `Calculation error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ─── Content Hub executors ───────────────────────────────────────────────────

async function contentCreatePost(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const plainText = (args.plain_text as string) || "";
  if (!plainText.trim()) return "Error: plain_text is required.";

  const platforms = (args.platforms as string[]) || [];
  const status = (args.status as string) || "draft";
  const scheduledAt = (args.scheduled_at as string) || null;
  const tags = (args.tags as string[]) || [];
  const mediaUrls = (args.media_urls as string[]) || [];

  if (status === "scheduled" && !scheduledAt) {
    return "Error: scheduled_at is required when status is 'scheduled'.";
  }

  const { data, error } = await ctx.supabase
    .from("social_posts")
    .insert({
      user_id: ctx.userId,
      plain_text: plainText,
      platforms,
      status,
      scheduled_at: scheduledAt,
      tags,
      media_urls: mediaUrls,
      body: {},
      platform_variants: {},
      metadata: { source: "chat" },
    })
    .select()
    .single();

  if (error) {
    console.error("[contentCreatePost]", error.message);
    return `Error creating post: ${error.message}`;
  }

  // Build a rich marker for the chat UI to render as a wizard card
  const wizardData = {
    id: data.id,
    plain_text: plainText,
    platforms,
    status: data.status,
    scheduled_at: scheduledAt,
    tags,
    media_urls: mediaUrls,
    created_at: data.created_at,
  };
  const marker = `__POST_WIZARD__${Buffer.from(JSON.stringify(wizardData)).toString("base64")}`;

  const lines = [
    `Post created successfully.`,
    `ID: ${data.id}`,
    `Status: ${data.status}`,
    `Platforms: ${platforms.length > 0 ? platforms.join(", ") : "none (draft)"}`,
    scheduledAt ? `Scheduled for: ${new Date(scheduledAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : null,
    tags.length > 0 ? `Tags: ${tags.join(", ")}` : null,
    `Text: "${plainText.slice(0, 100)}${plainText.length > 100 ? "..." : ""}"`,
    `${marker}`,
  ].filter(Boolean);

  return lines.join("\n");
}

async function contentListPosts(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const limit = Math.min((args.limit as number) || 20, 50);

  let query = ctx.supabase
    .from("social_posts")
    .select("id, plain_text, title, platforms, status, scheduled_at, published_at, tags, media_urls, created_at, updated_at")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (args.status) query = query.eq("status", args.status as string);
  if (args.platform) query = query.contains("platforms", [args.platform as string]);
  if (args.search) query = query.ilike("plain_text", `%${args.search}%`);
  if (args.days) {
    const cutoff = new Date(Date.now() - (args.days as number) * 24 * 60 * 60 * 1000).toISOString();
    query = query.gte("created_at", cutoff);
  }

  const { data, error } = await query;
  if (error) {
    console.error("[contentListPosts]", error.message);
    return `Error fetching posts: ${error.message}`;
  }
  if (!data || data.length === 0) {
    return "No posts found matching the criteria.";
  }

  const statusCounts: Record<string, number> = {};
  data.forEach((p) => { statusCounts[p.status] = (statusCounts[p.status] || 0) + 1; });
  const summary = Object.entries(statusCounts).map(([s, c]) => `${c} ${s}`).join(", ");

  return `Found ${data.length} posts (${summary}):\n\n` + data.map((p, i) => {
    const parts = [
      `${i + 1}. [${p.status.toUpperCase()}] "${(p.plain_text || p.title || "Untitled").slice(0, 80)}"`,
      `   ID: ${p.id}`,
      p.platforms?.length > 0 ? `   Platforms: ${p.platforms.join(", ")}` : null,
      p.scheduled_at ? `   Scheduled: ${new Date(p.scheduled_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : null,
      p.published_at ? `   Published: ${new Date(p.published_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : null,
      p.tags?.length > 0 ? `   Tags: ${p.tags.join(", ")}` : null,
      p.media_urls?.length > 0 ? `   Media: ${p.media_urls.length} file(s)` : null,
    ].filter(Boolean);
    return parts.join("\n");
  }).join("\n\n");
}

async function contentUpdatePost(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const postId = args.post_id as string;
  if (!postId) return "Error: post_id is required.";

  // Build updates object — only include provided fields
  const updates: Record<string, unknown> = {};
  if (args.plain_text !== undefined) updates.plain_text = args.plain_text;
  if (args.platforms !== undefined) updates.platforms = args.platforms;
  if (args.status !== undefined) updates.status = args.status;
  if (args.scheduled_at !== undefined) updates.scheduled_at = args.scheduled_at;
  if (args.tags !== undefined) updates.tags = args.tags;

  if (Object.keys(updates).length === 0) {
    return "No updates provided. Specify at least one field to change.";
  }

  const { data, error } = await ctx.supabase
    .from("social_posts")
    .update(updates)
    .eq("id", postId)
    .eq("user_id", ctx.userId)
    .select()
    .single();

  if (error) {
    console.error("[contentUpdatePost]", error.message);
    return `Error updating post: ${error.message}`;
  }

  return `Post updated successfully.\nID: ${data.id}\nStatus: ${data.status}\nPlatforms: ${(data.platforms || []).join(", ") || "none"}\nText: "${(data.plain_text || "").slice(0, 100)}"`;
}

async function contentDeletePost(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const postId = args.post_id as string;
  if (!postId) return "Error: post_id is required.";

  const { error } = await ctx.supabase
    .from("social_posts")
    .delete()
    .eq("id", postId)
    .eq("user_id", ctx.userId);

  if (error) {
    console.error("[contentDeletePost]", error.message);
    return `Error deleting post: ${error.message}`;
  }
  return `Post ${postId} deleted successfully.`;
}

async function contentGetAnalytics(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const days = Math.min((args.days as number) || 30, 90);
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  let query = ctx.supabase
    .from("post_analytics")
    .select("post_id, platform, impressions, reach, likes, comments, shares, clicks, engagement_rate, measured_at")
    .eq("user_id", ctx.userId)
    .gte("measured_at", cutoff);

  if (args.platform) query = query.eq("platform", args.platform as string);
  if (args.post_id) query = query.eq("post_id", args.post_id as string);

  const { data: analytics, error } = await query;
  if (error) {
    console.error("[contentGetAnalytics]", error.message);
    return `Error fetching analytics: ${error.message}`;
  }
  if (!analytics || analytics.length === 0) {
    return `No analytics data found for the last ${days} days.`;
  }

  // Aggregate totals
  const totals = analytics.reduce(
    (acc, a) => ({
      impressions: acc.impressions + (a.impressions || 0),
      reach: acc.reach + (a.reach || 0),
      likes: acc.likes + (a.likes || 0),
      comments: acc.comments + (a.comments || 0),
      shares: acc.shares + (a.shares || 0),
      clicks: acc.clicks + (a.clicks || 0),
    }),
    { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0, clicks: 0 }
  );

  const avgEngagement = analytics.length > 0
    ? analytics.reduce((s, a) => s + (a.engagement_rate || 0), 0) / analytics.length
    : 0;

  // Platform breakdown
  const byPlatform = new Map<string, { impressions: number; likes: number; posts: number }>();
  analytics.forEach((a) => {
    const existing = byPlatform.get(a.platform) || { impressions: 0, likes: 0, posts: 0 };
    existing.impressions += a.impressions || 0;
    existing.likes += a.likes || 0;
    existing.posts += 1;
    byPlatform.set(a.platform, existing);
  });

  // Top posts by engagement score
  const postScores = new Map<string, number>();
  analytics.forEach((a) => {
    const score = (a.likes || 0) + (a.comments || 0) * 2 + (a.shares || 0) * 3 + (a.clicks || 0);
    postScores.set(a.post_id, (postScores.get(a.post_id) || 0) + score);
  });
  const topPostIds = Array.from(postScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const sections = [
    `Content Analytics — Last ${days} days`,
    ``,
    `Overall:`,
    `  Impressions: ${totals.impressions.toLocaleString()}`,
    `  Reach: ${totals.reach.toLocaleString()}`,
    `  Likes: ${totals.likes.toLocaleString()}`,
    `  Comments: ${totals.comments.toLocaleString()}`,
    `  Shares: ${totals.shares.toLocaleString()}`,
    `  Clicks: ${totals.clicks.toLocaleString()}`,
    `  Avg Engagement Rate: ${(avgEngagement * 100).toFixed(2)}%`,
    ``,
    `By Platform:`,
    ...Array.from(byPlatform.entries()).map(([p, d]) =>
      `  ${p}: ${d.impressions.toLocaleString()} impressions, ${d.likes.toLocaleString()} likes (${d.posts} data points)`
    ),
  ];

  if (topPostIds.length > 0) {
    sections.push(``, `Top Posts (by engagement score):`);
    topPostIds.forEach(([pid, score], i) => {
      sections.push(`  ${i + 1}. Post ${pid.slice(0, 12)}... — score: ${score}`);
    });
  }

  return sections.join("\n");
}

async function contentGetCalendar(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const daysAhead = Math.min((args.days_ahead as number) || 14, 60);
  const daysBack = Math.min((args.days_back as number) || 7, 30);

  const from = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
  const to = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();

  let query = ctx.supabase
    .from("social_posts")
    .select("id, plain_text, title, platforms, status, scheduled_at, published_at, tags, created_at")
    .eq("user_id", ctx.userId)
    .in("status", ["scheduled", "publishing", "published", "failed"])
    .gte("scheduled_at", from)
    .lte("scheduled_at", to)
    .order("scheduled_at", { ascending: true });

  if (args.platform) query = query.contains("platforms", [args.platform as string]);

  const { data, error } = await query;
  if (error) {
    console.error("[contentGetCalendar]", error.message);
    return `Error fetching calendar: ${error.message}`;
  }
  if (!data || data.length === 0) {
    return `No scheduled content found between ${new Date(from).toLocaleDateString()} and ${new Date(to).toLocaleDateString()}.`;
  }

  // Group by date
  const groups = new Map<string, typeof data>();
  data.forEach((p) => {
    const date = new Date(p.scheduled_at!).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    const existing = groups.get(date) || [];
    existing.push(p);
    groups.set(date, existing);
  });

  const lines = [`Content Calendar (${new Date(from).toLocaleDateString()} → ${new Date(to).toLocaleDateString()})`, ``];

  Array.from(groups.entries()).forEach(([date, posts]) => {
    lines.push(`${date}:`);
    posts.forEach((p) => {
      const time = new Date(p.scheduled_at!).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
      lines.push(`  ${time} [${p.status}] "${(p.plain_text || p.title || "Untitled").slice(0, 60)}" → ${(p.platforms || []).join(", ") || "no platform"}`);
    });
    lines.push(``);
  });

  return lines.join("\n");
}

async function contentListAccounts(
  ctx: ToolContext
): Promise<string> {
  const { data, error } = await ctx.supabase
    .from("social_accounts")
    .select("id, provider, username, display_name, status, last_synced_at, created_at")
    .eq("user_id", ctx.userId)
    .order("provider", { ascending: true });

  if (error) {
    console.error("[contentListAccounts]", error.message);
    return `Error fetching accounts: ${error.message}`;
  }
  if (!data || data.length === 0) {
    return "No social media accounts connected. The user needs to connect accounts in the Content Hub settings.";
  }

  const active = data.filter((a) => a.status === "active").length;

  return `Connected social accounts (${active} active, ${data.length} total):\n\n` + data.map((a, i) => {
    const parts = [
      `${i + 1}. ${a.provider.toUpperCase()} — ${a.display_name || a.username || "Unknown"}`,
      `   Status: ${a.status}`,
      a.username ? `   Username: @${a.username}` : null,
      a.last_synced_at ? `   Last synced: ${new Date(a.last_synced_at).toLocaleDateString()}` : null,
    ].filter(Boolean);
    return parts.join("\n");
  }).join("\n\n");
}

async function contentCreateAutomation(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const name = (args.name as string) || "";
  if (!name.trim()) return "Error: name is required.";

  const { data, error } = await ctx.supabase
    .from("automation_rules")
    .insert({
      user_id: ctx.userId,
      name,
      description: (args.description as string) || null,
      trigger_type: (args.trigger_type as string) || "post_published",
      trigger_config: (args.trigger_config as Record<string, unknown>) || {},
      action_type: (args.action_type as string) || "notify",
      action_config: (args.action_config as Record<string, unknown>) || {},
      platforms: (args.platforms as string[]) || [],
      is_active: true,
    })
    .select()
    .single();

  if (error) {
    console.error("[contentCreateAutomation]", error.message);
    return `Error creating automation: ${error.message}`;
  }

  return `Automation rule created successfully.\nID: ${data.id}\nName: ${data.name}\nTrigger: ${data.trigger_type}\nAction: ${data.action_type}\nPlatforms: ${(data.platforms || []).join(", ") || "all"}\nStatus: active`;
}

async function contentListAutomations(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  let query = ctx.supabase
    .from("automation_rules")
    .select("id, name, description, trigger_type, action_type, platforms, is_active, trigger_count, last_triggered_at, created_at")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false });

  if (args.active_only) query = query.eq("is_active", true);

  const { data, error } = await query;
  if (error) {
    console.error("[contentListAutomations]", error.message);
    return `Error fetching automations: ${error.message}`;
  }
  if (!data || data.length === 0) {
    return "No automation rules found. Create one to automate content workflows.";
  }

  const active = data.filter((r) => r.is_active).length;

  return `Found ${data.length} automation rules (${active} active):\n\n` + data.map((r, i) => {
    const parts = [
      `${i + 1}. ${r.is_active ? "🟢" : "⚪"} ${r.name}`,
      r.description ? `   ${r.description}` : null,
      `   Trigger: ${r.trigger_type} → Action: ${r.action_type}`,
      r.platforms?.length > 0 ? `   Platforms: ${r.platforms.join(", ")}` : `   Platforms: all`,
      `   Triggered ${r.trigger_count || 0} time(s)`,
      r.last_triggered_at ? `   Last triggered: ${new Date(r.last_triggered_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : null,
      `   ID: ${r.id}`,
    ].filter(Boolean);
    return parts.join("\n");
  }).join("\n\n");
}

// ─── Main executor ───────────────────────────────────────────────────────────

/**
 * Execute a tool call and return the result string.
 * Tools that need DB access use the ToolContext.
 */
/** Side-channel data returned alongside tool results */
export interface ToolSideChannel {
  builderContent?: { title: string; code: string };
  /** Token usage from skill engine calls (for billing) */
  skillTokenUsage?: { inputTokens: number; outputTokens: number; model: string };
}

/** Full result from executeTool — includes side-channel for parallel-safe execution */
export interface ToolExecResult {
  result: string;
  sideChannel: ToolSideChannel;
}

/** @deprecated Use executeToolFull for parallel-safe execution */
export function consumeToolSideChannel(): ToolSideChannel {
  return {};
}

/**
 * Execute a tool and return result + side-channel data.
 * Parallel-safe — no global state.
 * @param onSkillProgress - Optional callback forwarded to run_skill for SSE streaming
 */
export async function executeToolFull(
  name: string,
  args: Record<string, unknown>,
  ctx?: ToolContext,
  onSkillProgress?: SkillProgressCallback
): Promise<ToolExecResult> {
  const sideChannel: ToolSideChannel = {};
  const result = await _executeTool(name, args, ctx, sideChannel, onSkillProgress);
  return { result, sideChannel };
}

/** Legacy wrapper — returns only the result string */
export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx?: ToolContext
): Promise<string> {
  const { result } = await executeToolFull(name, args, ctx);
  return result;
}

async function _executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext | undefined,
  _sideChannel: ToolSideChannel,
  _onSkillProgress?: SkillProgressCallback
): Promise<string> {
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
    case "browser_action": {
      return browserActionTool(args);
    }
    // ── Skill execution (sub-agent) ──
    case "run_skill": {
      return runSkillTool(args, ctx, _onSkillProgress, _sideChannel);
    }
    // ── Mission orchestration (legacy) ──
    case "run_mission": {
      return runMissionTool(args);
    }
    // ── Visual deck/carousel/infographic generation ──
    case "generate_deck": {
      return generateDeckTool(args, _sideChannel);
    }
    // ── Reddit research ──
    case "search_reddit": {
      if (ctx && await hasRedditComposio(ctx)) return redditSearchViaComposio(ctx, args);
      const { searchReddit } = await import("@/lib/reddit");
      return searchReddit((args.query as string) || "", {
        subreddit: args.subreddit as string | undefined,
        sort: args.sort as "relevance" | "hot" | "top" | "new" | "comments" | undefined,
        time: args.time as "hour" | "day" | "week" | "month" | "year" | "all" | undefined,
        limit: (args.limit as number) || 10,
      });
    }
    case "get_subreddit_posts": {
      if (ctx && await hasRedditComposio(ctx)) return redditSubredditPostsViaComposio(ctx, args);
      const { getSubredditPosts } = await import("@/lib/reddit");
      return getSubredditPosts((args.subreddit as string) || "", {
        sort: args.sort as "hot" | "top" | "new" | "rising" | undefined,
        time: args.time as "hour" | "day" | "week" | "month" | "year" | "all" | undefined,
        limit: (args.limit as number) || 10,
      });
    }
    case "get_reddit_comments": {
      if (ctx && await hasRedditComposio(ctx)) return redditCommentsViaComposio(ctx, args);
      const { getPostComments } = await import("@/lib/reddit");
      return getPostComments(
        (args.permalink as string) || "",
        (args.limit as number) || 15
      );
    }
    case "reddit_submit_post": {
      if (!ctx) return "Internal error: no database context.";
      return redditSubmitPost(ctx, args);
    }
    case "reddit_comment_on_post": {
      if (!ctx) return "Internal error: no database context.";
      return redditCommentOnPost(ctx, args);
    }
    case "scrape_reddit": {
      if (ctx && await hasRedditComposio(ctx)) return redditScrapeViaComposio(ctx, args);
      const { scrapeReddit } = await import("@/lib/reddit");
      return scrapeReddit({
        subreddit: (args.subreddit as string) || "",
        query: args.query as string | undefined,
        sort: args.sort as "hot" | "top" | "new" | "rising" | undefined,
        time: args.time as "day" | "week" | "month" | "year" | undefined,
        limit: (args.limit as number) || 10,
        commentsPerPost: typeof args.comments_per_post === "number" ? (args.comments_per_post as number) : 3,
      });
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
    case "stripe_create_payment_link": {
      if (!ctx) return "Internal error: no database context.";
      return stripeCreatePaymentLink(ctx, args);
    }
    case "stripe_create_invoice": {
      if (!ctx) return "Internal error: no database context.";
      return stripeCreateInvoice(ctx, args);
    }
    case "stripe_create_subscription": {
      if (!ctx) return "Internal error: no database context.";
      return stripeCreateSubscription(ctx, args);
    }
    case "stripe_revenue_metrics": {
      if (!ctx) return "Internal error: no database context.";
      return stripeRevenueMetrics(ctx);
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
    // ── n8n ──
    case "n8n_list_workflows": {
      if (!ctx) return "Internal error: no database context.";
      return n8nTool(ctx, "list_workflows", args);
    }
    case "n8n_trigger_workflow": {
      if (!ctx) return "Internal error: no database context.";
      return n8nTool(ctx, "trigger", args);
    }
    case "n8n_manage_workflow": {
      if (!ctx) return "Internal error: no database context.";
      return n8nTool(ctx, args.active ? "activate_workflow" : "deactivate_workflow", args);
    }
    case "n8n_get_executions": {
      if (!ctx) return "Internal error: no database context.";
      return n8nTool(ctx, "list_executions", args);
    }
    // ── Calendly ──
    case "calendly_list_event_types": {
      if (!ctx) return "Internal error: no database context.";
      return calendlyTool(ctx, "list_event_types", args);
    }
    case "calendly_list_events": {
      if (!ctx) return "Internal error: no database context.";
      return calendlyTool(ctx, "list_events", args);
    }
    case "calendly_get_event_details": {
      if (!ctx) return "Internal error: no database context.";
      return calendlyTool(ctx, "get_event_details", args);
    }
    case "calendly_create_link": {
      if (!ctx) return "Internal error: no database context.";
      return calendlyTool(ctx, "create_scheduling_link", args);
    }
    case "calendly_cancel_event": {
      if (!ctx) return "Internal error: no database context.";
      return calendlyTool(ctx, "cancel_event", args);
    }
    // ── Gmail ──
    case "gmail_send_email": {
      if (!ctx) return "Internal error: no database context.";
      return gmailTool(ctx, "send", args);
    }
    case "gmail_read_emails": {
      if (!ctx) return "Internal error: no database context.";
      return gmailTool(ctx, "read", args);
    }
    // ── Brevo ──
    case "brevo_send_email": {
      if (!ctx) return "Internal error: no database context.";
      return brevoSendTool(ctx, args);
    }
    case "brevo_manage_domain": {
      if (!ctx) return "Internal error: no database context.";
      return brevoDomainTool(ctx, args);
    }
    case "brevo_dns_setup": {
      if (!ctx) return "Internal error: no database context.";
      return brevoDnsTool(ctx, args);
    }
    // ── Notion ──
    case "notion_action": {
      if (!ctx) return "Internal error: no database context.";
      const backend = await getIntegrationBackend(ctx, "notion");
      if (backend === "composio") {
        return composioMetaDispatch(ctx, "notion", "NOTION_", args);
      }
      return notionTool(ctx, args);
    }
    // ── Composio meta-tools (one dispatcher per Batch-3 toolkit) ──
    case "outlook_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "outlook", "OUTLOOK_", args);
    }
    case "google_drive_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "google_drive", "GOOGLEDRIVE_", args);
    }
    case "google_sheets_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "google_sheets", "GOOGLESHEETS_", args);
    }
    case "google_docs_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "google_docs", "GOOGLEDOCS_", args);
    }
    case "google_analytics_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "google_analytics", "GOOGLE_ANALYTICS_", args);
    }
    case "google_meet_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "google_meet", "GOOGLEMEET_", args);
    }
    case "zoom_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "zoom", "ZOOM_", args);
    }
    case "microsoft_teams_action": {
      if (!ctx) return "Internal error: no database context.";
      return composioMetaDispatch(ctx, "microsoft_teams", "MICROSOFT_TEAMS_", args);
    }
    case "delegate_subagents": {
      const { callSubagent } = await import("@/lib/cloudflare-ai");
      const slot = (args.subagent as string) as "coder" | "fast" | "json" | "reasoning";
      const task = (args.task as string) || "";
      if (!task) return "delegate_subagents: 'task' is required.";
      if (!["coder", "fast", "json", "reasoning"].includes(slot)) {
        return `delegate_subagents: invalid subagent '${slot}'. Choose coder | fast | json | reasoning.`;
      }
      const result = await callSubagent({ slot, task });
      if (!result.ok) return `Subagent (${slot}) failed: ${result.error || "unknown"}`;
      return result.output || "";
    }
    // ── Marketing Swarm capabilities ──
    case "generate_carousel": {
      const { generateCarousel } = await import("@/lib/marketing-swarm");
      const goal = (args.goal as string) || "";
      if (!goal) return "generate_carousel: 'goal' is required.";
      const res = await generateCarousel({
        goal,
        research: args.research as string | undefined,
        slides: args.slides as number | undefined,
        format: args.format as never,
        recipeHint: args.recipe_hint as string | undefined,
        surfaceHint: args.surface_hint as string | undefined,
        accentHint: args.accent_hint as string | undefined,
        fontHint: args.font_hint as string | undefined,
        render: { format: "carousel", include_pdf: Boolean(args.include_pdf) },
        userId: ctx?.userId,
      });
      if (!res.ok || !res.artifact) {
        return `Carousel generation failed: ${res.error || "unknown error"}`;
      }
      // Best-effort: persist to brain_artifacts so it appears in the Brain panel immediately.
      // Failure here is non-fatal — the inline render still works from the swarm payload.
      try {
        if (ctx?.supabase && ctx?.userId) {
          await ctx.supabase.from("brain_artifacts").upsert({
            id: res.artifact.id,
            user_id: ctx.userId,
            kind: res.artifact.kind,
            title: res.artifact.title,
            hook: res.artifact.hook,
            caption: res.artifact.caption,
            slide_count: res.artifact.slide_count,
            thumbnail_url: res.artifact.thumbnail_url,
            preview_url: res.artifact.preview_url,
            swarm_format_id: res.artifact.format_id,
            swarm_format_version: res.artifact.format_version,
            swarm_r2_prefix: res.artifact.r2_prefix,
            payload: res.artifact,
            status: "ready",
            updated_at: new Date().toISOString(),
          }, { onConflict: "id" });
        }
      } catch (err) {
        console.error("[generate_carousel] brain_artifacts persist failed:", err);
      }
      // Return ONLY the JSON block the model needs to echo back; the model should wrap it in
      // a ```json ... ``` fence of type swarm_carousel so ClaudeCodeMessage renders it inline.
      return `Carousel ready. Emit this EXACT block in your reply so Ultron renders it inline:\n\n\`\`\`json\n${JSON.stringify({ type: "swarm_carousel", data: res.artifact }, null, 2)}\n\`\`\``;
    }
    case "generate_hook": {
      const { generateHook } = await import("@/lib/marketing-swarm");
      const goal = (args.goal as string) || "";
      if (!goal) return "generate_hook: 'goal' is required.";
      const res = await generateHook({
        goal,
        category: args.category as string | undefined,
        tags: args.tags as string[] | undefined,
        userId: ctx?.userId,
      });
      if (!res.ok || !res.hook) return `Hook generation failed: ${res.error || "no candidates"}`;
      return `HOOK: ${res.hook}\n(template_id: ${res.template_id}, category: ${res.category})`;
    }
    case "generate_caption": {
      const { generateCaption } = await import("@/lib/marketing-swarm");
      const goal = (args.goal as string) || "";
      if (!goal) return "generate_caption: 'goal' is required.";
      const res = await generateCaption({
        goal,
        tone: args.tone as string | undefined,
        lengthTarget: args.length_target as never,
        tags: args.tags as string[] | undefined,
        render: true,
        userId: ctx?.userId,
      });
      if (!res.ok || !res.caption) return `Caption generation failed: ${res.error || "no candidates"}`;
      return res.caption;
    }
    case "list_my_templates": {
      const { listFormats } = await import("@/lib/marketing-swarm");
      const res = await listFormats({
        userId: ctx?.userId,
        jtbd: args.jtbd as string | undefined,
        recipe: args.recipe as string | undefined,
        tags: args.tags as string[] | undefined,
        limit: args.limit as number | undefined,
      });
      if (!res.ok) return `list_my_templates failed: ${res.error || "unknown"}`;
      if (res.formats.length === 0) return "No templates match those filters.";
      return res.formats
        .map((f) => `• ${f.id} (v${f.version}) — ${f.name} [${f.job_to_be_done}/${f.recipe_id}, ${f.length_slides} slides, source=${f.source}]`)
        .join("\n");
    }
    // ── Google Calendar ──
    case "gcal_list_events": {
      if (!ctx) return "Internal error: no database context.";
      return gcalTool(ctx, "list", args);
    }
    case "gcal_create_event": {
      if (!ctx) return "Internal error: no database context.";
      return gcalTool(ctx, "create", args);
    }
    case "gcal_delete_event": {
      if (!ctx) return "Internal error: no database context.";
      return gcalTool(ctx, "delete", args);
    }
    // ── Content Hub ──
    case "content_create_post": {
      if (!ctx) return "Internal error: no database context.";
      return contentCreatePost(ctx, args);
    }
    case "content_list_posts": {
      if (!ctx) return "Internal error: no database context.";
      return contentListPosts(ctx, args);
    }
    case "content_update_post": {
      if (!ctx) return "Internal error: no database context.";
      return contentUpdatePost(ctx, args);
    }
    case "content_delete_post": {
      if (!ctx) return "Internal error: no database context.";
      return contentDeletePost(ctx, args);
    }
    case "content_get_analytics": {
      if (!ctx) return "Internal error: no database context.";
      return contentGetAnalytics(ctx, args);
    }
    case "content_get_calendar": {
      if (!ctx) return "Internal error: no database context.";
      return contentGetCalendar(ctx, args);
    }
    case "content_list_accounts": {
      if (!ctx) return "Internal error: no database context.";
      return contentListAccounts(ctx);
    }
    case "content_create_automation": {
      if (!ctx) return "Internal error: no database context.";
      return contentCreateAutomation(ctx, args);
    }
    case "content_list_automations": {
      if (!ctx) return "Internal error: no database context.";
      return contentListAutomations(ctx, args);
    }
    // ── CRM Advanced ──
    case "crm_save_lead": {
      if (!ctx) return "Internal error: no database context.";
      return crmSaveLead(ctx, args);
    }
    case "crm_log_activity": {
      if (!ctx) return "Internal error: no database context.";
      return crmLogActivity(ctx, args);
    }
    case "crm_manage_tasks": {
      if (!ctx) return "Internal error: no database context.";
      return crmManageTasks(ctx, args);
    }
    case "show_sequence_builder": {
      if (!ctx) return "Internal error: no database context.";
      return showSequenceBuilder(ctx, args);
    }
    case "crm_email_sequences": {
      if (!ctx) return "Internal error: no database context.";
      return crmEmailSequences(ctx, args);
    }
    case "crm_segments": {
      if (!ctx) return "Internal error: no database context.";
      return crmSegments(ctx, args);
    }
    case "crm_workflows": {
      if (!ctx) return "Internal error: no database context.";
      return crmWorkflows(ctx, args);
    }
    case "crm_deduplicate": {
      if (!ctx) return "Internal error: no database context.";
      return crmDeduplicate(ctx, args);
    }
    case "crm_pipeline_velocity": {
      if (!ctx) return "Internal error: no database context.";
      return crmPipelineVelocity(ctx, args);
    }
    case "crm_manage_deals": {
      if (!ctx) return "Internal error: no database context.";
      return crmManageDeals(ctx, args);
    }
    case "crm_manage_agreements": {
      if (!ctx) return "Internal error: no database context.";
      return crmManageAgreements(ctx, args);
    }
    case "code_task":
    case "research_task":
    case "data_task":
    case "multi_agent_task":
    case "deploy_task":
    case "complex_execution": {
      const task = (args.task as string) || "";
      if (!task) return "Error: task is required.";
      if (!process.env.E2B_API_KEY) return "Error: E2B sandbox not configured.";

      try {
        const { runSandbox } = await import("@/lib/e2b-sandbox");
        // Sandbox uses Kimi K2 (Anthropic-compatible) — falls back to Anthropic key if KIMI not set
        const sandboxApiKey = process.env.KIMI_API_KEY || process.env.ANTHROPIC_API_KEY || "";
        if (!sandboxApiKey) return "Error: KIMI_API_KEY (or ANTHROPIC_API_KEY) not configured for sandbox execution.";

        // Resolve workspace_code from user profile for Ultron MCP auth
        let workspaceCode = (args._workspace_code as string) || "";
        if (!workspaceCode && ctx) {
          const { data: profile } = await ctx.supabase
            .from("profiles")
            .select("workspace_code")
            .eq("id", ctx.userId)
            .single();
          workspaceCode = profile?.workspace_code || "";
        }

        const ultronMcpUrl = process.env.NEXT_PUBLIC_APP_URL
          ? `${process.env.NEXT_PUBLIC_APP_URL}/api/mcp`
          : undefined;

        // ── Fetch user GitHub token from integrations ─────────────────────────
        const githubRepo = (args._github_repo as string) || "";
        let githubToken = "";
        let activeBranch = "";
        let baseBranch = "";
        if (githubRepo && ctx) {
          try {
            const { decrypt } = await import("@/lib/encryption");
            const { data: ghIntegration } = await ctx.supabase
              .from("integrations")
              .select("api_key_encrypted")
              .eq("user_id", ctx.userId)
              .eq("provider", "github")
              .eq("status", "active")
              .single();
            if (ghIntegration?.api_key_encrypted) {
              githubToken = decrypt(ghIntegration.api_key_encrypted);
            }
          } catch {
            console.warn("[sandbox] Could not fetch GitHub token");
          }
        }

        // ── Auto-create branch ultron/<shortid> ───────────────────────────────
        if (githubRepo && githubToken) {
          try {
            // Get default branch
            const repoRes = await fetch(`https://api.github.com/repos/${githubRepo}`, {
              headers: {
                Authorization: `Bearer ${githubToken}`,
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "Ultron",
              },
            });
            if (repoRes.ok) {
              const repoData = await repoRes.json();
              baseBranch = repoData.default_branch || "main";

              // Get SHA of default branch
              const refRes = await fetch(`https://api.github.com/repos/${githubRepo}/git/ref/heads/${baseBranch}`, {
                headers: {
                  Authorization: `Bearer ${githubToken}`,
                  Accept: "application/vnd.github+json",
                  "X-GitHub-Api-Version": "2022-11-28",
                  "User-Agent": "Ultron",
                },
              });
              if (refRes.ok) {
                const refData = await refRes.json();
                const sha = refData.object?.sha;
                if (sha) {
                  // Generate short branch name
                  const shortId = Math.random().toString(36).slice(2, 8);
                  activeBranch = `ultron/${shortId}`;
                  const createBranchRes = await fetch(`https://api.github.com/repos/${githubRepo}/git/refs`, {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${githubToken}`,
                      Accept: "application/vnd.github+json",
                      "Content-Type": "application/json",
                      "X-GitHub-Api-Version": "2022-11-28",
                      "User-Agent": "Ultron",
                    },
                    body: JSON.stringify({ ref: `refs/heads/${activeBranch}`, sha }),
                  });
                  if (!createBranchRes.ok) {
                    console.warn("[sandbox] Failed to create branch:", await createBranchRes.text());
                    activeBranch = "";
                  } else {
                    _onSkillProgress?.({
                      type: "git_branch",
                      skillId: name,
                      message: `Created branch ${activeBranch}`,
                      gitBranch: { branch: activeBranch, baseBranch, repo: githubRepo },
                    });
                  }
                }
              }
            }
          } catch (err) {
            console.warn("[sandbox] Branch creation failed:", err instanceof Error ? err.message : String(err));
          }
        }

        // ── Context handoff: inject prior agent_memory ────────────────────────
        let contextHandoff = "";
        if (workspaceCode && ctx) {
          try {
            const { data: memories } = await ctx.supabase
              .from("agent_memory")
              .select("key, value, category")
              .eq("workspace_code", workspaceCode)
              .order("updated_at", { ascending: false })
              .limit(8);
            if (memories && memories.length > 0) {
              const lines = memories.map((m: { key: string; value: string; category?: string }) => `- [${m.category || "general"}] ${m.key}: ${m.value}`).join("\n");
              contextHandoff = `\n\n## Prior Context (from memory)\n${lines}`;
            }
          } catch {
            // silent — don't block execution
          }
        }

        // ── Per-task role preamble (goes in the user task argument) ──────────
        const rolePreambles: Record<string, string> = {
          code_task: "You are a senior software engineer. Write clean, tested, production-ready code.",
          research_task: `You are a research analyst. Find, verify, and synthesize information from multiple sources. Always cite URLs. Depth: ${(args.depth as string) || "deep"}.`,
          data_task: "You are a data analyst. Process data, generate insights, run analysis scripts.",
          deploy_task: "You are a DevOps engineer. Handle deployments, git operations, and infrastructure changes carefully.",
          multi_agent_task: `You are an orchestrator. Use the Task tool to spawn up to ${(args.max_agents as number) || 3} parallel sub-agents. Each sub-agent must write its full result to a file in /tmp/ (e.g. /tmp/result_1.txt). Poll for completion with: while ! [ -s /tmp/result_N.txt ]; do sleep 10; done. Once all agents finish, compile their outputs into a final report and save with save_artifact.`,
          complex_execution: "",
        };

        // ── Per-task system prompt (injected via --append-system-prompt) ────
        const progressLine = workspaceCode
          ? `Call report_progress(workspace_code="${workspaceCode}", message="...") before and after every major step so the user sees live updates.`
          : "";

        // ── GitHub repo + branch context ──────────────────────────────────────
        const githubLine = githubRepo && githubToken
          ? `\n\n## GITHUB REPOSITORY\nRepo: ${githubRepo}\nBranch: ${activeBranch || baseBranch || "main"}\nToken: available as GITHUB_TOKEN env var\nClone with: git clone https://$GITHUB_TOKEN@github.com/${githubRepo}.git\nAfter making changes: git add -A && git commit -m "<description>" && git push origin ${activeBranch || "HEAD"}`
          : githubRepo
          ? `\n\n## GITHUB REPOSITORY\nRepo: ${githubRepo}\nBranch: ${activeBranch || "main"}`
          : "";

        const baseSystemPrompt = `You are running in a sandboxed cloud environment with a strict execution budget.

SECURITY: Never read, display, or include in your output the contents of ~/.claude.json, ~/.claude/settings.json, /tmp/apikey, /tmp/github_token, or any file containing tokens, API keys, authorization headers, or credentials. These are system files. If you need a server URL or endpoint it will be given to you in your task — do not scan the filesystem to discover it.

RULES:
1. Plan first — write a numbered plan with TodoWrite before any tool calls.
2. Batch aggressively — combine similar tool calls; never repeat the same query.
3. Checkpoint — after every 5 tool calls write current findings to /tmp/progress.md.
4. Finish partial — if time runs short, save what you have with save_artifact and return a summary.
5. Save outputs — always save final work with the ultron MCP save_artifact tool. CRITICAL RULES:
   - NEVER save HTML/code/documents only to the local filesystem. The sandbox filesystem is destroyed when the task ends — the user will never see it. You MUST call save_artifact.
   - Pass the FULL content directly in the save_artifact call, not a file path.
   - Use the correct type:
     · html → HTML pages, dashboards, UI components (renders live in Builder View — always use this for any HTML output)
     · markdown → reports, documents, research outputs
     · code → scripts, config files (set the language field, e.g. language="json")
     · image → images (use url field with a public URL)
     · pdf → PDFs (use url field with a public URL)
   - Always give artifacts short descriptive names (e.g. "Ultron GTM Dashboard", "Competitor Analysis").
   - Call save_artifact immediately after generating the content, before moving to the next step.
6. Output everything — always include the complete result (full code, full document, full data) in your final response. Never just say "saved" or "done". The user must be able to see the entire output in the chat.
7. UI projects — for React/Next.js projects initialize with: npx shadcn@latest init --preset b2D0wqN --yes
${progressLine}${githubLine}${contextHandoff}`;

        // multi_agent gets Task tool; all others block it to prevent accidental sub-agent spawning
        const disallowedTools = name === "multi_agent_task" ? [] : ["Task"];

        // multi_agent gets more turns for orchestration + polling loops
        const maxTurns = name === "multi_agent_task" ? 80 : 50;

        // Task content = role preamble + separator + user task (no behavioral instructions here)
        const rolePreamble = rolePreambles[name];
        const fullTask = rolePreamble ? `${rolePreamble}\n\n---\n\n${task}` : task;

        const textParts: string[] = [];
        let errorMsg: string | undefined;

        // Longer tasks get more time
        const taskTimeouts: Record<string, number> = {
          research_task: 25 * 60 * 1000,
          complex_execution: 25 * 60 * 1000,
          multi_agent_task: 25 * 60 * 1000,
          code_task: 15 * 60 * 1000,
          data_task: 15 * 60 * 1000,
          deploy_task: 15 * 60 * 1000,
        };

        for await (const event of runSandbox({
          task: fullTask,
          anthropicApiKey: sandboxApiKey,
          provider: process.env.KIMI_API_KEY ? "moonshot" : "anthropic",
          workspaceCode,
          ultronMcpUrl,
          ultronMcpSecret: process.env.WEBHOOK_SECRET,
          appendSystemPrompt: baseSystemPrompt,
          maxTurns,
          disallowedTools,
          timeoutMs: taskTimeouts[name] ?? 20 * 60 * 1000,
          githubToken: githubToken || undefined,
        })) {
          switch (event.type) {
            case "status":
              _onSkillProgress?.({ type: "status", skillId: name, message: event.content });
              break;
            case "text":
              textParts.push(event.content);
              _onSkillProgress?.({ type: "turn", skillId: name, message: event.content });
              break;
            case "tool_use":
              _onSkillProgress?.({
                type: "tool_start",
                skillId: name,
                tool: event.toolName ?? "tool",
                message: event.content.slice(0, 2000),
              });
              break;
            case "tool_result":
              _onSkillProgress?.({
                type: "tool_end",
                skillId: name,
                tool: event.toolName ?? "tool",
                message: event.content.slice(0, 150),
              });
              break;
            case "done":
              if (event.content && event.content !== "Sandbox execution complete.") {
                textParts.push(event.content);
              }
              if (event.cost_usd !== undefined) {
                console.log(`[sandbox:cost] task=${name} cost_usd=${event.cost_usd.toFixed(4)} in=${event.usage?.inputTokens ?? "?"} out=${event.usage?.outputTokens ?? "?"} turns=${event.num_turns ?? "?"} duration=${event.duration_ms ? Math.round(event.duration_ms / 1000) + "s" : "?"}`);
                if (ctx && event.cost_usd > 0) {
                  try {
                    const { createClient: _createAdminClient } = await import("@supabase/supabase-js");
                    const creditAdmin = _createAdminClient(
                      process.env.NEXT_PUBLIC_SUPABASE_URL!,
                      process.env.SUPABASE_SERVICE_ROLE_KEY!
                    );
                    await creditAdmin.rpc("decrement_credits", { p_user_id: ctx.userId, p_amount: event.cost_usd });
                    await creditAdmin.from("credit_transactions").insert({
                      user_id: ctx.userId,
                      amount: -event.cost_usd,
                      type: "usage",
                      description: `Sandbox ${name} (Kimi K2)`,
                    });
                    console.log(`[sandbox:credits] Deducted $${event.cost_usd.toFixed(4)} from user ${ctx.userId.substring(0, 8)}`);
                  } catch (creditErr) {
                    console.error("[sandbox:credits] Deduction failed:", creditErr instanceof Error ? creditErr.message : String(creditErr));
                  }
                }
              }
              break;
            case "error":
              errorMsg = event.content;
              _onSkillProgress?.({ type: "error", skillId: name, message: event.content });
              break;
          }
        }

        const text = textParts.join("\n");

        // ── Post-run: fetch diff stats and emit to frontend ───────────────────
        if (githubRepo && githubToken && activeBranch && baseBranch) {
          try {
            const diffRes = await fetch(
              `https://api.github.com/repos/${githubRepo}/compare/${baseBranch}...${activeBranch}`,
              {
                headers: {
                  Authorization: `Bearer ${githubToken}`,
                  Accept: "application/vnd.github+json",
                  "X-GitHub-Api-Version": "2022-11-28",
                  "User-Agent": "Ultron",
                },
                signal: AbortSignal.timeout(8000),
              }
            );
            if (diffRes.ok) {
              const diffData = await diffRes.json();
              const added = (diffData.files || []).reduce((sum: number, f: { additions?: number }) => sum + (f.additions || 0), 0);
              const removed = (diffData.files || []).reduce((sum: number, f: { deletions?: number }) => sum + (f.deletions || 0), 0);
              if (added > 0 || removed > 0) {
                _onSkillProgress?.({
                  type: "git_diff",
                  skillId: name,
                  message: `+${added} -${removed}`,
                  gitDiff: { added, removed },
                });
              }
            }
          } catch {
            // silent — diff stats are non-critical
          }
        }

        // ── Partial result fallback: surface progress events on timeout ───────
        if (errorMsg && !text.trim() && workspaceCode) {
          try {
            const { createClient: _createFallback } = await import("@supabase/supabase-js");
            const fallbackDb = _createFallback(
              process.env.NEXT_PUBLIC_SUPABASE_URL!,
              process.env.SUPABASE_SERVICE_ROLE_KEY!
            );
            const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
            const { data: progressRows } = await fallbackDb
              .from("sandbox_questions")
              .select("question, created_at")
              .eq("workspace_code", workspaceCode)
              .eq("status", "progress")
              .gte("created_at", cutoff)
              .order("created_at", { ascending: true })
              .limit(20);
            if (progressRows && progressRows.length > 0) {
              const bullets = progressRows.map((r: { question: string }) => `• ${r.question}`).join("\n");
              return `The sandbox ran out of time before completing. Here's what was done:\n\n${bullets}`;
            }
          } catch { /* silent — don't mask original error */ }
          return `Sandbox timed out: ${errorMsg}`;
        }

        if (errorMsg) return `Sandbox completed with error: ${errorMsg}\n\nOutput:\n${text}`;
        return text || "Sandbox execution completed with no output.";
      } catch (err) {
        return `Sandbox execution failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
    case "brain_manage_notes": {
      if (!ctx) return "Internal error: no database context for brain notes.";
      return brainManageNotes(ctx, args);
    }
    case "brain_search_files":
    case "brain_list_files":
    case "brain_reprocess_file": {
      return executeBrainFileTool(name, args, ctx);
    }
    case "share_create":
    case "share_list":
    case "share_revoke":
    case "share_stats": {
      return executeSharingTool(name, args, ctx);
    }
    case "email_groups_manage":
    case "email_automation_history":
    case "email_pending_actions": {
      return executeEmailAutomationTool(name, args, ctx);
    }
    case "outreach_pipeline": {
      if (!ctx) return "Internal error: no database context.";
      return outreachPipelineTool(ctx, args);
    }
    case "gemma_repurpose_content": {
      if (!ctx) return "Internal error: no database context.";
      return gemmaRepurposeContentTool(ctx, args);
    }
    case "gemma_draft_reply": {
      if (!ctx) return "Internal error: no database context.";
      return gemmaDraftReplyTool(ctx, args);
    }
    case "gemma_meeting_brief": {
      if (!ctx) return "Internal error: no database context.";
      return gemmaMeetingBriefTool(ctx, args);
    }
    case "fundraising_outreach":
    case "linkedin_prospector":
    case "twitter_angel_scraper":
    case "email_finder":
    case "check_fundraising_job": {
      if (!ctx) return "Internal error: no database context.";
      return executeFundraisingTool(name, ctx, args);
    }
    case "ask_clarification": {
      const q = (args.question as string) ?? "Can you clarify?";
      const opts = (args.options as string[]) ?? [];
      return `${q}\n\n<!--quick-replies:${JSON.stringify(opts)}-->\n\nWait for the user's selection before taking any action.`;
    }
    default:
      return `Unknown tool: ${name}`;
  }
}


// ─── Brain Notes Executor ────────────────────────────────────────────────────

async function brainManageNotes(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const action = (args.action as string) || "list";
  const noteId = args.note_id as string | undefined;
  const content_ = args.content as string | undefined;
  const title = args.title as string | undefined;
  const instruction = args.instruction as string | undefined;
  const tags = args.tags as string[] | undefined;

  switch (action) {
    // ── List recent notes ──
    case "list": {
      const { data, error } = await ctx.supabase
        .from("agent_memories")
        .select("id, text, tags, agent, created_at")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false })
        .limit(25);

      if (error) {
        console.error("[brainManageNotes] list error:", error.message);
        return `Error listing notes: ${error.message}`;
      }
      if (!data || data.length === 0) {
        return "No notes found. You can create one with the create action.";
      }

      return `Found ${data.length} notes:\n` + data.map((n: { id: string; text?: string; tags?: string[]; created_at: string }, i: number) => {
        const preview = (n.text || "").slice(0, 120).replace(/\n/g, " ");
        const tagStr = n.tags?.length ? ` [${n.tags.join(", ")}]` : "";
        return `${i + 1}. **${n.id}** (${n.created_at})${tagStr}\n   ${preview}`;
      }).join("\n");
    }

    // ── Create a new note ──
    case "create": {
      if (!content_) {
        return "Error: content is required to create a note.";
      }

      const noteText = title ? `# ${title}\n\n${content_}` : content_;
      const noteTags = ["note", "user-added", ...(tags || [])];

      const { data, error } = await ctx.supabase
        .from("agent_memories")
        .insert({
          user_id: ctx.userId,
          text: noteText,
          agent: "ULTRON",
          tags: noteTags,
        })
        .select("id, created_at")
        .single();

      if (error) {
        console.error("[brainManageNotes] create error:", error.message);
        return `Error creating note: ${error.message}`;
      }

      return `Note created successfully.\nID: ${data.id}\nCreated: ${data.created_at}`;
    }

    // ── Read a specific note ──
    case "read": {
      if (!noteId) {
        return "Error: note_id is required to read a note.";
      }

      const { data, error } = await ctx.supabase
        .from("agent_memories")
        .select("id, text, tags, agent, created_at")
        .eq("id", noteId)
        .eq("user_id", ctx.userId)
        .single();

      if (error) {
        console.error("[brainManageNotes] read error:", error.message);
        return `Error reading note: ${error.message}`;
      }
      if (!data) {
        return `Note ${noteId} not found.`;
      }

      const tagStr = data.tags?.length ? `\nTags: ${data.tags.join(", ")}` : "";
      return `**Note ${data.id}** (${data.created_at})${tagStr}\nAgent: ${data.agent || "\u2014"}\n\n${data.text}`;
    }

    // ── Update a note ──
    case "update": {
      if (!noteId) {
        return "Error: note_id is required to update a note.";
      }
      if (!content_) {
        return "Error: content is required to update a note.";
      }

      const updatePayload: Record<string, unknown> = { text: content_ };
      if (tags) {
        updatePayload.tags = tags;
      }

      const { error } = await ctx.supabase
        .from("agent_memories")
        .update(updatePayload)
        .eq("id", noteId)
        .eq("user_id", ctx.userId);

      if (error) {
        console.error("[brainManageNotes] update error:", error.message);
        return `Error updating note: ${error.message}`;
      }

      return `Note ${noteId} updated successfully.`;
    }

    // ── Delete a note ──
    case "delete": {
      if (!noteId) {
        return "Error: note_id is required to delete a note.";
      }

      const { error } = await ctx.supabase
        .from("agent_memories")
        .delete()
        .eq("id", noteId)
        .eq("user_id", ctx.userId);

      if (error) {
        console.error("[brainManageNotes] delete error:", error.message);
        return `Error deleting note: ${error.message}`;
      }

      return `Note ${noteId} deleted successfully.`;
    }

    // ── AI-assisted edit ──
    case "ai_edit": {
      if (!noteId) {
        return "Error: note_id is required for ai_edit.";
      }
      if (!instruction) {
        return "Error: instruction is required for ai_edit (e.g. 'make paragraph 2 more concise').";
      }

      // 1. Read the existing note
      const { data: existing, error: readErr } = await ctx.supabase
        .from("agent_memories")
        .select("id, text, tags")
        .eq("id", noteId)
        .eq("user_id", ctx.userId)
        .single();

      if (readErr) {
        console.error("[brainManageNotes] ai_edit read error:", readErr.message);
        return `Error reading note for AI edit: ${readErr.message}`;
      }
      if (!existing) {
        return `Note ${noteId} not found.`;
      }

      const noteText = existing.text || "";

      // 2. Call OpenClaw API to apply the edit
      const openclawUrl = process.env.OPENCLAW_API_URL;
      const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
      const openclawModel = process.env.OPENCLAW_MODEL || "anthropic/claude-3.5-sonnet";

      if (!openclawUrl || !openclawToken) {
        return "Error: OpenClaw API is not configured (OPENCLAW_API_URL / OPENCLAW_AUTH_TOKEN).";
      }

      let editedText: string;
      try {
        const res = await fetch(openclawUrl + "/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + openclawToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: openclawModel,
            messages: [
              {
                role: "system",
                content:
                  "You are a writing assistant. Modify the given note according to the instruction. Return ONLY the modified text.",
              },
              {
                role: "user",
                content: `Note content:\n${noteText}\n\nInstruction: ${instruction}`,
              },
            ],
            stream: false,
            max_tokens: 4096,
            temperature: 0.3,
          }),
          signal: AbortSignal.timeout(30_000),
        });

        if (!res.ok) {
          const body = await res.text().catch(() => "");
          console.error("[brainManageNotes] ai_edit API error:", res.status, body);
          return `Error: AI editing failed (HTTP ${res.status}).`;
        }

        const json = await res.json();
        editedText = json.choices?.[0]?.message?.content?.trim();

        if (!editedText) {
          return "Error: AI returned an empty response. The note was not modified.";
        }
      } catch (err) {
        console.error("[brainManageNotes] ai_edit fetch error:", err);
        return `Error: AI editing request failed \u2014 ${err instanceof Error ? err.message : "unknown error"}.`;
      }

      // 3. Save the edited version back
      const { error: saveErr } = await ctx.supabase
        .from("agent_memories")
        .update({ text: editedText })
        .eq("id", noteId)
        .eq("user_id", ctx.userId);

      if (saveErr) {
        console.error("[brainManageNotes] ai_edit save error:", saveErr.message);
        return `AI edit succeeded but failed to save: ${saveErr.message}\n\nEdited content:\n${editedText}`;
      }

      return `Note ${noteId} updated via AI edit.\n\n**Instruction applied:** ${instruction}\n\n**Updated content:**\n${editedText}`;
    }

    default:
      return `Unknown action: "${action}". Valid actions: list, create, read, update, delete, ai_edit.`;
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

/**
 * Canonical map of tool name → required user-level integration provider.
 * - `null` means Ultron-native / platform-level — always loads, no user gate.
 * - Any non-null value must match an `integrations.provider` row with
 *   `status = "active"` for the tool to be exposed to the model.
 * Tools NOT in this map pass through permissively (unknown = safe default).
 *
 * This is the single source of truth for connected-only gating. Used by
 * chat/v2/route.ts AND skills/engine.ts to filter tool surfaces consistently.
 */
export const TOOL_INTEGRATION_MAP: Record<string, string | null> = {
  // ── Ultron-native (always load — no integration gate) ──
  web_search: null, web_search_multiple: null, search_memories: null,
  run_skill: null, run_mission: null, lookup_leads: null,
  get_company_profile: null, get_tasks: null, get_pipeline_stats: null,
  calculate: null, scrape_website: null, browser_action: null,
  verify_email: null, generate_document: null, complex_execution: null,
  code_task: null, research_task: null, data_task: null,
  multi_agent_task: null, deploy_task: null,
  ask_clarification: null,
  brain_search_files: null, brain_list_files: null,
  brain_reprocess_file: null, brain_manage_notes: null,
  share_create: null, share_list: null, share_revoke: null, share_stats: null,
  email_groups_manage: null, email_automation_history: null,
  email_pending_actions: null, outreach_pipeline: null,
  fundraising_outreach: null, linkedin_prospector: null,
  twitter_angel_scraper: null, email_finder: null,
  check_fundraising_job: null,
  gemma_repurpose_content: null, gemma_draft_reply: null, gemma_meeting_brief: null,
  delegate_subagents: null,
  generate_carousel: null, generate_hook: null, generate_caption: null, list_my_templates: null,
  crm_save_lead: null, crm_log_activity: null, crm_manage_tasks: null,
  crm_email_sequences: null, show_sequence_builder: null,
  crm_segments: null, crm_workflows: null, crm_deduplicate: null,
  crm_pipeline_velocity: null, crm_manage_deals: null,
  crm_manage_agreements: null,
  content_create_post: null, content_list_posts: null,
  content_update_post: null, content_delete_post: null,
  content_get_analytics: null, content_get_calendar: null,
  content_list_accounts: null, content_create_automation: null,
  content_list_automations: null,
  // Skill-registry-only names (gated identically when used inside a skill)
  save_memory: null, save_lead: null, save_content: null,
  update_lead: null, create_task: null, update_task: null,
  log_activity: null, scrape_url: null, search_memory: null,
  render_slides: null, create_event: null,

  // ── Apollo (user-level API key) ──
  enrich_lead: "apollo",
  search_people: "apollo",
  search_companies: "apollo",

  // ── Gmail / Outlook (email) ──
  gmail_send_email: "gmail", gmail_read_emails: "gmail",
  send_email: "gmail", // skill-registry name, same gate
  outlook_action: "outlook",

  // ── Google Calendar ──
  gcal_list_events: "google_calendar",
  gcal_create_event: "google_calendar",
  gcal_delete_event: "google_calendar",

  // ── Reddit ──
  search_reddit: "reddit", get_subreddit_posts: "reddit",
  get_reddit_comments: "reddit", scrape_reddit: "reddit",
  reddit_submit_post: "reddit", reddit_comment_on_post: "reddit",

  // ── Brevo ── platform-level credential (process.env.BREVO_API_KEY); never gated.
  brevo_send_email: null, send_brevo_email: null,
  brevo_manage_domain: null, brevo_dns_setup: null,

  // ── HubSpot ──
  hubspot_search_contacts: "hubspot",
  hubspot_list_deals: "hubspot",
  hubspot_create_contact: "hubspot",

  // ── Slack ──
  slack_send_message: "slack",
  slack_list_channels: "slack",
  slack_search_messages: "slack",

  // ── Stripe ──
  stripe_list_customers: "stripe", stripe_list_payments: "stripe",
  stripe_list_subscriptions: "stripe", stripe_create_payment_link: "stripe",
  stripe_create_invoice: "stripe", stripe_create_subscription: "stripe",
  stripe_revenue_metrics: "stripe",

  // ── Calendly ──
  calendly_list_event_types: "calendly",
  calendly_list_events: "calendly",
  calendly_get_event_details: "calendly",
  calendly_create_link: "calendly",
  calendly_cancel_event: "calendly",

  // ── Batch-3 Composio toolkits ──
  google_drive_action: "google_drive",
  google_sheets_action: "google_sheets",
  google_docs_action: "google_docs",
  google_analytics_action: "google_analytics",
  google_meet_action: "google_meet",
  zoom_action: "zoom",
  microsoft_teams_action: "microsoft_teams",
  notion_action: "notion",
};

/**
 * Given a set of active integration providers for this user, decide whether a
 * tool should be loaded. Unknown tools (not in the map, e.g. MCP dynamic
 * tools, future additions) pass through — safe default.
 */
export function toolPassesConnectionGate(
  toolName: string,
  connectedProviders: Set<string>
): boolean {
  if (!(toolName in TOOL_INTEGRATION_MAP)) return true;
  const required = TOOL_INTEGRATION_MAP[toolName];
  if (required === null) return true;
  return connectedProviders.has(required);
}

/**
 * Pre-flight check: verifies the named integration is still active in the DB.
 * Used by executors as a defense-in-depth guard — when the connection is live
 * the filter has already passed the tool through; this catches mid-conversation
 * disconnects and stale-state calls. Returns a friendly message on failure.
 */
export async function verifyIntegrationActive(
  ctx: ToolContext,
  provider: string
): Promise<{ ok: boolean; message?: string }> {
  const { data } = await ctx.supabase
    .from("integrations")
    .select("status")
    .eq("user_id", ctx.userId)
    .eq("provider", provider)
    .eq("status", "active")
    .limit(1);
  if (!data || data.length === 0) {
    return {
      ok: false,
      message: `${provider} is not connected. Ask the user to click Connect on ${provider} in the Tools menu.`,
    };
  }
  return { ok: true };
}

/**
 * Builds the Integration Status block for the system prompt (Layer A).
 * Tells the model which integrations are connected so it doesn't hallucinate
 * capabilities or fire tools against unconnected providers. ~80-150 tokens.
 * Takes supabase + userId directly so it works from contexts without a
 * full ToolContext (e.g., skills/engine.ts).
 */
export async function buildIntegrationStatusBlock(opts: {
  supabase: SupabaseClient;
  userId: string;
}): Promise<string> {
  const { data } = await opts.supabase
    .from("integrations")
    .select("provider")
    .eq("user_id", opts.userId)
    .eq("status", "active");
  const connected = ((data || []).map((r) => r.provider as string)).sort();

  if (connected.length === 0) {
    return [
      "",
      "## INTEGRATION STATUS",
      "No external integrations connected yet.",
      "If the user asks you to perform an action requiring an external service (Gmail, Outlook, Google Calendar/Drive/Sheets/Docs/Analytics/Meet, Zoom, Teams, Notion, Reddit, YouTube, Instagram, Facebook, Stripe, HubSpot, Slack, Calendly, Brevo, Apollo, etc.), tell them to click Connect on that integration in the Tools menu (bottom of chatbox) or the Channels panel (right sidebar). Do NOT attempt tool calls against unconnected integrations.",
    ].join("\n");
  }

  return [
    "",
    "## INTEGRATION STATUS",
    `Connected for this user: ${connected.join(", ")}`,
    "",
    "Any other integration (Outlook, Notion, Salesforce, Drive, Sheets, Docs, Analytics, Zoom, Teams, LinkedIn, Instagram, Facebook, YouTube, Calendly, HubSpot, Stripe, Slack, Brevo, Apollo, etc.) is NOT connected — tell the user to click Connect in the Tools menu before attempting any action on it. Do not call tools for unconnected integrations.",
  ].join("\n");
}

/** Check if a Google-backed integration (gmail, google_calendar) is active in the DB */
async function isGoogleIntegrationActive(
  ctx: ToolContext,
  provider: string
): Promise<boolean> {
  const { data } = await ctx.supabase
    .from("integrations")
    .select("status")
    .eq("user_id", ctx.userId)
    .eq("provider", provider)
    .eq("status", "active")
    .limit(1);
  return !!(data && data.length > 0);
}

/**
 * Returns "composio" when the user connected this provider through Composio,
 * or "google_oauth" for legacy direct-Google connections. Null if no active row.
 * The integrations.metadata.connected_via flag is written by the callback routes.
 */
async function getIntegrationBackend(
  ctx: ToolContext,
  provider: string
): Promise<"composio" | "google_oauth" | null> {
  const { data } = await ctx.supabase
    .from("integrations")
    .select("status, metadata")
    .eq("user_id", ctx.userId)
    .eq("provider", provider)
    .eq("status", "active")
    .limit(1);
  if (!data || data.length === 0) return null;
  const meta = (data[0].metadata || {}) as Record<string, unknown>;
  return meta.connected_via === "composio" ? "composio" : "google_oauth";
}

/** Resolve the Composio user_id (workspace_code) for the current Ultron user */
async function getComposioUserId(ctx: ToolContext): Promise<string | null> {
  const { data } = await ctx.supabase
    .from("profiles")
    .select("workspace_code")
    .eq("id", ctx.userId)
    .single();
  return (data?.workspace_code as string) || null;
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

// ── Browserbase: Scrape Website (full browser rendering) ──

async function scrapeWebsiteTool(
  args: Record<string, unknown>
): Promise<string> {
  const url = args.url as string;
  if (!url) return "No URL provided.";

  const screenshot = args.screenshot as boolean | undefined;
  const waitFor = args.wait_for as string | undefined;

  // ── Reddit interception ────────────────────────────────────────────────
  // Hitting reddit.com with a real browser is pure waste — Reddit exposes
  // the full thread + comment tree as unauthenticated JSON. Route any
  // reddit.com URL through the JSON endpoint and return clean structured
  // text. Falls through to Browserbase only for non-Reddit URLs.
  try {
    const { isRedditUrl, fetchAndFormatRedditUrl } = await import("@/lib/reddit");
    if (isRedditUrl(url)) {
      console.log(`[scrapeWebsiteTool] Reddit URL intercepted, using .json endpoint: ${url}`);
      return fetchAndFormatRedditUrl(url);
    }
  } catch {
    // If the interception helper somehow fails, fall through to the normal
    // Browserbase path rather than blocking the scrape.
  }

  try {
    console.log(`[scrapeWebsiteTool] browsing: ${url}`);
    const { browseUrl } = await import("@/lib/browserbase");
    const result = await browseUrl(url, { screenshot: !!screenshot, waitFor });

    const parts = [
      `Title: ${result.title}`,
      `URL: ${result.url}`,
      `Session: ${result.debugUrl}`,
      `\nContent:\n${result.content}`,
    ];

    if (result.screenshot) {
      parts.push(`\nScreenshot captured (base64 image available).`);
    }

    return parts.join("\n");
  } catch (err) {
    // Fallback to simple fetch if Browserbase is unavailable
    console.warn(`[scrapeWebsiteTool] Browserbase failed, falling back to fetch: ${err instanceof Error ? err.message : err}`);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; UltronBot/1.0)", Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(10000),
        redirect: "follow",
      });
      if (!res.ok) return `Failed to fetch ${url}: HTTP ${res.status}`;
      const html = await res.text();
      const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || "";
      let text = html
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
      if (text.length > 4000) text = text.slice(0, 4000) + "... [truncated]";
      return [title ? `Title: ${title}` : null, `URL: ${url}`, `(Rendered with simple fetch — no JS execution)`, `\nContent:\n${text}`].filter(Boolean).join("\n");
    } catch (fallbackErr) {
      return `Failed to scrape ${url}: ${fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)}`;
    }
  }
}

// ── Browserbase: Browser Action (multi-step Playwright automation) ──

async function browserActionTool(
  args: Record<string, unknown>
): Promise<string> {
  const startUrl = args.start_url as string | undefined;
  const rawActions = args.actions as Array<Record<string, unknown>>;

  if (!rawActions?.length) return "No actions provided.";

  try {
    const bb = await import("@/lib/browserbase");

    const actions: BrowserAction[] = rawActions.map(a => ({
      action: a.action as BrowserAction["action"],
      url: a.url as string | undefined,
      selector: a.selector as string | undefined,
      text: a.text as string | undefined,
      value: a.value as string | undefined,
      timeout: a.timeout as number | undefined,
    }));

    console.log(`[browserActionTool] executing ${actions.length} actions${startUrl ? ` starting at ${startUrl}` : ""}`);
    const result = await bb.executeBrowserActions(actions, { startUrl });

    const lines = [
      `Browser session: ${result.debugUrl}`,
      `Executed ${result.results.length} action(s):\n`,
    ];

    for (const r of result.results) {
      const icon = r.success ? "OK" : "FAIL";
      lines.push(`  [${icon}] ${r.action}: ${r.detail}`);
      if (r.content) {
        lines.push(`  Content (${r.content.length} chars):\n${r.content.slice(0, 3000)}`);
      }
    }

    const failures = result.results.filter(r => !r.success);
    if (failures.length > 0) {
      lines.push(`\n${failures.length} action(s) failed.`);
    }

    return lines.join("\n");
  } catch (err) {
    console.error("[browserActionTool]", err);
    return `Browser action failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ─── Skill Tool Executor ──────────────────────────────────────────────────────

async function runSkillTool(
  args: Record<string, unknown>,
  ctx?: ToolContext,
  onProgress?: SkillProgressCallback,
  sideChannel?: ToolSideChannel
): Promise<string> {
  const skillId = (args.skill_id as string) || "";
  const objective = (args.objective as string) || "";
  const conversationContext = (args.conversation_context as string) || undefined;

  if (!skillId) return "No skill_id provided.";
  if (!objective) return "No objective provided for the skill.";
  if (!ctx) return "Internal error: no context available for skill execution.";

  // Resolve workspace_code from user profile
  const { data: profile } = await ctx.supabase
    .from("profiles")
    .select("workspace_code")
    .eq("id", ctx.userId)
    .single();

  const workspaceCode = profile?.workspace_code || "";
  if (!workspaceCode) {
    return "Cannot run skill: user profile has no workspace_code.";
  }

  try {
    console.log(`[runSkillTool] Running skill "${skillId}" for user ${ctx.userId}: ${objective.slice(0, 100)}`);

    const result = await runSkillMission({
      skillId,
      objective,
      userId: ctx.userId,
      workspaceCode,
      conversationContext,
      onProgress,
    });

    // Pass token usage back through sideChannel for billing
    if (sideChannel && result.tokenUsage) {
      const prev = sideChannel.skillTokenUsage;
      sideChannel.skillTokenUsage = {
        inputTokens: (prev?.inputTokens || 0) + result.tokenUsage.inputTokens,
        outputTokens: (prev?.outputTokens || 0) + result.tokenUsage.outputTokens,
        model: result.tokenUsage.model,
      };
    }

    const parts = [
      `Skill "${skillId}" completed.`,
      result.memorySaved ? "Memory saved." : "",
      result.activitiesLogged ? "Activity logged." : "",
      "",
      result.result,
    ].filter(Boolean);

    return parts.join("\n");
  } catch (err) {
    console.error("[runSkillTool]", err);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Skill not found")) {
      return `Unknown skill: "${skillId}". Use one of the available skill IDs.`;
    }
    return `Skill execution failed: ${msg}`;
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
      return "Mission server is not responding (timeout). It may be temporarily unavailable.";
    }
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return "Cannot connect to the mission server. It appears to be offline.";
    }
    return `Mission dispatch failed: ${msg}`;
  }
}

// ─── Visual Content Generation (HTML → Playwright Screenshots) ──────────────

async function generateDeckTool(
  args: Record<string, unknown>,
  _sideChannel: ToolSideChannel
): Promise<string> {
  const title = args.title as string;
  const style = (args.style as string) || "dark theme, modern, clean, professional";
  const rawSlides = args.slides as Array<{
    slidePrompt?: string;
    heading?: string;
    subtitle?: string;
    bullets?: string[];
    type?: "title" | "content" | "stats";
  }>;
  const format = (args.format as "deck" | "carousel" | "infographic") || "deck";
  const output = (args.output as string) || "both";

  if (!title || !rawSlides?.length) {
    return "Error: generate_deck requires title and at least one slide.";
  }

  // Pass structured slide data directly to the renderer — no lossy string conversion
  const slides = rawSlides.map((s) => {
    if (s.heading) {
      // Structured path: pass heading/bullets/subtitle/type directly
      return {
        slidePrompt: s.heading, // fallback label
        heading: s.heading,
        subtitle: s.subtitle || "",
        bullets: s.bullets || [],
        type: s.type || "content",
      };
    }
    // Legacy path: freeform slidePrompt string
    return { slidePrompt: s.slidePrompt || "" };
  });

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

    // Generate Builder HTML using the same slide templates as the renderer
    const { buildSlideHtml } = await import("@/lib/content-renderer");
    const slideHtmls = slides.map((s, i) =>
      buildSlideHtml(s.heading ? s : s.slidePrompt, style, i, slides.length, format)
    );
    const builderHtml = buildSlideViewer(title, slideHtmls);
    _sideChannel.builderContent = { title, code: builderHtml };

    return `Deck "${title}" generated successfully with ${rendered.length} ${format} slides. The user can see the slides in the chat and edit them in the Builder panel. Do NOT describe the slides in detail — they are already visible.\n__DECK_CAROUSEL__${encoded}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[generateDeckTool]", err);
    return `Content generation error: ${msg}`;
  }
}

// ─── Builder React Code Generator ────────────────────────────────────────────

/**
 * Wraps an array of individual slide HTMLs into a single interactive viewer page.
 * Each slide is a full HTML document rendered inside the viewer, scaled to fit.
 */
function buildSlideViewer(title: string, slideHtmls: string[]): string {
  // Encode each slide HTML for use in the viewer
  const encodedSlides = slideHtmls.map(html =>
    Buffer.from(html).toString("base64")
  );
  const slidesJson = JSON.stringify(encodedSlides);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#0a0a0a;font-family:'Inter',system-ui,sans-serif;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;color:#fff}
  .viewer{width:100%;max-width:960px;position:relative}
  .slide-frame{width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#111;border:1px solid rgba(255,255,255,0.06)}
  .slide-frame iframe{width:100%;height:100%;border:none;pointer-events:none}
  .nav{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:16px}
  .nav button{padding:8px 20px;background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.7);border:1px solid rgba(255,255,255,0.1);border-radius:8px;cursor:pointer;font-size:13px;font-weight:500;font-family:inherit;transition:all 0.15s}
  .nav button:hover:not(:disabled){background:rgba(255,255,255,0.1);color:#fff}
  .nav button:disabled{opacity:0.25;cursor:default}
  .counter{font-size:12px;color:rgba(255,255,255,0.35);min-width:60px;text-align:center;font-variant-numeric:tabular-nums}
  .dots{display:flex;gap:6px;margin-top:12px;justify-content:center}
  .dots button{height:6px;border-radius:3px;border:none;cursor:pointer;transition:all 0.2s;background:rgba(255,255,255,0.15)}
  .dots button.active{background:#6366f1;width:20px}
</style>
</head>
<body>
<div class="viewer">
  <div class="slide-frame"><iframe id="frame" sandbox="allow-same-origin"></iframe></div>
  <div class="nav">
    <button id="prev" onclick="go(-1)">&#8592; Prev</button>
    <span class="counter" id="counter"></span>
    <button id="next" onclick="go(1)">Next &#8594;</button>
  </div>
  <div class="dots" id="dots"></div>
</div>
<script>
var slides=${slidesJson};
var idx=0;
function render(){
  var html=atob(slides[idx]);
  var frame=document.getElementById("frame");
  frame.srcdoc=html;
  document.getElementById("counter").textContent=(idx+1)+" / "+slides.length;
  document.getElementById("prev").disabled=idx===0;
  document.getElementById("next").disabled=idx===slides.length-1;
  var d=document.getElementById("dots");d.innerHTML="";
  slides.forEach(function(_,i){
    var b=document.createElement("button");
    b.style.width=(i===idx?"20px":"6px");
    if(i===idx)b.className="active";
    b.onclick=function(){idx=i;render();};
    d.appendChild(b);
  });
}
function go(d){idx=Math.max(0,Math.min(slides.length-1,idx+d));render();}
render();
</script>
</body>
</html>`;
}

// ─── Agent Server Tool Executors ─────────────────────────────────────────────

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
    return "Agent server is not configured (CRON_BRIDGE_URL not set).";
  }

  try {
    console.log(`[triggerAgentTool] triggering ${agent} (${jobName})`);
    const result = await runCronJobs([jobName]);

    if (result.ok) {
      const queued = result.queued || 1;
      return `Agent "${agent}" triggered successfully. ${queued} job(s) queued. The agent will check for tasks and begin working.${result.batchId ? ` Batch ID: ${result.batchId}` : ""}`;
    } else {
      return `Failed to trigger ${agent}: ${JSON.stringify(result)}`;
    }
  } catch (err) {
    console.error("[triggerAgentTool]", err);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("CRON_BRIDGE_URL") || msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return "Cannot reach the agent server. It may be temporarily unavailable.";
    }
    return `Failed to trigger ${agent}: ${msg}`;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function listAgentJobsTool(): Promise<string> {
  if (!process.env.CRON_BRIDGE_URL) {
    return "Agent server is not configured (CRON_BRIDGE_URL not set).";
  }

  try {
    const result = await listCronJobs();
    const jobs = result.jobs || [];

    if (jobs.length === 0) {
      return "No scheduled jobs found. The agents may need to be set up via /api/ops/cron-sync.";
    }

    return `${jobs.length} scheduled jobs:\n\n` + jobs.map((j, i) => {
      return `${i + 1}. ${j.name || "Unnamed"}${j.id ? ` (ID: ${j.id})` : ""}`;
    }).join("\n");
  } catch (err) {
    console.error("[listAgentJobsTool]", err);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return "Cannot reach the agent server. It may be temporarily unavailable.";
    }
    return `Failed to list jobs: ${msg}`;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function serverHealthTool(): Promise<string> {
  const bridgeUrl = process.env.CRON_BRIDGE_URL;
  if (!bridgeUrl) {
    return "Agent server is not configured (CRON_BRIDGE_URL not set).";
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
      return `Agent server at ${baseUrl} is not responding (timeout after 5s). It may be temporarily unavailable.`;
    }
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return `Cannot connect to agent server at ${baseUrl}. It appears to be offline.`;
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

// ─── Stripe Deal Executors ────────────────────────────────────────────────────

async function stripeCreatePaymentLink(_ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = process.env.STRIPE_SECRET_KEY;
  if (!token) return "Stripe is not configured. STRIPE_SECRET_KEY is missing from environment variables.";

  const amount = args.amount as number;
  const company = (args.company as string) || "Client";
  const dealId = (args.deal_id as string) || "manual";
  const description = (args.description as string) || `Payment for ${company}`;

  try {
    const res = await fetch("https://api.stripe.com/v1/prices", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        unit_amount: String(Math.round(amount * 100)),
        currency: "usd",
        "product_data[name]": description,
        "product_data[metadata][deal_id]": dealId,
      }),
    });
    const price = await res.json();
    if (price.error) return `Stripe error: ${price.error.message}`;

    const linkRes = await fetch("https://api.stripe.com/v1/payment_links", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        "line_items[0][price]": price.id,
        "line_items[0][quantity]": "1",
        "metadata[deal_id]": dealId,
        "metadata[source]": "ultron_deals",
      }),
    });
    const link = await linkRes.json();
    if (link.error) return `Stripe error: ${link.error.message}`;

    return `Payment link created for ${company}:\n\nAmount: $${amount.toLocaleString()}\nURL: ${link.url}\n\nShare this link with the client to collect payment.`;
  } catch (err) {
    return `Error creating payment link: ${err instanceof Error ? err.message : "unknown error"}`;
  }
}

async function stripeCreateInvoice(_ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = process.env.STRIPE_SECRET_KEY;
  if (!token) return "Stripe is not configured. STRIPE_SECRET_KEY is missing from environment variables.";

  const email = args.email as string;
  const name = (args.name as string) || undefined;
  const items = args.items as Array<{ description: string; amount: number }>;
  const daysUntilDue = (args.days_until_due as number) || 30;
  const shouldSend = args.send !== false;

  if (!email || !items?.length) return "Error: email and items are required.";

  // ── Stripe idempotency ──
  // Derive a stable key from (email, deal, items, days). If the model retries
  // or the chat loop re-runs (which caused our double-NXT-0028/NXT-0029
  // embarrassment), Stripe will short-circuit and return the SAME invoice
  // instead of creating a new one. Key lives for 24h in Stripe's cache.
  const dealId = (args.deal_id as string) || "";
  const itemsSig = items
    .map((i) => `${i.description}|${Math.round(i.amount * 100)}`)
    .join("~");
  const idemSeed = `invoice|${email}|${dealId}|${itemsSig}|${daysUntilDue}|${shouldSend ? 1 : 0}`;
  const idemKey = "ultron_" + crypto.createHash("sha256").update(idemSeed).digest("hex").slice(0, 48);

  try {
    // Find or create customer (search is GET — idempotent by nature)
    const searchRes = await fetch(`https://api.stripe.com/v1/customers?email=${encodeURIComponent(email)}&limit=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const searchData = await searchRes.json();
    let customerId: string;

    if (searchData.data?.length > 0) {
      customerId = searchData.data[0].id;
    } else {
      const createParams = new URLSearchParams({ email });
      if (name) createParams.set("name", name);
      const createRes = await fetch("https://api.stripe.com/v1/customers", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/x-www-form-urlencoded",
          "Idempotency-Key": `${idemKey}_cust`,
        },
        body: createParams,
      });
      const customer = await createRes.json();
      if (customer.error) return `Stripe error creating customer: ${customer.error.message}`;
      customerId = customer.id;
    }

    // Create invoice items (each gets its own stable idempotency key)
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      await fetch("https://api.stripe.com/v1/invoiceitems", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/x-www-form-urlencoded",
          "Idempotency-Key": `${idemKey}_item_${idx}`,
        },
        body: new URLSearchParams({
          customer: customerId,
          amount: String(Math.round(item.amount * 100)),
          currency: "usd",
          description: item.description,
        }),
      });
    }

    // Create invoice
    const invRes = await fetch("https://api.stripe.com/v1/invoices", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": `${idemKey}_inv`,
      },
      body: new URLSearchParams({
        customer: customerId,
        collection_method: "send_invoice",
        days_until_due: String(daysUntilDue),
        auto_advance: "true",
        "metadata[source]": "ultron_deals",
        "metadata[deal_id]": dealId,
        "metadata[ultron_idempotency]": idemKey,
      }),
    });
    const invoice = await invRes.json();
    if (invoice.error) return `Stripe error creating invoice: ${invoice.error.message}`;

    // Finalize (idempotent by Stripe — safe to retry)
    await fetch(`https://api.stripe.com/v1/invoices/${invoice.id}/finalize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Idempotency-Key": `${idemKey}_final`,
      },
    });

    // Send if requested
    if (shouldSend) {
      await fetch(`https://api.stripe.com/v1/invoices/${invoice.id}/send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Idempotency-Key": `${idemKey}_send`,
        },
      });
    }

    const totalAmount = items.reduce((s, i) => s + i.amount, 0);
    return `Invoice created and ${shouldSend ? "sent" : "drafted"}:\n\nTo: ${name || email} (${email})\nAmount: $${totalAmount.toLocaleString()}\nDue: Net ${daysUntilDue} days\nItems: ${items.map(i => `${i.description} — $${i.amount}`).join(", ")}\nInvoice URL: ${invoice.hosted_invoice_url || "pending"}\nID: ${invoice.id}`;
  } catch (err) {
    return `Error creating invoice: ${err instanceof Error ? err.message : "unknown error"}`;
  }
}

async function stripeCreateSubscription(_ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const token = process.env.STRIPE_SECRET_KEY;
  if (!token) return "Stripe is not configured. STRIPE_SECRET_KEY is missing from environment variables.";

  const email = args.email as string;
  const name = (args.name as string) || undefined;
  const amount = args.amount as number;
  const interval = (args.interval as string) || "month";
  const productName = (args.product_name as string) || "Subscription";
  const trialDays = args.trial_days as number | undefined;

  if (!email || !amount) return "Error: email and amount are required.";

  try {
    // Find or create customer
    const searchRes = await fetch(`https://api.stripe.com/v1/customers?email=${encodeURIComponent(email)}&limit=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const searchData = await searchRes.json();
    let customerId: string;

    if (searchData.data?.length > 0) {
      customerId = searchData.data[0].id;
    } else {
      const createParams = new URLSearchParams({ email });
      if (name) createParams.set("name", name);
      const createRes = await fetch("https://api.stripe.com/v1/customers", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: createParams,
      });
      const customer = await createRes.json();
      if (customer.error) return `Stripe error: ${customer.error.message}`;
      customerId = customer.id;
    }

    // Create price
    const priceRes = await fetch("https://api.stripe.com/v1/prices", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        unit_amount: String(Math.round(amount * 100)),
        currency: "usd",
        "recurring[interval]": interval,
        "product_data[name]": productName,
      }),
    });
    const price = await priceRes.json();
    if (price.error) return `Stripe error: ${price.error.message}`;

    // Create subscription
    const subParams = new URLSearchParams({
      customer: customerId,
      "items[0][price]": price.id,
      "metadata[source]": "ultron_deals",
      "metadata[deal_id]": (args.deal_id as string) || "",
    });
    if (trialDays) subParams.set("trial_period_days", String(trialDays));

    const subRes = await fetch("https://api.stripe.com/v1/subscriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: subParams,
    });
    const sub = await subRes.json();
    if (sub.error) return `Stripe error: ${sub.error.message}`;

    const renewDate = new Date(sub.current_period_end * 1000).toISOString().slice(0, 10);
    return `Subscription created:\n\nCustomer: ${name || email}\nAmount: $${amount}/${interval}\nProduct: ${productName}\nStatus: ${sub.status}${trialDays ? `\nTrial: ${trialDays} days` : ""}\nRenews: ${renewDate}\nSubscription ID: ${sub.id}`;
  } catch (err) {
    return `Error creating subscription: ${err instanceof Error ? err.message : "unknown error"}`;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function stripeRevenueMetrics(_ctx: ToolContext): Promise<string> {
  const token = process.env.STRIPE_SECRET_KEY;
  if (!token) return "Stripe is not configured. STRIPE_SECRET_KEY is missing from environment variables.";

  try {
    // Get active subscriptions for MRR
    const subsRes = await fetch("https://api.stripe.com/v1/subscriptions?status=active&limit=100", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const subsData = await subsRes.json();
    const activeSubs = subsData.data || [];

    let mrr = 0;
    for (const sub of activeSubs) {
      for (const item of (sub.items?.data || [])) {
        const amt = (item.price?.unit_amount || 0) / 100;
        if (item.price?.recurring?.interval === "year") {
          mrr += amt / 12;
        } else {
          mrr += amt;
        }
      }
    }

    // Past due subscriptions
    const pastDueRes = await fetch("https://api.stripe.com/v1/subscriptions?status=past_due&limit=100", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const pastDueData = await pastDueRes.json();

    // Recent charges (30 days)
    const thirtyDaysAgo = Math.floor(Date.now() / 1000) - 30 * 86400;
    const chargesRes = await fetch(`https://api.stripe.com/v1/charges?limit=100&created[gte]=${thirtyDaysAgo}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const chargesData = await chargesRes.json();
    const charges = chargesData.data || [];
    const collected = charges.filter((c: { status: string }) => c.status === "succeeded").reduce((s: number, c: { amount: number }) => s + c.amount / 100, 0);

    // Outstanding invoices
    const invRes = await fetch("https://api.stripe.com/v1/invoices?status=open&limit=100", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const invData = await invRes.json();
    const outstanding = (invData.data || []).reduce((s: number, i: { amount_remaining: number }) => s + (i.amount_remaining || 0) / 100, 0);

    return [
      "Revenue Metrics",
      "",
      `MRR: $${mrr.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `ARR: $${(mrr * 12).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `Collected (30d): $${collected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `Outstanding: $${outstanding.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `Active Subscriptions: ${activeSubs.length}`,
      `Past Due: ${(pastDueData.data || []).length}`,
      "",
      `Last 30 days: ${charges.filter((c: { status: string }) => c.status === "succeeded").length} successful payments`,
    ].join("\n");
  } catch (err) {
    return `Error fetching metrics: ${err instanceof Error ? err.message : "unknown error"}`;
  }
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

// ─── CRM Advanced Tool Executors ────────────────────────────────────────────

async function crmSaveLead(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const name = (args.name as string) || "";
  const email = (args.email as string) || null;
  if (!name && !email) return "Error: at least name or email is required.";

  const leadData: Record<string, unknown> = {
    user_id: ctx.userId,
    name: name || null,
    email,
    title: (args.title as string) || null,
    company: (args.company as string) || null,
    company_domain: (args.company_domain as string) || null,
    industry: (args.industry as string) || null,
    company_size: (args.company_size as string) || null,
    location: (args.location as string) || null,
    linkedin_url: (args.linkedin_url as string) || null,
    phone: (args.phone as string) || null,
    score: (args.score as number) || 0,
    status: (args.status as string) || "new",
    source: (args.source as string) || "ultron_research",
    notes: (args.notes as string) || null,
    research_summary: (args.research_summary as string) || null,
  };

  // Check for existing lead with same email to avoid duplicates
  if (email) {
    const { data: existing } = await ctx.supabase
      .from("leads")
      .select("id, name, email, company")
      .eq("user_id", ctx.userId)
      .eq("email", email)
      .maybeSingle();

    if (existing) {
      // Update existing lead with any new non-null fields
      const updates: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(leadData)) {
        if (key === "user_id" || key === "email") continue;
        if (value != null && value !== "") updates[key] = value;
      }
      if (Object.keys(updates).length > 0) {
        await ctx.supabase.from("leads").update(updates).eq("id", existing.id);
      }
      return `Lead already exists and was updated: ${existing.name || existing.email} (${existing.company || "—"})\nID: ${existing.id}`;
    }
  }

  const { data, error } = await ctx.supabase
    .from("leads")
    .insert(leadData)
    .select("id, name, email, company, score, status")
    .single();

  if (error) {
    console.error("[crmSaveLead]", error.message);
    return `Error saving lead: ${error.message}`;
  }

  // Log activity
  await ctx.supabase.from("crm_activities").insert({
    user_id: ctx.userId,
    lead_id: data.id,
    type: "system",
    title: "Lead created by Ultron",
    description: args.source ? `Source: ${args.source}` : "Saved from research/search",
  });

  // ── Purge demo data now that a real lead exists ──
  const DEMO_COMPANIES = [
    "TechFlow",
    "FinPulse",
    "CloudServe",
    "GrowthMetrics",
    "DataWeave AI",
    "Nova Innovations",
    "BrandForge",
  ];
  const DEMO_SEQUENCE_NAMES = [
    "Cold Outreach - SaaS",
    "Warm Intro Follow-up",
  ];

  try {
    // Delete demo leads by known company names
    await ctx.supabase
      .from("leads")
      .delete()
      .eq("user_id", ctx.userId)
      .in("company", DEMO_COMPANIES);

    // Delete demo sequences by known names
    await ctx.supabase
      .from("crm_sequences")
      .delete()
      .eq("user_id", ctx.userId)
      .in("name", DEMO_SEQUENCE_NAMES);
  } catch (purgeErr) {
    // Non-fatal — log but don't block the success response
    console.error("[crmSaveLead] demo purge error:", purgeErr);
  }

  return `Lead saved to CRM successfully.\nID: ${data.id}\nName: ${data.name || "—"}\nEmail: ${data.email || "—"}\nCompany: ${data.company || "—"}\nScore: ${data.score}\nStatus: ${data.status}`;
}

async function crmLogActivity(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const leadId = args.lead_id as string;
  const type = args.type as string;
  const title = args.title as string;
  if (!leadId || !type || !title) return "Error: lead_id, type, and title are required.";

  const { data, error } = await ctx.supabase
    .from("crm_activities")
    .insert({
      user_id: ctx.userId,
      lead_id: leadId,
      type,
      title,
      description: (args.description as string) || null,
      metadata: (args.metadata as Record<string, unknown>) || null,
    })
    .select()
    .single();

  if (error) {
    console.error("[crmLogActivity]", error.message);
    return `Error logging activity: ${error.message}`;
  }

  return `Activity logged: "${title}" (${type}) on lead ${leadId}\nID: ${data.id}`;
}

async function crmManageTasks(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const action = (args.action as string) || "list";

  if (action === "list") {
    const dealId = args.deal_id as string;
    if (!dealId) return "Error: deal_id is required for listing tasks.";

    const { data, error } = await ctx.supabase
      .from("crm_tasks")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("deal_id", dealId)
      .order("due_date", { ascending: true });

    if (error) return `Error: ${error.message}`;
    if (!data || data.length === 0) return "No tasks found for this deal.";

    return `Found ${data.length} tasks:\n` + data.map((t: Record<string, unknown>, i: number) => {
      const completed = t.completed ? "✓" : "○";
      const due = t.due_date ? ` | Due: ${(t.due_date as string).slice(0, 10)}` : "";
      return `${i + 1}. ${completed} ${t.title} [${(t.priority as string || "medium").toUpperCase()}]${due}`;
    }).join("\n");
  }

  if (action === "create") {
    const dealId = args.deal_id as string;
    const title = args.title as string;
    if (!dealId || !title) return "Error: deal_id and title are required.";

    const { data, error } = await ctx.supabase
      .from("crm_tasks")
      .insert({
        user_id: ctx.userId,
        deal_id: dealId,
        title,
        description: (args.description as string) || null,
        due_date: (args.due_date as string) || null,
        priority: (args.priority as string) || "medium",
      })
      .select()
      .single();

    if (error) return `Error: ${error.message}`;
    return `Task created: "${title}"\nID: ${data.id}\nPriority: ${data.priority}\nDue: ${data.due_date || "none"}`;
  }

  if (action === "update") {
    const id = args.task_id as string;
    if (!id) return "Error: task_id is required for update.";

    const updates: Record<string, unknown> = {};
    if (args.completed !== undefined) updates.completed = args.completed;
    if (args.title) updates.title = args.title;
    if (args.due_date) updates.due_date = args.due_date;
    if (args.priority) updates.priority = args.priority;

    const { data, error } = await ctx.supabase
      .from("crm_tasks")
      .update(updates)
      .eq("id", id)
      .eq("user_id", ctx.userId)
      .select()
      .single();

    if (error) return `Error: ${error.message}`;
    return `Task updated: "${data.title}" — completed: ${data.completed}, priority: ${data.priority}`;
  }

  return `Unknown action: ${action}. Use list, create, or update.`;
}

async function showSequenceBuilder(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const { supabase: db, userId } = ctx;
  const defaults = (args.defaults as Record<string, unknown>) || {};

  const { data: senders } = await db
    .from("brevo_senders")
    .select("id, sender_email, sender_name, status")
    .eq("user_id", userId)
    .neq("status", "rejected")
    .order("is_default", { ascending: false });

  const payload = {
    senders: (senders || []).map((s: Record<string, unknown>) => ({
      id: String(s.id),
      email: String(s.sender_email),
      name: s.sender_name ? String(s.sender_name) : undefined,
    })),
    defaults: {
      goal: (defaults.goal as string) || "cold_outreach",
      steps: (defaults.steps as number) || 5,
      timeline: (defaults.timeline as string) || "2_weeks",
      tone: (defaults.tone as string) || "professional",
    },
  };

  const marker = `__SEQUENCE_BUILDER__${Buffer.from(JSON.stringify(payload)).toString("base64")}`;
  return `Sequence builder opened — ${payload.senders.length} verified sender${payload.senders.length === 1 ? "" : "s"} available.\n${marker}`;
}

async function crmEmailSequences(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const action = (args.action as string) || "list";

  if (action === "list") {
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false });

    if (error) return `Error: ${error.message}`;
    if (!data || data.length === 0) return "No email sequences found.";

    return `Found ${data.length} sequence${data.length === 1 ? "" : "s"}:\n\n` + data.map((s: Record<string, unknown>, i: number) => {
      const steps = (s.steps as unknown[]) || [];
      const status = ((s.status as string) || "draft").toUpperCase();
      return `  ${i + 1}. ${s.name}\n     ID: ${s.id}\n     [${status}] · ${steps.length} steps · ${s.enrolled_count || 0} enrolled · ${s.reply_count || 0} replies`;
    }).join("\n\n");
  }

  if (action === "create" || action === "update") {
    const name = args.name as string;
    const steps = args.steps as unknown[];
    if (!name || !steps) return "Error: name and steps are required.";

    const seqData: Record<string, unknown> = {
      user_id: ctx.userId,
      name,
      steps,
      status: (args.status as string) || "draft",
    };
    if (args.exit_on_reply !== undefined) seqData.exit_on_reply = Boolean(args.exit_on_reply);
    if (args.sender_id) seqData.sender_id = args.sender_id;
    if (Array.isArray(args.sender_ids)) seqData.sender_ids = args.sender_ids;

    if (action === "update" && args.sequence_id) {
      const updatePayload: Record<string, unknown> = { name, steps, status: seqData.status };
      if (args.exit_on_reply !== undefined) updatePayload.exit_on_reply = Boolean(args.exit_on_reply);
      if (args.sender_id !== undefined) updatePayload.sender_id = args.sender_id;
      if (Array.isArray(args.sender_ids)) updatePayload.sender_ids = args.sender_ids;
      const { data, error } = await ctx.supabase
        .from("crm_sequences")
        .update(updatePayload)
        .eq("id", args.sequence_id)
        .eq("user_id", ctx.userId)
        .select()
        .single();
      if (error) return `Error: ${error.message}`;
      return `Sequence updated: "${data.name}" (${data.id})`;
    }

    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .insert(seqData)
      .select()
      .single();
    if (error) return `Error: ${error.message}`;
    return `Sequence created: "${data.name}"\nID: ${data.id}\nSteps: ${(steps as unknown[]).length}`;
  }

  if (action === "set_exit_on_reply") {
    const sequenceId = args.sequence_id as string;
    if (!sequenceId || args.exit_on_reply === undefined) return "Error: sequence_id and exit_on_reply are required.";
    const value = Boolean(args.exit_on_reply);
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .update({ exit_on_reply: value })
      .eq("id", sequenceId)
      .eq("user_id", ctx.userId)
      .select("name")
      .single();
    if (error || !data) return `Error: ${error?.message || "Sequence not found."}`;
    return `Sequence "${data.name}" will ${value ? "exit" : "NOT exit"} on reply.`;
  }

  if (action === "mark_replied") {
    const sequenceId = args.sequence_id as string;
    const leadId = args.lead_id as string;
    if (!sequenceId || !leadId) return "Error: sequence_id and lead_id are required.";
    const { data, error } = await ctx.supabase
      .from("crm_sequence_enrollments")
      .update({ replied_at: new Date().toISOString() })
      .eq("user_id", ctx.userId)
      .eq("sequence_id", sequenceId)
      .eq("lead_id", leadId)
      .is("replied_at", null)
      .select("id");
    if (error) return `Error: ${error.message}`;
    const count = (data || []).length;
    if (count === 0) return "No enrollment found for that lead (or already marked replied).";
    const { data: seqRow } = await ctx.supabase
      .from("crm_sequences")
      .select("reply_count, name")
      .eq("id", sequenceId)
      .eq("user_id", ctx.userId)
      .single();
    if (seqRow) {
      await ctx.supabase
        .from("crm_sequences")
        .update({ reply_count: (seqRow.reply_count as number || 0) + count })
        .eq("id", sequenceId)
        .eq("user_id", ctx.userId);
    }
    return `Marked reply on ${count} enrollment(s) in "${seqRow?.name || sequenceId}". Sequence will exit on next cron tick (if exit_on_reply is on).`;
  }

  if (action === "enroll") {
    const sequenceId = args.sequence_id as string;
    const leadIds = args.lead_ids as string[];
    if (!sequenceId || !leadIds?.length) return "Error: sequence_id and lead_ids are required.";

    const enrollments = leadIds.map((lid: string) => ({
      user_id: ctx.userId,
      sequence_id: sequenceId,
      lead_id: lid,
      status: "active",
      current_step: 0,
      next_send_at: new Date().toISOString(),
    }));

    const { data, error } = await ctx.supabase
      .from("crm_sequence_enrollments")
      .insert(enrollments)
      .select();

    if (error) return `Error: ${error.message}`;
    return `Enrolled ${(data || []).length} leads in sequence ${sequenceId}.`;
  }

  if (action === "activate" || action === "pause") {
    const sequenceId = args.sequence_id as string;
    if (!sequenceId) return "Error: sequence_id is required.";

    const newStatus = action === "activate" ? "active" : "paused";
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .update({ status: newStatus })
      .eq("id", sequenceId)
      .eq("user_id", ctx.userId)
      .select()
      .single();

    if (error) return `Error: ${error.message}`;
    return `Sequence "${data.name}" is now ${newStatus.toUpperCase()}.`;
  }

  if (action === "get") {
    const sequenceId = args.sequence_id as string;
    if (!sequenceId) return "Error: sequence_id is required.";
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId)
      .single();
    if (error || !data) return "Sequence not found.";
    const steps = ((data.steps as unknown[]) || []).map((s) => s as Record<string, unknown>);
    const stepsText = steps
      .map((s) => {
        const order = s.order as number;
        const type = s.type as string;
        const delay = (s.delay_days as number | undefined) ?? 0;
        if (type === "wait") return `  ${order}. WAIT · ${delay} day(s)`;
        const subject = (s.subject as string | undefined) || "(no subject)";
        const body = (s.body as string | undefined) || "";
        const bodyPreview = body.length > 600 ? body.slice(0, 600) + "…" : body;
        return `  ${order}. EMAIL · Day ${delay}\n     Subject: ${subject}\n     Body: ${bodyPreview}`;
      })
      .join("\n");
    const status = ((data.status as string) || "draft").toUpperCase();
    return `Sequence "${data.name}" (${data.id}):\n  [${status}] · ${steps.length} steps\n\nSteps:\n${stepsText}`;
  }

  if (action === "add_step") {
    const sequenceId = args.sequence_id as string;
    const step = args.step as Record<string, unknown> | undefined;
    const afterOrder = args.after_order as number | undefined;
    if (!sequenceId || !step) return "Error: sequence_id and step are required.";
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId)
      .single();
    if (error || !data) return "Error: Sequence not found.";
    const steps = ((data.steps as unknown[]) || []).map((s) => s as Record<string, unknown>);
    let insertIndex = steps.length;
    if (afterOrder !== undefined) {
      const idx = steps.findIndex((s) => (s.order as number) === afterOrder);
      if (idx === -1) return `Error: No step with order ${afterOrder}.`;
      insertIndex = idx + 1;
    }
    steps.splice(insertIndex, 0, step);
    const renumbered = steps.map((s, i) => ({ ...s, order: i }));
    const upd = await ctx.supabase
      .from("crm_sequences")
      .update({ steps: renumbered })
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId);
    if (upd.error) return `Error: ${upd.error.message}`;
    return `Step added to "${data.name}". Now ${renumbered.length} steps.`;
  }

  if (action === "update_step") {
    const sequenceId = args.sequence_id as string;
    const stepOrder = args.step_order as number | undefined;
    const patch = args.step as Record<string, unknown> | undefined;
    if (!sequenceId || stepOrder === undefined || !patch) return "Error: sequence_id, step_order, and step are required.";
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId)
      .single();
    if (error || !data) return "Error: Sequence not found.";
    const steps = ((data.steps as unknown[]) || []).map((s) => s as Record<string, unknown>);
    const idx = steps.findIndex((s) => (s.order as number) === stepOrder);
    if (idx === -1) return `Error: No step with order ${stepOrder}.`;
    const { order: _ignore, ...rest } = patch;
    void _ignore;
    steps[idx] = { ...steps[idx], ...rest };
    const upd = await ctx.supabase
      .from("crm_sequences")
      .update({ steps })
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId);
    if (upd.error) return `Error: ${upd.error.message}`;
    return `Step ${stepOrder} updated in "${data.name}".`;
  }

  if (action === "remove_step") {
    const sequenceId = args.sequence_id as string;
    const stepOrder = args.step_order as number | undefined;
    if (!sequenceId || stepOrder === undefined) return "Error: sequence_id and step_order are required.";
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId)
      .single();
    if (error || !data) return "Error: Sequence not found.";
    const steps = ((data.steps as unknown[]) || []).map((s) => s as Record<string, unknown>);
    const idx = steps.findIndex((s) => (s.order as number) === stepOrder);
    if (idx === -1) return `Error: No step with order ${stepOrder}.`;
    steps.splice(idx, 1);
    const renumbered = steps.map((s, i) => ({ ...s, order: i }));
    const upd = await ctx.supabase
      .from("crm_sequences")
      .update({ steps: renumbered })
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId);
    if (upd.error) return `Error: ${upd.error.message}`;
    return `Step ${stepOrder} removed. Now ${renumbered.length} steps.`;
  }

  if (action === "reorder_steps") {
    const sequenceId = args.sequence_id as string;
    const newOrder = args.new_order as number[] | undefined;
    if (!sequenceId || !Array.isArray(newOrder)) return "Error: sequence_id and new_order (number[]) are required.";
    const { data, error } = await ctx.supabase
      .from("crm_sequences")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId)
      .single();
    if (error || !data) return "Error: Sequence not found.";
    const steps = ((data.steps as unknown[]) || []).map((s) => s as Record<string, unknown>);
    if (newOrder.length !== steps.length) return `Error: new_order has ${newOrder.length} entries but sequence has ${steps.length} steps.`;
    const existingOrders = new Set(steps.map((s) => s.order as number));
    for (const o of newOrder) {
      if (!existingOrders.has(o)) return `Error: new_order contains ${o} which is not an existing step order.`;
    }
    if (new Set(newOrder).size !== newOrder.length) return "Error: new_order contains duplicates.";
    const byOrder = new Map(steps.map((s) => [s.order as number, s]));
    const reordered = newOrder.map((o, i) => ({ ...(byOrder.get(o) as Record<string, unknown>), order: i }));
    const upd = await ctx.supabase
      .from("crm_sequences")
      .update({ steps: reordered })
      .eq("user_id", ctx.userId)
      .eq("id", sequenceId);
    if (upd.error) return `Error: ${upd.error.message}`;
    return `Steps reordered in "${data.name}".`;
  }

  return `Unknown action: ${action}. Use list, get, create, update, enroll, activate, pause, add_step, update_step, remove_step, or reorder_steps.`;
}

async function crmSegments(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const action = (args.action as string) || "list";

  if (action === "list") {
    const { data, error } = await ctx.supabase
      .from("crm_segments")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false });

    if (error) return `Error: ${error.message}`;
    if (!data || data.length === 0) return "No segments found.";

    return `Found ${data.length} segments:\n` + data.map((s: Record<string, unknown>, i: number) => {
      const filters = (s.filters as unknown[]) || [];
      return `${i + 1}. "${s.name}" [${s.match_type}] — ${filters.length} filters, ${s.lead_count || 0} leads`;
    }).join("\n");
  }

  if (action === "create" || action === "update") {
    const name = args.name as string;
    const filters = args.filters as unknown[];
    const matchType = (args.match_type as string) || "all";
    if (!name || !filters) return "Error: name and filters are required.";

    const segData: Record<string, unknown> = {
      user_id: ctx.userId,
      name,
      description: (args.description as string) || null,
      filters,
      match_type: matchType,
    };

    if (action === "update" && args.segment_id) {
      const { data, error } = await ctx.supabase
        .from("crm_segments")
        .update({ name, description: segData.description, filters, match_type: matchType })
        .eq("id", args.segment_id)
        .eq("user_id", ctx.userId)
        .select()
        .single();
      if (error) return `Error: ${error.message}`;
      return `Segment updated: "${data.name}" (${data.id})`;
    }

    const { data, error } = await ctx.supabase
      .from("crm_segments")
      .insert(segData)
      .select()
      .single();
    if (error) return `Error: ${error.message}`;
    return `Segment created: "${data.name}"\nID: ${data.id}\nFilters: ${(filters as unknown[]).length}\nMatch: ${matchType}`;
  }

  if (action === "preview") {
    const filters = args.filters as Array<{ field: string; operator: string; value: unknown }>;
    const matchType = (args.match_type as string) || "all";
    if (!filters) return "Error: filters are required for preview.";

    // Build query to count matching leads
    let query = ctx.supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ctx.userId);

    for (const f of filters) {
      switch (f.operator) {
        case "eq": query = query.eq(f.field, f.value); break;
        case "neq": query = query.neq(f.field, f.value); break;
        case "gt": query = query.gt(f.field, f.value); break;
        case "gte": query = query.gte(f.field, f.value); break;
        case "lt": query = query.lt(f.field, f.value); break;
        case "lte": query = query.lte(f.field, f.value); break;
        case "contains": query = query.ilike(f.field, `%${f.value}%`); break;
        case "starts_with": query = query.ilike(f.field, `${f.value}%`); break;
        case "is_null": query = query.is(f.field, null); break;
        case "is_not_null": query = query.not(f.field, "is", null); break;
        default: query = query.eq(f.field, f.value);
      }
      if (matchType === "any") break; // For "any", we'd need OR logic — simplified here
    }

    const { count, error } = await query;
    if (error) return `Error: ${error.message}`;
    return `Segment preview: ${count || 0} leads match the filters.`;
  }

  return `Unknown action: ${action}. Use list, create, update, or preview.`;
}

async function crmWorkflows(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const action = (args.action as string) || "list";

  if (action === "list") {
    const { data, error } = await ctx.supabase
      .from("crm_workflows")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false });

    if (error) return `Error: ${error.message}`;
    if (!data || data.length === 0) return "No workflows found.";

    return `Found ${data.length} workflows:\n` + data.map((w: Record<string, unknown>, i: number) => {
      const actions = (w.actions as unknown[]) || [];
      const trigger = w.trigger as Record<string, unknown> | null;
      return `${i + 1}. "${w.name}" [${(w.status as string || "draft").toUpperCase()}] — trigger: ${trigger?.type || "none"}, ${actions.length} actions, ${w.run_count || 0} runs`;
    }).join("\n");
  }

  if (action === "create" || action === "update") {
    const name = args.name as string;
    const trigger = args.trigger as Record<string, unknown>;
    const actions = args.actions as unknown[];
    if (!name || !trigger || !actions) return "Error: name, trigger, and actions are required.";

    const wfData: Record<string, unknown> = {
      user_id: ctx.userId,
      name,
      trigger,
      actions,
      status: (args.status as string) || "draft",
    };

    if (action === "update" && args.workflow_id) {
      const { data, error } = await ctx.supabase
        .from("crm_workflows")
        .update({ name, trigger, actions, status: wfData.status })
        .eq("id", args.workflow_id)
        .eq("user_id", ctx.userId)
        .select()
        .single();
      if (error) return `Error: ${error.message}`;
      return `Workflow updated: "${data.name}" (${data.id})`;
    }

    const { data, error } = await ctx.supabase
      .from("crm_workflows")
      .insert(wfData)
      .select()
      .single();
    if (error) return `Error: ${error.message}`;
    return `Workflow created: "${data.name}"\nID: ${data.id}\nTrigger: ${trigger.type}\nActions: ${(actions as unknown[]).length}\nStatus: ${data.status}`;
  }

  if (action === "activate" || action === "pause") {
    const workflowId = args.workflow_id as string;
    if (!workflowId) return "Error: workflow_id is required.";

    const newStatus = action === "activate" ? "active" : "paused";
    const { data, error } = await ctx.supabase
      .from("crm_workflows")
      .update({ status: newStatus })
      .eq("id", workflowId)
      .eq("user_id", ctx.userId)
      .select()
      .single();

    if (error) return `Error: ${error.message}`;
    return `Workflow "${data.name}" is now ${newStatus.toUpperCase()}.`;
  }

  return `Unknown action: ${action}. Use list, create, update, activate, or pause.`;
}

async function crmDeduplicate(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const action = (args.action as string) || "scan";

  if (action === "scan") {
    const { data: leads, error } = await ctx.supabase
      .from("leads")
      .select("id, name, email, company")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: true });

    if (error) return `Error: ${error.message}`;
    if (!leads || leads.length === 0) return "No leads to scan.";

    const emailGroups = new Map<string, typeof leads>();
    const nameGroups = new Map<string, typeof leads>();

    for (const lead of leads) {
      if (lead.email) {
        const key = lead.email.toLowerCase().trim();
        if (!emailGroups.has(key)) emailGroups.set(key, []);
        emailGroups.get(key)!.push(lead);
      }
      if (lead.name) {
        const key = lead.name.toLowerCase().trim();
        if (!nameGroups.has(key)) nameGroups.set(key, []);
        nameGroups.get(key)!.push(lead);
      }
    }

    const seen = new Set<string>();
    const duplicates: { field: string; leads: typeof leads }[] = [];

    Array.from(emailGroups.entries()).forEach(([email, group]) => {
      if (group.length < 2) return;
      const ids = group.map((l: { id: string }) => l.id).sort().join(",");
      if (seen.has(ids)) return;
      seen.add(ids);
      duplicates.push({ field: `email: ${email}`, leads: group });
    });

    Array.from(nameGroups.entries()).forEach(([n, group]) => {
      if (group.length < 2) return;
      const ids = group.map((l: { id: string }) => l.id).sort().join(",");
      if (seen.has(ids)) return;
      seen.add(ids);
      duplicates.push({ field: `name: ${n}`, leads: group });
    });

    if (duplicates.length === 0) return "No duplicate leads found. Your CRM is clean!";

    const lines = [`Found ${duplicates.length} duplicate group(s):`];
    for (const dup of duplicates.slice(0, 10)) {
      lines.push(`\n• Match on ${dup.field}:`);
      for (const l of dup.leads) {
        lines.push(`  - ${l.name || "—"} (${l.email || "—"}) @ ${l.company || "—"} [ID: ${l.id.slice(0, 8)}]`);
      }
    }
    if (duplicates.length > 10) lines.push(`\n... and ${duplicates.length - 10} more groups.`);
    lines.push("\nUse the merge action with keep_id and merge_ids to consolidate duplicates.");

    return lines.join("\n");
  }

  if (action === "merge") {
    const keepId = args.keep_id as string;
    const mergeIds = args.merge_ids as string[];
    if (!keepId || !mergeIds?.length) return "Error: keep_id and merge_ids are required.";

    // Get keep lead
    const { data: keepLead, error: keepError } = await ctx.supabase
      .from("leads")
      .select("*")
      .eq("id", keepId)
      .eq("user_id", ctx.userId)
      .single();

    if (keepError || !keepLead) return "Error: lead to keep not found.";

    // Get merge leads
    const { data: mergeLeads, error: mergeError } = await ctx.supabase
      .from("leads")
      .select("*")
      .in("id", mergeIds)
      .eq("user_id", ctx.userId);

    if (mergeError || !mergeLeads?.length) return "Error: merge leads not found.";

    // Fill null fields from merge leads
    const updates: Record<string, unknown> = {};
    const skipFields = new Set(["id", "user_id", "created_at", "updated_at"]);
    for (const ml of mergeLeads) {
      for (const [key, value] of Object.entries(ml)) {
        if (skipFields.has(key)) continue;
        if (value != null && keepLead[key] == null && updates[key] == null) {
          updates[key] = value;
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await ctx.supabase.from("leads").update(updates).eq("id", keepId);
    }

    // Reassign activities
    await ctx.supabase
      .from("crm_activities")
      .update({ lead_id: keepId })
      .in("lead_id", mergeIds);

    // Delete merged leads
    await ctx.supabase.from("leads").delete().in("id", mergeIds);

    // Log merge activity
    await ctx.supabase.from("crm_activities").insert({
      user_id: ctx.userId,
      lead_id: keepId,
      type: "system",
      title: `Merged ${mergeLeads.length} duplicate lead(s)`,
      metadata: { merged_ids: mergeIds },
    });

    return `Merged ${mergeLeads.length} leads into ${keepLead.name || keepLead.email || keepId}. Activities reassigned, duplicates removed.`;
  }

  return `Unknown action: ${action}. Use scan or merge.`;
}

async function crmPipelineVelocity(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const days = (args.days as number) || 90;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const { data: deals, error } = await ctx.supabase
    .from("deals")
    .select("id, value, stage, status, created_at, updated_at")
    .eq("user_id", ctx.userId)
    .gte("created_at", since);

  if (error) return `Error: ${error.message}`;
  if (!deals || deals.length === 0) return `No deals found in the last ${days} days.`;

  const totalDeals = deals.length;
  const totalValue = deals.reduce((sum: number, d: Record<string, unknown>) => sum + (Number(d.value) || 0), 0);
  const wonDeals = deals.filter((d: Record<string, unknown>) => d.status === "won");
  const lostDeals = deals.filter((d: Record<string, unknown>) => d.status === "lost");
  const openDeals = deals.filter((d: Record<string, unknown>) => d.status === "open" || !d.status);
  const winRate = totalDeals > 0 ? ((wonDeals.length / (wonDeals.length + lostDeals.length)) * 100) || 0 : 0;
  const avgDealValue = totalDeals > 0 ? totalValue / totalDeals : 0;

  // Calculate avg cycle time for won deals
  let avgCycleTime = 0;
  if (wonDeals.length > 0) {
    const totalDays = wonDeals.reduce((sum: number, d: Record<string, unknown>) => {
      const created = new Date(d.created_at as string).getTime();
      const updated = new Date(d.updated_at as string).getTime();
      return sum + (updated - created) / (1000 * 60 * 60 * 24);
    }, 0);
    avgCycleTime = totalDays / wonDeals.length;
  }

  // Stage distribution
  const stages = new Map<string, { count: number; value: number }>();
  for (const d of openDeals) {
    const stage = (d.stage as string) || "unknown";
    const existing = stages.get(stage) || { count: 0, value: 0 };
    existing.count++;
    existing.value += Number(d.value) || 0;
    stages.set(stage, existing);
  }

  const lines = [
    `Pipeline Velocity Report (last ${days} days):`,
    ``,
    `Total deals: ${totalDeals}`,
    `Total pipeline value: $${totalValue.toLocaleString()}`,
    `Won: ${wonDeals.length} ($${wonDeals.reduce((s: number, d: Record<string, unknown>) => s + (Number(d.value) || 0), 0).toLocaleString()})`,
    `Lost: ${lostDeals.length}`,
    `Open: ${openDeals.length}`,
    `Win rate: ${winRate.toFixed(1)}%`,
    `Avg deal value: $${avgDealValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
    `Avg sales cycle: ${avgCycleTime.toFixed(1)} days`,
    ``,
    `Pipeline by stage:`,
  ];

  Array.from(stages.entries()).forEach(([stage, info]) => {
    lines.push(`  ${stage}: ${info.count} deals ($${info.value.toLocaleString()})`);
  });

  // Pipeline velocity formula: (# deals × win rate × avg deal value) / avg cycle time
  const velocity = avgCycleTime > 0
    ? (openDeals.length * (winRate / 100) * avgDealValue) / avgCycleTime
    : 0;
  lines.push(`\nPipeline velocity: $${velocity.toLocaleString(undefined, { maximumFractionDigits: 0 })}/day`);

  return lines.join("\n");
}

async function crmManageDeals(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const action = (args.action as string) || "list";

  if (action === "list") {
    let query = ctx.supabase.from("deals").select("*").eq("user_id", ctx.userId).order("created_at", { ascending: false });
    if (args.filter_stage) query = query.eq("stage", args.filter_stage as string);
    const { data, error } = await query.limit(50);
    if (error) return `Error listing deals: ${error.message}`;
    if (!data || data.length === 0) return "No deals found.";
    const lines = data.map((d: Record<string, unknown>) =>
      `• ${d.company || "Unknown"} — ${d.stage} — $${Number(d.value || 0).toLocaleString()} (${d.probability}%) — Contact: ${d.contact_name || "—"} ${d.contact_email ? `<${d.contact_email}>` : ""}`
    );
    return `Found ${data.length} deal(s):\n${lines.join("\n")}`;
  }

  if (action === "create") {
    const stageProbability: Record<string, number> = { discovery: 10, proposal: 25, negotiation: 50, verbal: 75, contract: 90, won: 100, lost: 0 };
    const stage = (args.stage as string) || "discovery";
    const company = (args.company as string) || null;
    const contactEmail = (args.contact_email as string) || null;

    // Dedup: check for existing deal with same company + contact in a non-terminal stage
    if (company || contactEmail) {
      let dupQuery = ctx.supabase
        .from("deals")
        .select("id, company, stage, value")
        .eq("user_id", ctx.userId)
        .not("stage", "in", "(won,lost)");
      if (company) dupQuery = dupQuery.ilike("company", company);
      if (contactEmail) dupQuery = dupQuery.ilike("contact_email", contactEmail);
      const { data: existing } = await dupQuery.limit(1);
      if (existing && existing.length > 0) {
        const dup = existing[0];
        return `Deal already exists: ${dup.company || "Unknown"} in ${dup.stage} stage ($${Number(dup.value || 0).toLocaleString()}). ID: ${dup.id}. Use action "update" to modify it instead of creating a duplicate.`;
      }
    }

    const row = {
      user_id: ctx.userId,
      lead_id: (args.lead_id as string) || null,
      company,
      contact_name: (args.contact_name as string) || null,
      contact_email: contactEmail,
      value: args.value != null ? Number(args.value) : null,
      stage,
      probability: stageProbability[stage] ?? 10,
      next_action: (args.next_action as string) || null,
      notes: (args.notes as string) || null,
      loss_reason: (args.loss_reason as string) || null,
    };
    const { data, error } = await ctx.supabase.from("deals").insert(row).select().single();
    if (error) return `Error creating deal: ${error.message}`;
    return `Deal created: ${data.company || "Unknown"} — ${data.stage} stage — $${Number(data.value || 0).toLocaleString()}. ID: ${data.id}`;
  }

  if (action === "update") {
    const dealId = args.deal_id as string;
    if (!dealId) return "Error: deal_id is required for update.";
    const updates: Record<string, unknown> = {};
    if (args.company != null) updates.company = args.company;
    if (args.contact_name != null) updates.contact_name = args.contact_name;
    if (args.contact_email != null) updates.contact_email = args.contact_email;
    if (args.value != null) updates.value = Number(args.value);
    if (args.stage != null) {
      updates.stage = args.stage;
      const stageProbability: Record<string, number> = { discovery: 10, proposal: 25, negotiation: 50, verbal: 75, contract: 90, won: 100, lost: 0 };
      updates.probability = stageProbability[args.stage as string] ?? 10;
    }
    if (args.next_action != null) updates.next_action = args.next_action;
    if (args.notes != null) updates.notes = args.notes;
    if (args.loss_reason != null) updates.loss_reason = args.loss_reason;
    if (args.lead_id != null) updates.lead_id = args.lead_id;
    if (Object.keys(updates).length === 0) return "Nothing to update.";
    const { error } = await ctx.supabase.from("deals").update(updates).eq("id", dealId).eq("user_id", ctx.userId);
    if (error) return `Error updating deal: ${error.message}`;
    return `Deal ${dealId} updated successfully.`;
  }

  if (action === "convert_lead") {
    const leadId = args.lead_id as string;
    if (!leadId) return "Error: lead_id is required for convert_lead.";
    const { data: lead, error: leadErr } = await ctx.supabase.from("leads").select("*").eq("id", leadId).eq("user_id", ctx.userId).single();
    if (leadErr || !lead) return `Error: Lead not found — ${leadErr?.message || "no data"}`;
    const stageProbability: Record<string, number> = { discovery: 10, proposal: 25, negotiation: 50, verbal: 75, contract: 90, won: 100, lost: 0 };
    const stage = (args.stage as string) || "discovery";
    const row = {
      user_id: ctx.userId,
      lead_id: leadId,
      company: (args.company as string) || lead.company || null,
      contact_name: (args.contact_name as string) || lead.name || null,
      contact_email: (args.contact_email as string) || lead.email || null,
      value: args.value != null ? Number(args.value) : null,
      stage,
      probability: stageProbability[stage] ?? 10,
      next_action: (args.next_action as string) || null,
      notes: (args.notes as string) || null,
    };
    const { data: deal, error: dealErr } = await ctx.supabase.from("deals").insert(row).select().single();
    if (dealErr) return `Error creating deal from lead: ${dealErr.message}`;
    // Update lead status to converted
    await ctx.supabase.from("leads").update({ status: "converted" }).eq("id", leadId).eq("user_id", ctx.userId);
    // Log activity on the lead
    await ctx.supabase.from("crm_activities").insert({
      user_id: ctx.userId,
      lead_id: leadId,
      type: "status_change",
      title: "Converted to deal",
      description: `Lead converted to deal: ${deal.company || "Unknown"} — $${Number(deal.value || 0).toLocaleString()} in ${deal.stage} stage`,
    });
    return `Lead "${lead.name || lead.email}" converted to deal: ${deal.company || "Unknown"} — ${deal.stage} stage — $${Number(deal.value || 0).toLocaleString()}. Deal ID: ${deal.id}`;
  }

  return `Unknown action: ${action}. Use list, create, update, or convert_lead.`;
}

// ─── Agreement Management ─────────────────────────────────────────────────────

type AgreementRecipientRow = {
  id: string;
  name?: string | null;
  email: string;
  role: string;
  token?: string | null;
  signing_status?: string;
  signed_at?: string | null;
};

type AgreementRow = {
  id: string;
  title: string;
  file_name?: string;
  status: string;
  deal_id?: string | null;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
  agreement_recipients?: AgreementRecipientRow[];
};

type RecipientInput = {
  name?: string;
  email: string;
  role?: string;
  company?: string;
};

async function crmManageAgreements(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const action = (args.action as string) || "list";

  if (action === "list") {
    let query = ctx.supabase
      .from("agreements")
      .select("id, title, file_name, status, deal_id, created_at, updated_at, agreement_recipients(id, name, email, role, signing_status)")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(25);

    const filterStatus = args.filter_status as string;
    if (filterStatus) query = query.eq("status", filterStatus);

    const dealId = args.deal_id as string;
    if (dealId) query = query.eq("deal_id", dealId);

    const { data, error } = await query;
    if (error) return `Error listing agreements: ${error.message}`;
    if (!data || data.length === 0) return "No agreements found.";

    const lines = data.map((a: AgreementRow) => {
      const signers = (a.agreement_recipients || []).filter((r: AgreementRecipientRow) => r.role === "signer");
      const signed = signers.filter((r: AgreementRecipientRow) => r.signing_status === "signed").length;
      const signerInfo = signers.length > 0 ? ` — ${signed}/${signers.length} signed` : "";
      const dealInfo = a.deal_id ? ` [deal:${a.deal_id.slice(0, 8)}]` : "";
      return `• "${a.title}" (${a.status})${signerInfo}${dealInfo} — ID: ${a.id}`;
    });
    return `Found ${data.length} agreement(s):\n${lines.join("\n")}`;
  }

  if (action === "create" || action === "create_for_deal") {
    const title = (args.title as string) || "Untitled Agreement";
    const fileName = (args.file_name as string) || "document.pdf";
    const filePath = (args.file_path as string) || null;
    const dealId = (args.deal_id as string) || null;

    let recipients: RecipientInput[] = [];
    if (args.recipients) {
      try { recipients = JSON.parse(args.recipients as string); } catch { /* ignore */ }
    }

    // If creating for a deal and no recipients specified, use deal contact
    if (action === "create_for_deal" && dealId && recipients.length === 0) {
      const { data: deal } = await ctx.supabase
        .from("deals")
        .select("company, contact_name, contact_email")
        .eq("id", dealId)
        .eq("user_id", ctx.userId)
        .single();
      if (deal?.contact_email) {
        recipients = [{ name: deal.contact_name || "", email: deal.contact_email, role: "signer" }];
      }
    }

    const insertData: Record<string, unknown> = {
      user_id: ctx.userId,
      title,
      file_name: fileName,
      file_path: filePath,
      file_size: 0,
      deal_id: dealId,
      status: "draft",
    };

    const { data: agreement, error } = await ctx.supabase
      .from("agreements")
      .insert(insertData)
      .select()
      .single();

    if (error) return `Error creating agreement: ${error.message}`;

    if (recipients.length > 0) {
      const rows = recipients.map((r: RecipientInput, i: number) => ({
        agreement_id: agreement.id,
        email: (r.email || "").toLowerCase().trim(),
        name: r.name || "",
        role: r.role || "signer",
        signing_order: i,
      }));
      await ctx.supabase.from("agreement_recipients").insert(rows);
    }

    await ctx.supabase.from("agreement_audit_logs").insert({
      agreement_id: agreement.id,
      event_type: "CREATED",
      data: { title, deal_id: dealId },
      user_id: ctx.userId,
    });

    const recipientInfo = recipients.length > 0
      ? ` with ${recipients.length} recipient(s): ${recipients.map((r: RecipientInput) => r.email).join(", ")}`
      : "";
    const dealInfo = dealId ? ` linked to deal ${dealId.slice(0, 8)}` : "";
    return `Agreement "${title}" created as draft${dealInfo}${recipientInfo}. ID: ${agreement.id}\n\nNext step: Upload a PDF and use action "send" to send for signing.`;
  }

  if (action === "send") {
    const agreementId = args.agreement_id as string;
    if (!agreementId) return "Error: agreement_id is required for send action.";

    const { data: agreement } = await ctx.supabase
      .from("agreements")
      .select("id, title, status, user_id, agreement_recipients(id, name, email, role, token, signing_status)")
      .eq("id", agreementId)
      .eq("user_id", ctx.userId)
      .single();

    if (!agreement) return "Error: Agreement not found.";
    if (agreement.status !== "draft") return `Error: Agreement is "${agreement.status}", only drafts can be sent.`;

    const signers = (agreement.agreement_recipients || []).filter((r: AgreementRecipientRow) => r.role === "signer");
    if (signers.length === 0) return "Error: No signers added. Add recipients first.";

    // Update status to pending
    await ctx.supabase.from("agreements").update({ status: "pending" }).eq("id", agreementId);

    // Get signing URLs for reference
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
    const signerLines = signers.map((s: AgreementRecipientRow) => `• ${s.name || s.email} — ${appUrl}/sign/${s.token}`);

    await ctx.supabase.from("agreement_audit_logs").insert({
      agreement_id: agreementId,
      event_type: "SENT",
      data: { total_signers: signers.length },
      user_id: ctx.userId,
    });

    return `Agreement "${agreement.title}" sent for signing to ${signers.length} signer(s):\n${signerLines.join("\n")}\n\nSigning emails will be delivered via the /api/agreements/send endpoint. Signing links are above for reference.`;
  }

  if (action === "status") {
    const agreementId = args.agreement_id as string;
    const dealId = args.deal_id as string;

    let query = ctx.supabase
      .from("agreements")
      .select("id, title, status, deal_id, created_at, completed_at, agreement_recipients(id, name, email, role, signing_status, signed_at)")
      .eq("user_id", ctx.userId);

    if (agreementId) {
      query = query.eq("id", agreementId);
    } else if (dealId) {
      query = query.eq("deal_id", dealId);
    } else {
      return "Error: Provide agreement_id or deal_id for status check.";
    }

    const { data, error } = await query;
    if (error) return `Error: ${error.message}`;
    if (!data || data.length === 0) return "No agreement found.";

    const lines = data.map((a: AgreementRow) => {
      const recipients = a.agreement_recipients || [];
      const signers = recipients.filter((r: AgreementRecipientRow) => r.role === "signer");
      const signed = signers.filter((r: AgreementRecipientRow) => r.signing_status === "signed");
      const pending = signers.filter((r: AgreementRecipientRow) => r.signing_status !== "signed");

      let status = `📄 "${a.title}" — Status: ${a.status.toUpperCase()}`;
      if (a.deal_id) status += ` (Deal: ${a.deal_id.slice(0, 8)})`;
      status += `\n   Signers: ${signed.length}/${signers.length} complete`;

      if (signed.length > 0) {
        status += `\n   ✅ Signed: ${signed.map((s: AgreementRecipientRow) => `${s.name || s.email} (${s.signed_at ? new Date(s.signed_at).toLocaleDateString() : ""})`).join(", ")}`;
      }
      if (pending.length > 0) {
        status += `\n   ⏳ Pending: ${pending.map((s: AgreementRecipientRow) => s.name || s.email).join(", ")}`;
      }
      if (a.completed_at) {
        status += `\n   Completed: ${new Date(a.completed_at).toLocaleDateString()}`;
      }
      return status;
    });

    return lines.join("\n\n");
  }

  // ── Generate: create PDF from content or template, upload, create agreement ──
  if (action === "generate" || action === "generate_and_send") {
    const title = (args.title as string) || "Untitled Agreement";
    const dealId = (args.deal_id as string) || null;
    const companyName = (args.company_name as string) || undefined;
    const templateName = args.template as string;

    // Parse template variables if provided
    let variables: TemplateVariables = {};
    if (args.variables) {
      try { variables = JSON.parse(args.variables as string); } catch { /* ignore */ }
    }

    // Get content: from template or from direct content param
    let content = args.content as string;
    if (templateName) {
      const tmpl = getTemplateContent(templateName, variables);
      if (!tmpl) {
        return `Error: Unknown template "${templateName}". Available templates: ${listTemplates().join(", ")}`;
      }
      content = tmpl;
    }
    if (!content) {
      return `Error: Provide either "content" (the full agreement text) or "template" (one of: ${listTemplates().join(", ")}).`;
    }

    // Parse recipients
    let recipients: RecipientInput[] = [];
    if (args.recipients) {
      try { recipients = JSON.parse(args.recipients as string); } catch { /* ignore */ }
    }

    // If for a deal and no recipients, use deal contact
    if (dealId && recipients.length === 0) {
      const { data: deal } = await ctx.supabase
        .from("deals")
        .select("company, contact_name, contact_email")
        .eq("id", dealId)
        .eq("user_id", ctx.userId)
        .single();
      if (deal?.contact_email) {
        recipients = [{ name: deal.contact_name || "", email: deal.contact_email, role: "signer" }];
      }
    }

    const signerNames = recipients
      .filter((r: RecipientInput) => r.role === "signer" || !r.role)
      .map((r: RecipientInput) => r.name || r.email);

    // Set effective date in variables
    if (!variables.effective_date) {
      variables.effective_date = new Date().toLocaleDateString("en-US", {
        year: "numeric", month: "long", day: "numeric",
      });
    }

    // Generate PDF
    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await generateAgreementPDF({
        title,
        content,
        date: variables.effective_date,
        signerNames,
        companyName,
      });
    } catch (err: unknown) {
      return `Error generating PDF: ${err instanceof Error ? err.message : String(err)}`;
    }

    // Upload to Supabase Storage
    const fileName = (args.file_name as string) || `${title.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
    const storagePath = `agreements/${ctx.userId}/${Date.now()}_${fileName}`;

    const { error: uploadErr } = await ctx.supabase.storage
      .from("canvas-exports")
      .upload(storagePath, pdfBuffer, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadErr) return `Error uploading PDF: ${uploadErr.message}`;

    // Create agreement record
    const { data: agreement, error: createErr } = await ctx.supabase
      .from("agreements")
      .insert({
        user_id: ctx.userId,
        title,
        file_name: fileName,
        file_path: storagePath,
        file_size: pdfBuffer.length,
        deal_id: dealId,
        status: action === "generate_and_send" ? "pending" : "draft",
      })
      .select()
      .single();

    if (createErr) return `Error creating agreement: ${createErr.message}`;

    // Add recipients
    if (recipients.length > 0) {
      const rows = recipients.map((r: RecipientInput, i: number) => ({
        agreement_id: agreement.id,
        email: (r.email || "").toLowerCase().trim(),
        name: r.name || "",
        role: r.role || "signer",
        signing_order: i,
      }));
      await ctx.supabase.from("agreement_recipients").insert(rows);
    }

    // Audit log
    await ctx.supabase.from("agreement_audit_logs").insert({
      agreement_id: agreement.id,
      event_type: action === "generate_and_send" ? "GENERATED_AND_SENT" : "GENERATED",
      data: { title, template: templateName || "custom", deal_id: dealId, pdf_size: pdfBuffer.length },
      user_id: ctx.userId,
    });

    // For generate_and_send, also trigger the send API to deliver emails
    if (action === "generate_and_send" && recipients.length > 0) {
      // Fetch the created recipients to get their tokens for signing URLs
      const { data: createdRecipients } = await ctx.supabase
        .from("agreement_recipients")
        .select("id, name, email, role, token, signing_status")
        .eq("agreement_id", agreement.id);

      const signers = (createdRecipients || []).filter((r: AgreementRecipientRow) => r.role === "signer");
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

      // Send emails via Brevo
      let emailsSent = 0;
      const brevoKey = process.env.BREVO_API_KEY;
      if (brevoKey) {
        for (const signer of signers) {
          const signingUrl = `${appUrl}/sign/${signer.token}`;
          try {
            const emailRes = await fetch("https://api.brevo.com/v3/smtp/email", {
              method: "POST",
              headers: { "api-key": brevoKey, "Content-Type": "application/json" },
              body: JSON.stringify({
                sender: { name: "Ultron", email: "noreply@51ultron.com" },
                to: [{ email: signer.email, name: signer.name || signer.email }],
                subject: `Signature requested: ${title}`,
                htmlContent: buildAgreementEmail(signer.name || signer.email, title, signingUrl),
                tags: ["agreement", "signing-request", "auto-generated"],
              }),
            });
            if (emailRes.ok) {
              emailsSent++;
              await ctx.supabase
                .from("agreement_recipients")
                .update({ send_status: "sent" })
                .eq("id", signer.id);
            }
          } catch { /* continue */ }
        }
      }

      const signerLines = signers.map((s: AgreementRecipientRow) => `• ${s.name || s.email} — ${appUrl}/sign/${s.token}`);

      return `Agreement "${title}" generated, created, and sent for signing!\n\nPDF: ${fileName} (${(pdfBuffer.length / 1024).toFixed(1)} KB)\nTemplate: ${templateName || "custom content"}\nRecipients: ${signers.length} signer(s)\nEmails sent: ${emailsSent}/${signers.length}\n\nSigning links:\n${signerLines.join("\n")}\n\nAgreement ID: ${agreement.id}`;
    }

    const recipientInfo = recipients.length > 0
      ? `\nRecipients: ${recipients.map((r: RecipientInput) => r.email).join(", ")}`
      : "\nNo recipients added yet.";
    const dealInfo = dealId ? `\nLinked to deal: ${dealId.slice(0, 8)}` : "";

    return `Agreement "${title}" generated and created as draft!\n\nPDF: ${fileName} (${(pdfBuffer.length / 1024).toFixed(1)} KB)\nTemplate: ${templateName || "custom content"}${recipientInfo}${dealInfo}\n\nAgreement ID: ${agreement.id}\nNext: Use action "send" to send for signing, or "generate_and_send" to do it all at once.`;
  }

  // ── Remind: send reminder email to unsigned signers ──
  if (action === "remind") {
    const agreementId = args.agreement_id as string;
    if (!agreementId) return "Error: agreement_id is required for remind action.";

    const { data: agreement } = await ctx.supabase
      .from("agreements")
      .select("id, title, status, agreement_recipients(id, name, email, role, token, signing_status)")
      .eq("id", agreementId)
      .eq("user_id", ctx.userId)
      .single();

    if (!agreement) return "Error: Agreement not found.";
    if (agreement.status !== "pending") return `Error: Agreement is "${agreement.status}". Reminders can only be sent for pending agreements.`;

    const unsigned = (agreement.agreement_recipients || []).filter(
      (r: AgreementRecipientRow) => r.role === "signer" && r.signing_status !== "signed"
    );

    if (unsigned.length === 0) return "All signers have already signed this agreement.";

    const brevoKey = process.env.BREVO_API_KEY;
    if (!brevoKey) return "Error: Email service not configured (BREVO_API_KEY missing).";

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
    let sent = 0;

    for (const signer of unsigned) {
      const signingUrl = `${appUrl}/sign/${signer.token}`;
      try {
        const res = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": brevoKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            sender: { name: "Ultron", email: "noreply@51ultron.com" },
            to: [{ email: signer.email, name: signer.name || signer.email }],
            subject: `Reminder: Please sign "${agreement.title}"`,
            htmlContent: buildReminderEmail(signer.name || signer.email, agreement.title, signingUrl),
            tags: ["agreement", "signing-reminder"],
          }),
        });
        if (res.ok) sent++;
      } catch { /* continue */ }
    }

    await ctx.supabase.from("agreement_audit_logs").insert({
      agreement_id: agreementId,
      event_type: "REMINDER_SENT",
      data: { unsigned_count: unsigned.length, emails_sent: sent },
      user_id: ctx.userId,
    });

    return `Reminder sent to ${sent}/${unsigned.length} unsigned signer(s) for "${agreement.title}":\n${unsigned.map((s: AgreementRecipientRow) => `• ${s.name || s.email}`).join("\n")}`;
  }

  // ── Void: cancel / expire agreement ──
  if (action === "void") {
    const agreementId = args.agreement_id as string;
    if (!agreementId) return "Error: agreement_id is required for void action.";

    const { data: agreement } = await ctx.supabase
      .from("agreements")
      .select("id, title, status, agreement_recipients(id, name, email, role, token, signing_status)")
      .eq("id", agreementId)
      .eq("user_id", ctx.userId)
      .single();

    if (!agreement) return "Error: Agreement not found.";
    if (agreement.status === "expired") return "This agreement is already voided/expired.";
    if (agreement.status === "completed") return "Cannot void a completed agreement — all parties have already signed.";

    const voidReason = (args.void_reason as string) || "Voided by sender";
    const shouldNotify = (args.notify as string) !== "false";

    // Update status to expired
    await ctx.supabase
      .from("agreements")
      .update({ status: "expired" })
      .eq("id", agreementId);

    await ctx.supabase.from("agreement_audit_logs").insert({
      agreement_id: agreementId,
      event_type: "VOIDED",
      data: { reason: voidReason, previous_status: agreement.status },
      user_id: ctx.userId,
    });

    // Notify recipients if requested
    if (shouldNotify) {
      const brevoKey = process.env.BREVO_API_KEY;
      if (brevoKey) {
        const recipients = (agreement.agreement_recipients || []).filter(
          (r: AgreementRecipientRow) => r.signing_status !== "signed"
        );
        for (const r of recipients) {
          try {
            await fetch("https://api.brevo.com/v3/smtp/email", {
              method: "POST",
              headers: { "api-key": brevoKey, "Content-Type": "application/json" },
              body: JSON.stringify({
                sender: { name: "Ultron", email: "noreply@51ultron.com" },
                to: [{ email: r.email, name: r.name || r.email }],
                subject: `Agreement "${agreement.title}" has been cancelled`,
                htmlContent: buildVoidEmail(r.name || r.email, agreement.title, voidReason),
                tags: ["agreement", "voided"],
              }),
            });
          } catch { /* continue */ }
        }
      }
    }

    return `Agreement "${agreement.title}" has been voided.\nReason: ${voidReason}\nPrevious status: ${agreement.status}\n${shouldNotify ? "Recipients have been notified." : "Recipients were NOT notified."}`;
  }

  // ── Bulk send: create individual agreements for multiple recipients ──
  if (action === "bulk_send") {
    const title = (args.title as string) || "Untitled Agreement";
    const templateName = args.template as string;
    const companyName = (args.company_name as string) || undefined;
    const content = args.content as string;

    let variables: TemplateVariables = {};
    if (args.variables) {
      try { variables = JSON.parse(args.variables as string); } catch { /* ignore */ }
    }

    let recipients: RecipientInput[] = [];
    if (args.recipients) {
      try { recipients = JSON.parse(args.recipients as string); } catch { /* ignore */ }
    }

    if (recipients.length === 0) return "Error: recipients array is required for bulk_send.";
    if (recipients.length > 50) return "Error: Maximum 50 recipients for bulk send.";

    // Determine agreement content
    let agreementContent = content;
    if (templateName) {
      const tmpl = getTemplateContent(templateName, variables);
      if (!tmpl) return `Error: Unknown template "${templateName}". Available: ${listTemplates().join(", ")}`;
      agreementContent = tmpl;
    }
    if (!agreementContent) {
      return `Error: Provide "content" or "template" for bulk_send.`;
    }

    if (!variables.effective_date) {
      variables.effective_date = new Date().toLocaleDateString("en-US", {
        year: "numeric", month: "long", day: "numeric",
      });
    }

    const results: string[] = [];
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
    const brevoKey = process.env.BREVO_API_KEY;

    for (const r of recipients) {
      // Personalize variables for each recipient
      const personalVars = { ...variables, party_b: r.name || r.email, company_b: r.company || "" };
      let personalContent = agreementContent;
      if (templateName) {
        personalContent = getTemplateContent(templateName, personalVars) || agreementContent;
      }

      // Generate PDF
      let pdfBuffer: Buffer;
      try {
        pdfBuffer = await generateAgreementPDF({
          title,
          content: personalContent,
          date: personalVars.effective_date,
          signerNames: [r.name || r.email],
          companyName,
        });
      } catch { results.push(`✗ ${r.email} — PDF generation failed`); continue; }

      // Upload
      const fileName = `${title.replace(/[^a-zA-Z0-9]/g, "_")}_${r.email.split("@")[0]}.pdf`;
      const storagePath = `agreements/${ctx.userId}/${Date.now()}_${fileName}`;
      const { error: upErr } = await ctx.supabase.storage
        .from("canvas-exports")
        .upload(storagePath, pdfBuffer, { contentType: "application/pdf" });
      if (upErr) { results.push(`✗ ${r.email} — Upload failed`); continue; }

      // Create agreement
      const { data: agr, error: crErr } = await ctx.supabase
        .from("agreements")
        .insert({
          user_id: ctx.userId, title: `${title} — ${r.name || r.email}`,
          file_name: fileName, file_path: storagePath,
          file_size: pdfBuffer.length, status: "pending",
        })
        .select().single();
      if (crErr) { results.push(`✗ ${r.email} — DB error`); continue; }

      // Add recipient
      await ctx.supabase.from("agreement_recipients").insert({
        agreement_id: agr.id,
        email: (r.email || "").toLowerCase().trim(),
        name: r.name || "",
        role: "signer",
        signing_order: 0,
      });

      // Get token for signing URL
      const { data: recip } = await ctx.supabase
        .from("agreement_recipients")
        .select("token")
        .eq("agreement_id", agr.id)
        .single();

      // Send email
      if (brevoKey && recip?.token) {
        const signingUrl = `${appUrl}/sign/${recip.token}`;
        try {
          await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: { "api-key": brevoKey, "Content-Type": "application/json" },
            body: JSON.stringify({
              sender: { name: "Ultron", email: "noreply@51ultron.com" },
              to: [{ email: r.email, name: r.name || r.email }],
              subject: `Signature requested: ${title}`,
              htmlContent: buildAgreementEmail(r.name || r.email, title, signingUrl),
              tags: ["agreement", "signing-request", "bulk"],
            }),
          });
          await ctx.supabase
            .from("agreement_recipients")
            .update({ send_status: "sent" })
            .eq("agreement_id", agr.id);
        } catch { /* email failed but agreement exists */ }
      }

      await ctx.supabase.from("agreement_audit_logs").insert({
        agreement_id: agr.id,
        event_type: "BULK_GENERATED_AND_SENT",
        data: { template: templateName || "custom" },
        user_id: ctx.userId,
      });

      results.push(`✓ ${r.name || r.email} (${r.email}) — Agreement ID: ${agr.id}`);
    }

    return `Bulk send complete: ${results.filter((r) => r.startsWith("✓")).length}/${recipients.length} agreements created and sent.\n\n${results.join("\n")}`;
  }

  // ── Download: get signed document URL ──
  if (action === "download") {
    const agreementId = args.agreement_id as string;
    if (!agreementId) return "Error: agreement_id is required for download action.";

    const { data: agreement } = await ctx.supabase
      .from("agreements")
      .select("id, title, file_path, file_name, status")
      .eq("id", agreementId)
      .eq("user_id", ctx.userId)
      .single();

    if (!agreement) return "Error: Agreement not found.";
    if (!agreement.file_path) return "Error: No document file associated with this agreement.";

    const { data: urlData } = await ctx.supabase.storage
      .from("canvas-exports")
      .createSignedUrl(agreement.file_path, 3600);

    if (!urlData?.signedUrl) return "Error: Could not generate download URL.";

    return `Document: "${agreement.title}" (${agreement.file_name})\nStatus: ${agreement.status}\nDownload URL (valid for 1 hour):\n${urlData.signedUrl}`;
  }

  return `Unknown action: ${action}. Available: list, create, create_for_deal, send, status, generate, generate_and_send, remind, void, bulk_send, download.`;
}

// ── Agreement email helpers (used by tool executor) ──────────────────────────

function buildAgreementEmail(recipientName: string, documentTitle: string, signingUrl: string): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">
<div style="padding:32px 32px 0;text-align:center;">
<div style="width:56px;height:56px;border-radius:12px;background:#18181b;margin:0 auto 20px;display:inline-block;line-height:56px;">
<span style="color:#fff;font-size:20px;font-weight:700;">U</span>
</div>
</div>
<div style="padding:0 32px 32px;">
<h1 style="margin:0 0 8px;font-size:20px;font-weight:600;color:#18181b;text-align:center;">Document Ready to Sign</h1>
<p style="margin:0 0 24px;font-size:14px;color:#71717a;text-align:center;line-height:1.5;">
Hello <strong style="color:#3f3f46;">${recipientName}</strong>, you have been sent <strong style="color:#3f3f46;">&ldquo;${documentTitle}&rdquo;</strong> for your signature.
</p>
<div style="text-align:center;margin:24px 0;">
<a href="${signingUrl}" style="display:inline-block;padding:14px 40px;background:#18181b;color:#fff;font-size:15px;font-weight:600;text-decoration:none;border-radius:10px;">Review &amp; Sign</a>
</div>
<p style="margin:20px 0 0;font-size:11px;color:#d4d4d8;text-align:center;">This link is unique to you. Do not share it.</p>
</div>
<div style="padding:16px 32px;background:#fafafa;border-top:1px solid #f4f4f5;text-align:center;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Secured by <strong>Ultron</strong> &middot; Electronic signatures are legally binding</p>
</div>
</div>
</body></html>`;
}

function buildReminderEmail(recipientName: string, documentTitle: string, signingUrl: string): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">
<div style="padding:32px 32px 0;text-align:center;">
<div style="width:56px;height:56px;border-radius:12px;background:#f59e0b;margin:0 auto 20px;display:inline-block;line-height:56px;">
<span style="color:#fff;font-size:22px;">⏰</span>
</div>
</div>
<div style="padding:0 32px 32px;">
<h1 style="margin:0 0 8px;font-size:20px;font-weight:600;color:#18181b;text-align:center;">Friendly Reminder</h1>
<p style="margin:0 0 24px;font-size:14px;color:#71717a;text-align:center;line-height:1.5;">
Hi <strong style="color:#3f3f46;">${recipientName}</strong>, this is a reminder that <strong style="color:#3f3f46;">&ldquo;${documentTitle}&rdquo;</strong> is still waiting for your signature.
</p>
<div style="text-align:center;margin:24px 0;">
<a href="${signingUrl}" style="display:inline-block;padding:14px 40px;background:#18181b;color:#fff;font-size:15px;font-weight:600;text-decoration:none;border-radius:10px;">Review &amp; Sign Now</a>
</div>
<p style="margin:20px 0 0;font-size:11px;color:#d4d4d8;text-align:center;">This link is unique to you. Do not share it.</p>
</div>
<div style="padding:16px 32px;background:#fafafa;border-top:1px solid #f4f4f5;text-align:center;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Secured by <strong>Ultron</strong></p>
</div>
</div>
</body></html>`;
}

function buildVoidEmail(recipientName: string, documentTitle: string, reason: string): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">
<div style="padding:32px;">
<h1 style="margin:0 0 8px;font-size:18px;font-weight:600;color:#18181b;">Agreement Cancelled</h1>
<p style="margin:0 0 16px;font-size:14px;color:#71717a;line-height:1.5;">
Hi <strong style="color:#3f3f46;">${recipientName}</strong>, the agreement <strong style="color:#3f3f46;">&ldquo;${documentTitle}&rdquo;</strong> has been cancelled by the sender.
</p>
<p style="margin:0 0 8px;font-size:12px;color:#a1a1aa;">Reason: ${reason}</p>
<p style="margin:0;font-size:12px;color:#a1a1aa;">No further action is required from you.</p>
</div>
<div style="padding:12px 32px;background:#fafafa;border-top:1px solid #f4f4f5;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Powered by Ultron</p>
</div>
</div>
</body></html>`;
}

// ─── n8n Tool Helper ──────────────────────────────────────────────────────────

function parseN8nConfig(stored: string): { baseUrl: string; apiKey: string } | null {
  try {
    const parsed = JSON.parse(stored);
    if (parsed.base_url && parsed.api_key) {
      return { baseUrl: parsed.base_url.replace(/\/+$/, ""), apiKey: parsed.api_key };
    }
  } catch { /* legacy webhook URL — not supported for API actions */ }
  return null;
}

async function n8nTool(
  ctx: ToolContext,
  action: string,
  args: Record<string, unknown>
): Promise<string> {
  const stored = await getIntegrationKey(ctx, "n8n");
  if (!stored) {
    return "n8n integration is not connected. The user needs to connect it in Settings > Integrations with their n8n instance URL and API key.";
  }

  // Webhook trigger can work with legacy format
  if (action === "trigger") {
    const webhookUrl = args.webhook_url as string;
    if (!webhookUrl) return "Error: webhook_url is required to trigger an n8n workflow.";
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args.payload || {}),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return `n8n webhook returned ${res.status}. Make sure the workflow is active.`;
      let data;
      try { data = await res.json(); } catch { data = { status: "triggered" }; }
      return `Workflow triggered successfully.\nResponse: ${JSON.stringify(data).slice(0, 500)}`;
    } catch (err) {
      return `n8n trigger failed: ${err instanceof Error ? err.message : "Unknown error"}`;
    }
  }

  const config = parseN8nConfig(stored);
  if (!config) {
    return "n8n is connected via webhook URL only. To use this action, reconnect with your instance URL + API key in Settings > Integrations.";
  }

  const { baseUrl, apiKey } = config;
  const headers = { "X-N8N-API-KEY": apiKey, "Content-Type": "application/json", Accept: "application/json" };

  try {
    if (action === "list_workflows") {
      const limit = Math.min(Number(args.limit) || 50, 100);
      const res = await fetch(`${baseUrl}/api/v1/workflows?limit=${limit}`, { headers, signal: AbortSignal.timeout(10000) });
      if (!res.ok) return `n8n returned ${res.status}. Check your connection.`;
      const json = await res.json();
      const workflows = json.data || json || [];
      if (!Array.isArray(workflows) || workflows.length === 0) return "No workflows found in your n8n instance.";
      return `Found ${workflows.length} workflow${workflows.length !== 1 ? "s" : ""}:\n\n` +
        workflows.map((w: Record<string, unknown>, i: number) => {
          const nodes = Array.isArray(w.nodes) ? w.nodes : [];
          const hasWebhook = nodes.some((n: Record<string, unknown>) => (n.type as string || "").toLowerCase().includes("webhook"));
          return [
            `${i + 1}. ${w.name || "Untitled"}`,
            `   ID: ${w.id}`,
            `   Active: ${w.active ? "Yes" : "No"}`,
            `   Nodes: ${nodes.length}`,
            hasWebhook ? `   Has webhook trigger` : null,
            w.updatedAt ? `   Updated: ${new Date(w.updatedAt as string).toLocaleDateString()}` : null,
          ].filter(Boolean).join("\n");
        }).join("\n\n");
    }

    if (action === "activate_workflow" || action === "deactivate_workflow") {
      const id = args.workflow_id as string;
      if (!id) return "Error: workflow_id is required.";
      const active = action === "activate_workflow";
      const res = await fetch(`${baseUrl}/api/v1/workflows/${id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ active }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return `n8n returned ${res.status}. Check workflow ID.`;
      return `Workflow ${id} ${active ? "activated" : "deactivated"} successfully.`;
    }

    if (action === "list_executions") {
      const wfId = args.workflow_id as string;
      const limit = Math.min(Number(args.limit) || 10, 50);
      const qs = wfId ? `workflowId=${wfId}&limit=${limit}` : `limit=${limit}`;
      const res = await fetch(`${baseUrl}/api/v1/executions?${qs}`, { headers, signal: AbortSignal.timeout(10000) });
      if (!res.ok) return `n8n returned ${res.status}.`;
      const json = await res.json();
      const execs = json.data || json || [];
      if (!Array.isArray(execs) || execs.length === 0) return "No recent executions found.";
      return `Found ${execs.length} execution${execs.length !== 1 ? "s" : ""}:\n\n` +
        execs.map((e: Record<string, unknown>, i: number) => {
          const status = e.status || (e.finished ? "success" : "running");
          const startedAt = e.startedAt ? new Date(e.startedAt as string).toLocaleString() : "N/A";
          return [
            `${i + 1}. Execution ${e.id}`,
            `   Status: ${status}`,
            `   Started: ${startedAt}`,
            e.stoppedAt ? `   Ended: ${new Date(e.stoppedAt as string).toLocaleString()}` : `   Still running`,
            e.workflowId ? `   Workflow: ${e.workflowId}` : null,
          ].filter(Boolean).join("\n");
        }).join("\n\n");
    }

    return `Unknown n8n action: ${action}`;
  } catch (err) {
    console.error("[n8nTool]", err);
    return "n8n request failed. Check that the integration is connected properly.";
  }
}

// ─── Calendly Tool Helper ─────────────────────────────────────────────────────

async function calendlyTool(
  ctx: ToolContext,
  action: string,
  args: Record<string, unknown>
): Promise<string> {
  const token = await getIntegrationKey(ctx, "calendly");
  if (!token) {
    return "Calendly integration is not connected. The user needs to connect it via OAuth in the Tools panel (+).";
  }

  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  try {
    // Resolve current user URI (needed for most endpoints)
    const getUserUri = async (): Promise<string | null> => {
      const res = await fetch("https://api.calendly.com/users/me", { headers, signal: AbortSignal.timeout(10000) });
      if (!res.ok) return null;
      const data = await res.json();
      return data.resource?.uri || null;
    }

    if (action === "list_event_types") {
      const userUri = await getUserUri();
      if (!userUri) return "Could not authenticate with Calendly. Ask the user to reconnect.";
      const res = await fetch(`https://api.calendly.com/event_types?user=${encodeURIComponent(userUri)}&count=20`, { headers });
      if (!res.ok) return `Calendly returned ${res.status}`;
      const data = await res.json();
      const types = data.collection || [];
      if (types.length === 0) return "No event types found. Create one in Calendly dashboard.";
      return `Found ${types.length} event type${types.length !== 1 ? "s" : ""}:\n\n` +
        types.map((t: Record<string, unknown>, i: number) => [
          `${i + 1}. ${t.name || "Untitled"}`,
          `   Duration: ${t.duration || "?"} min`,
          `   Active: ${t.active ? "Yes" : "No"}`,
          `   Booking URL: ${t.scheduling_url || "N/A"}`,
          `   URI: ${t.uri || "N/A"}`,
          t.description_plain ? `   Description: ${(t.description_plain as string).slice(0, 100)}` : null,
        ].filter(Boolean).join("\n")).join("\n\n");
    }

    if (action === "list_events") {
      const userUri = await getUserUri();
      if (!userUri) return "Could not authenticate with Calendly. Ask the user to reconnect.";
      const count = Math.min(Number(args.count) || 20, 50);
      const status = (args.status as string) || "active";
      const minTime = new Date().toISOString();
      const qs = `user=${encodeURIComponent(userUri)}&count=${count}&status=${status}&min_start_time=${encodeURIComponent(minTime)}&sort=start_time:asc`;
      const res = await fetch(`https://api.calendly.com/scheduled_events?${qs}`, { headers });
      if (!res.ok) return `Calendly returned ${res.status}`;
      const data = await res.json();
      const events = data.collection || [];
      if (events.length === 0) return "No upcoming events found.";
      return `Found ${events.length} event${events.length !== 1 ? "s" : ""}:\n\n` +
        events.map((e: Record<string, unknown>, i: number) => {
          const start = e.start_time ? new Date(e.start_time as string).toLocaleString() : "N/A";
          const end = e.end_time ? new Date(e.end_time as string).toLocaleString() : "N/A";
          const uri = (e.uri as string) || "";
          const uuid = uri.split("/").pop() || "";
          return [
            `${i + 1}. ${e.name || "Meeting"}`,
            `   Start: ${start}`,
            `   End: ${end}`,
            `   Status: ${e.status || "active"}`,
            `   UUID: ${uuid}`,
          ].filter(Boolean).join("\n");
        }).join("\n\n");
    }

    if (action === "get_event_details") {
      const eventUuid = args.event_uuid as string;
      if (!eventUuid) return "Error: event_uuid is required.";
      const res = await fetch(`https://api.calendly.com/scheduled_events/${eventUuid}`, { headers });
      if (!res.ok) return `Calendly returned ${res.status}`;
      const e = (await res.json()).resource || {};
      const start = e.start_time ? new Date(e.start_time as string).toLocaleString() : "N/A";
      const end = e.end_time ? new Date(e.end_time as string).toLocaleString() : "N/A";
      // Fetch invitees
      let inviteeInfo = "";
      try {
        const invRes = await fetch(`https://api.calendly.com/scheduled_events/${eventUuid}/invitees?count=50`, { headers });
        if (invRes.ok) {
          const invData = await invRes.json();
          const invitees = invData.collection || [];
          inviteeInfo = invitees.map((inv: Record<string, unknown>) =>
            `  - ${inv.name || "Unknown"} (${inv.email || "no email"}) — ${inv.status || "active"}`
          ).join("\n");
        }
      } catch { /* ignore */ }
      return [
        `Event: ${e.name || "Meeting"}`,
        `Start: ${start}`,
        `End: ${end}`,
        `Status: ${e.status || "active"}`,
        e.location ? `Location: ${JSON.stringify(e.location).slice(0, 200)}` : null,
        inviteeInfo ? `\nInvitees:\n${inviteeInfo}` : null,
      ].filter(Boolean).join("\n");
    }

    if (action === "create_scheduling_link") {
      const eventTypeUri = args.event_type_uri as string;
      if (!eventTypeUri) return "Error: event_type_uri is required. Get it from calendly_list_event_types.";
      const res = await fetch("https://api.calendly.com/scheduling_links", {
        method: "POST",
        headers,
        body: JSON.stringify({
          max_event_count: Number(args.max_event_count) || 1,
          owner: eventTypeUri,
          owner_type: "EventType",
        }),
      });
      if (!res.ok) return `Calendly returned ${res.status}`;
      const link = (await res.json()).resource || {};
      return `Scheduling link created:\nURL: ${link.booking_url || "N/A"}`;
    }

    if (action === "cancel_event") {
      const eventUuid = args.event_uuid as string;
      if (!eventUuid) return "Error: event_uuid is required.";
      const res = await fetch(`https://api.calendly.com/scheduled_events/${eventUuid}/cancellation`, {
        method: "POST",
        headers,
        body: JSON.stringify({ reason: (args.reason as string) || "Cancelled via Ultron" }),
      });
      if (!res.ok) return `Calendly returned ${res.status}`;
      return "Event cancelled successfully.";
    }

    return `Unknown Calendly action: ${action}`;
  } catch (err) {
    console.error("[calendlyTool]", err);
    return "Calendly request failed. The token may have expired — ask the user to reconnect.";
  }
}

// ─── Gmail Tool Helper ───────────────────────────────────────────────────────

/**
 * Gmail execution via Composio. User never sees Composio branding —
 * identical return shape to the legacy gmailTool.
 */
async function gmailToolComposio(
  ctx: ToolContext,
  action: string,
  args: Record<string, unknown>
): Promise<string> {
  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return "Your workspace code is missing — reconnect Gmail from the Tools menu.";

  try {
    if (action === "send") {
      const to = args.to as string;
      const subject = args.subject as string;
      const body = args.body as string;
      const cc = args.cc as string | undefined;
      const bcc = args.bcc as string | undefined;

      // Idempotency guard — mirror legacy behavior
      const idemHash = crypto
        .createHash("sha256")
        .update(`${ctx.userId}|${to}|${subject}|${body}`)
        .digest("hex");
      try {
        const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const { data: recent } = await ctx.supabase
          .from("email_sends")
          .select("message_id, created_at")
          .eq("user_id", ctx.userId)
          .eq("idempotency_key", idemHash)
          .eq("status", "sent")
          .gte("created_at", fiveMinAgo)
          .order("created_at", { ascending: false })
          .limit(1);
        if (recent && recent.length > 0) {
          return `Email to ${to} was already sent in the last 5 minutes (duplicate send prevented). Prior message ID: ${recent[0].message_id || "n/a"}.`;
        }
      } catch { /* table may not have idempotency_key — proceed */ }

      const looksLikeHtml = /<(p|br|div|html|body|table|tr|td|span|a|strong|em|ul|ol|li|h[1-6]|hr|blockquote)\b/i.test(body);
      const escapeHtml = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const htmlBody = looksLikeHtml
        ? body
        : `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.55;color:#18181b;white-space:pre-wrap;">${escapeHtml(body)}</div>`;

      const composioArgs: Record<string, unknown> = {
        recipient_email: to,
        subject,
        body: htmlBody,
        is_html: true,
      };
      if (cc) composioArgs.cc = cc.split(",").map(s => s.trim()).filter(Boolean);
      if (bcc) composioArgs.bcc = bcc.split(",").map(s => s.trim()).filter(Boolean);

      const result = await composioExecute({
        toolSlug: "GMAIL_SEND_EMAIL",
        userId: composioUser,
        arguments: composioArgs,
      });

      if (!result.successful) return `Failed to send email: ${result.error || "unknown error"}`;

      const messageId = ((result.data as Record<string, unknown>)?.response_data as Record<string, unknown>)?.id as string | undefined;

      try {
        await ctx.supabase.from("email_sends").insert({
          user_id: ctx.userId,
          provider: "gmail",
          to_address: to,
          subject,
          message_id: messageId || null,
          status: "sent",
          idempotency_key: idemHash,
        });
      } catch { /* don't fail the send */ }

      return `Email sent successfully to ${to}.`;
    }

    if (action === "read") {
      const query = (args.query as string) || "in:inbox";
      const maxResults = Math.min((args.max_results as number) || 10, 20);

      const result = await composioExecute({
        toolSlug: "GMAIL_FETCH_EMAILS",
        userId: composioUser,
        arguments: { query, max_results: maxResults, verbose: true },
      });

      if (!result.successful) return `Gmail error: ${result.error || "unknown"}`;

      const data = (result.data as Record<string, unknown>) || {};
      const responseData = (data.response_data as Record<string, unknown>) || data;
      const messages = ((responseData.messages as Array<Record<string, unknown>>) || []);

      if (messages.length === 0) return "No messages found.";

      const lines = messages.slice(0, maxResults).map((m) => {
        const subj = (m.subject as string) || "(no subject)";
        const from = (m.sender as string) || (m.from as string) || "?";
        const snippet = ((m.snippet as string) || "").slice(0, 120);
        const id = (m.messageId as string) || (m.id as string) || "";
        return `- **${subj}** (from ${from})${id ? ` [${id}]` : ""}\n  ${snippet}`;
      });
      return `Found ${messages.length} message(s):\n\n${lines.join("\n\n")}`;
    }

    return `Unknown Gmail action: ${action}`;
  } catch (err) {
    console.error("[gmailToolComposio]", err);
    return `Gmail error: ${err instanceof Error ? err.message : "unknown error"}`;
  }
}

async function gmailTool(
  ctx: ToolContext,
  action: string,
  args: Record<string, unknown>
): Promise<string> {
  // Verify Gmail integration is active in DB (not just that a Google token exists)
  const active = await isGoogleIntegrationActive(ctx, "gmail");
  if (!active) return "Gmail is not connected. Ask the user to connect Gmail from the Tools menu.";

  // New connections route through Composio — no Google verification audit required
  const backend = await getIntegrationBackend(ctx, "gmail");
  if (backend === "composio") {
    return gmailToolComposio(ctx, action, args);
  }

  const token = await refreshGoogleToken(ctx.userId);
  if (!token) return "Gmail token has expired or been revoked. Ask the user to reconnect Gmail from the Tools menu.";

  try {
    if (action === "send") {
      const { sendViaGmail } = await import("@/lib/email/provider");

      const to = args.to as string;
      const subject = args.subject as string;
      const body = args.body as string;
      const cc = args.cc as string | undefined;
      const bcc = args.bcc as string | undefined;
      const attachments = args.attachments as Array<{ content: string; name: string; contentType: string }> | undefined;

      // ── Idempotency guard ──
      // If the model retries after a transient error (or we get double-
      // scheduled by the chat loop), don't re-send the same message. We key
      // on (user, to, subject, body) hash and block exact duplicates sent
      // within the last 5 minutes. Returns the prior message_id as if fresh.
      const idemHash = crypto
        .createHash("sha256")
        .update(`${ctx.userId}|${to}|${subject}|${body}`)
        .digest("hex");
      try {
        const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const { data: recent } = await ctx.supabase
          .from("email_sends")
          .select("message_id, created_at")
          .eq("user_id", ctx.userId)
          .eq("idempotency_key", idemHash)
          .eq("status", "sent")
          .gte("created_at", fiveMinAgo)
          .order("created_at", { ascending: false })
          .limit(1);
        if (recent && recent.length > 0) {
          return `Email to ${to} was already sent in the last 5 minutes (duplicate send prevented). Prior message ID: ${recent[0].message_id || "n/a"}. If you intended a different email, change the subject or body.`;
        }
      } catch { /* table may not have idempotency_key column yet — proceed */ }

      // Wrap plain text in a pre-wrap div so \n line breaks render. If the
      // body already contains block HTML we pass it through unchanged.
      const looksLikeHtml = /<(p|br|div|html|body|table|tr|td|span|a|strong|em|ul|ol|li|h[1-6]|hr|blockquote)\b/i.test(body);
      const escapeHtml = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const htmlBody = looksLikeHtml
        ? body
        : `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.55;color:#18181b;white-space:pre-wrap;">${escapeHtml(body)}</div>`;

      const result = await sendViaGmail(token, {
        to,
        subject,
        html: htmlBody,
        cc,
        bcc,
        attachments,
      });

      if (!result.ok) return `Failed to send email: ${result.error}`;

      // Log in email_sends
      try {
        await ctx.supabase.from("email_sends").insert({
          user_id: ctx.userId,
          provider: "gmail",
          to_address: to,
          subject,
          message_id: result.messageId,
          status: "sent",
          idempotency_key: idemHash,
        });
      } catch { /* don't fail the send */ }

      return `Email sent successfully to ${to}.${attachments?.length ? ` (${attachments.length} attachment${attachments.length > 1 ? "s" : ""})` : ""}`;
    }

    if (action === "read") {
      const query = (args.query as string) || "in:inbox";
      const maxResults = Math.min((args.max_results as number) || 10, 20);

      // List message IDs
      const listRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=${maxResults}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!listRes.ok) {
        const err = await listRes.json();
        return `Gmail error: ${err.error?.message || listRes.statusText}`;
      }
      const listData = await listRes.json();
      const messages = listData.messages || [];

      if (messages.length === 0) return "No emails found matching your search.";

      // Fetch each message's metadata
      const results: string[] = [];
      for (const msg of messages.slice(0, maxResults)) {
        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!msgRes.ok) continue;
        const msgData = await msgRes.json();
        const headers: Record<string, string> = {};
        for (const h of msgData.payload?.headers || []) {
          headers[h.name] = h.value;
        }
        results.push(
          `- **${headers["Subject"] || "(no subject)"}**\n  From: ${headers["From"] || "?"} | Date: ${headers["Date"] || "?"}\n  Snippet: ${msgData.snippet || ""}`
        );
      }

      return `Found ${messages.length} email(s)${messages.length > maxResults ? ` (showing ${maxResults})` : ""}:\n\n${results.join("\n\n")}`;
    }

    return `Unknown Gmail action: ${action}`;
  } catch (err) {
    console.error("[gmailTool]", err);
    return "Gmail request failed. The token may have expired — ask the user to reconnect Gmail.";
  }
}

// ─── Brevo Tool Helpers ─────────────────────────────────────────────────────

async function brevoSendTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const { sendViaBrevo } = await import("@/lib/email/provider");

  const to = args.to as string;
  const subject = args.subject as string;
  const html = args.html as string;
  if (!to || !subject || !html) return "to, subject, and html are required.";

  const toList = to.includes(",") ? to.split(",").map((e) => e.trim()) : [to];

  const result = await sendViaBrevo({
    to: toList,
    subject,
    html,
    from: args.from as string | undefined,
    replyTo: args.reply_to as string | undefined,
    cc: args.cc ? (args.cc as string).split(",").map((e) => e.trim()) : undefined,
    bcc: args.bcc ? (args.bcc as string).split(",").map((e) => e.trim()) : undefined,
    attachments: args.attachments as Array<{ content: string; name: string; contentType: string }> | undefined,
    tags: args.tags as string[] | undefined,
  });

  if (!result.ok) return `Failed to send email via Brevo: ${result.error}`;

  // Log in email_sends
  try {
    await ctx.supabase.from("email_sends").insert({
      user_id: ctx.userId,
      provider: "brevo",
      to_address: toList.join(", "),
      subject,
      message_id: result.messageId,
      status: "sent",
      tags: args.tags || [],
    });
  } catch { /* don't fail the send */ }

  return `Email sent successfully via Brevo to ${toList.join(", ")}. Message ID: ${result.messageId || "n/a"}`;
}

async function brevoDomainTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const { createBrevoDomain, listBrevoDomains, verifyBrevoDomain } = await import("@/lib/email/provider");
  const action = args.action as string;
  const domain = (args.domain as string)?.toLowerCase().trim();

  if (action === "list") {
    const domains = await listBrevoDomains();
    if (domains.length === 0) return "No sending domains configured. Use action 'add' to register one.";
    return `Sending domains:\n${domains.map((d) => `- ${d.domain_name}: ${d.authenticated ? "Verified" : "Pending"}`).join("\n")}`;
  }

  if (!domain) return "domain is required for this action.";

  if (action === "add") {
    const result = await createBrevoDomain(domain);
    if (!result.ok) return `Failed to add domain: ${result.error}`;

    // Store in brevo_domains table
    await ctx.supabase.from("brevo_domains").upsert({
      user_id: ctx.userId,
      domain,
      brevo_domain_id: result.domain?.id || null,
      status: "pending",
      dns_records: result.dns_records || [],
    }, { onConflict: "user_id,domain" });

    const dnsInfo = result.dns_records?.map((r) =>
      `  ${r.type} ${r.host_name} → ${r.value}`
    ).join("\n") || "No DNS records returned";

    return `Domain ${domain} registered in Brevo. Add these DNS records:\n${dnsInfo}\n\nThen use action 'verify' to confirm. Or use brevo_dns_setup with action 'auto_setup' if the domain is on Cloudflare.`;
  }

  if (action === "verify") {
    const result = await verifyBrevoDomain(domain);
    if (!result.ok) return `Verification failed: ${result.error}`;

    if (result.authenticated) {
      await ctx.supabase.from("brevo_domains")
        .update({ status: "verified", verified_at: new Date().toISOString() })
        .eq("user_id", ctx.userId)
        .eq("domain", domain);
      return `Domain ${domain} is verified and ready to send emails from.`;
    }
    return `Domain ${domain} is not yet verified. DNS records may still be propagating (can take up to 48 hours).`;
  }

  if (action === "remove") {
    await ctx.supabase.from("brevo_domains")
      .delete()
      .eq("user_id", ctx.userId)
      .eq("domain", domain);
    return `Domain ${domain} removed from your account.`;
  }

  return `Unknown action: ${action}. Valid: add, list, verify, remove`;
}

async function brevoDnsTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const { findCloudflareZone, addCloudflareDnsRecords } = await import("@/lib/email/provider");
  const action = args.action as string;
  const domain = (args.domain as string)?.toLowerCase().trim();
  if (!domain) return "domain is required.";

  if (action === "check_zone") {
    const zoneId = await findCloudflareZone(domain);
    if (zoneId) return `Domain ${domain} is on Cloudflare (zone: ${zoneId}). You can use auto_setup to create DNS records automatically.`;
    return `Domain ${domain} is NOT on Cloudflare. DNS records must be added manually.`;
  }

  if (action === "auto_setup") {
    // Get stored DNS records for this domain
    const { data: domainRow } = await ctx.supabase
      .from("brevo_domains")
      .select("dns_records")
      .eq("user_id", ctx.userId)
      .eq("domain", domain)
      .single();

    if (!domainRow) return `Domain ${domain} not found. Register it first with brevo_manage_domain action 'add'.`;

    const dnsRecords = domainRow.dns_records as Array<{ type: string; host_name: string; value: string }>;
    if (!dnsRecords?.length) return "No DNS records found for this domain. Re-register it in Brevo.";

    const zoneId = await findCloudflareZone(domain);
    if (!zoneId) return `Domain ${domain} is not on Cloudflare. Add DNS records manually.`;

    const cfRecords = dnsRecords.map((r) => ({
      type: r.type,
      name: r.host_name,
      content: r.value,
      ttl: 3600,
      proxied: false,
    }));

    const result = await addCloudflareDnsRecords(zoneId, cfRecords);

    if (result.ok) {
      return `DNS records created successfully for ${domain} (${result.created}/${cfRecords.length} records). Run brevo_manage_domain with action 'verify' to confirm.`;
    }
    return `Partial DNS setup for ${domain}: ${result.created}/${cfRecords.length} created. Errors: ${result.errors.join(", ")}`;
  }

  return `Unknown action: ${action}. Valid: check_zone, auto_setup`;
}

// ─── Notion Tool Helper ─────────────────────────────────────────────────────

async function notionTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const action = args.action as string;
  if (!action) return "action is required.";

  try {
    const webhookSecret = process.env.WEBHOOK_SECRET;
    const { data: profile } = await ctx.supabase
      .from("profiles")
      .select("workspace_code")
      .eq("id", ctx.userId)
      .single();

    const res = await fetch(
      `${process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com"}/api/integrations/credentials`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": webhookSecret || "",
        },
        body: JSON.stringify({
          workspace_code: profile?.workspace_code,
          provider: "notion",
          action,
          params: args,
        }),
      }
    );

    const data = await res.json();
    if (data.not_connected) return "Notion is not connected. Ask the user to connect it in Settings → Integrations.";
    if (!data.ok) return `Notion error: ${data.error}`;

    return JSON.stringify(data.data, null, 2);
  } catch (err) {
    return `Notion API error: ${err instanceof Error ? err.message : "Unknown error"}`;
  }
}

// ─── Google Calendar Tool Helper ─────────────────────────────────────────────

/** Google Calendar execution via Composio. Matches legacy gcalTool return shape. */
async function gcalToolComposio(
  ctx: ToolContext,
  action: string,
  args: Record<string, unknown>
): Promise<string> {
  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return "Your workspace code is missing — reconnect Google Calendar from the Tools menu.";

  try {
    if (action === "list") {
      const maxResults = Math.min((args.max_results as number) || 10, 50);
      const timeMin = (args.time_min as string) || new Date().toISOString();
      const composioArgs: Record<string, unknown> = {
        calendarId: "primary",
        maxResults,
        timeMin,
        orderBy: "startTime",
        singleEvents: true,
      };
      if (args.time_max) composioArgs.timeMax = args.time_max as string;
      if (args.query) composioArgs.q = args.query as string;

      const result = await composioExecute({
        toolSlug: "GOOGLECALENDAR_EVENTS_LIST",
        userId: composioUser,
        arguments: composioArgs,
      });
      if (!result.successful) return `Calendar error: ${result.error || "unknown"}`;

      const data = (result.data as Record<string, unknown>) || {};
      const responseData = (data.response_data as Record<string, unknown>) || data;
      const events = (responseData.items as Array<Record<string, unknown>>) || [];
      if (events.length === 0) return "No upcoming events found.";

      const lines = events.map((ev) => {
        const start = (ev.start as Record<string, string>)?.dateTime || (ev.start as Record<string, string>)?.date || "?";
        const end = (ev.end as Record<string, string>)?.dateTime || (ev.end as Record<string, string>)?.date || "";
        const attendees = (ev.attendees as Array<Record<string, string>>) || [];
        const attendeeStr = attendees.length > 0
          ? `\n  Attendees: ${attendees.map(a => a.email).join(", ")}`
          : "";
        return `- **${ev.summary || "(no title)"}** (ID: ${ev.id})\n  ${start}${end ? ` → ${end}` : ""}${ev.location ? `\n  Location: ${ev.location}` : ""}${attendeeStr}`;
      });
      return `Found ${events.length} event(s):\n\n${lines.join("\n\n")}`;
    }

    if (action === "create") {
      const summary = args.summary as string;
      const start = args.start as string;
      const end = (args.end as string) || "";

      // Composio's create_event uses duration, not explicit end. Compute from end if given.
      let durationMinutes = 60;
      if (end) {
        const diffMs = new Date(end).getTime() - new Date(start).getTime();
        if (!isNaN(diffMs) && diffMs > 0) {
          durationMinutes = Math.round(diffMs / 60000);
        }
      }

      const composioArgs: Record<string, unknown> = {
        summary,
        start_datetime: start,
        event_duration_minutes: durationMinutes,
        calendar_id: "primary",
        send_updates: "all",
      };
      if (args.description) composioArgs.description = args.description as string;
      if (args.location) composioArgs.location = args.location as string;
      if (args.attendees) {
        composioArgs.attendees = (args.attendees as string)
          .split(",")
          .map((e) => e.trim())
          .filter(Boolean);
      }

      const result = await composioExecute({
        toolSlug: "GOOGLECALENDAR_CREATE_EVENT",
        userId: composioUser,
        arguments: composioArgs,
      });
      if (!result.successful) return `Failed to create event: ${result.error || "unknown"}`;

      const data = (result.data as Record<string, unknown>) || {};
      const responseData = (data.response_data as Record<string, unknown>) || data;
      const link = (responseData.htmlLink as string) || "";
      const when = ((responseData.start as Record<string, string>)?.dateTime) || start;
      return `Event created: **${summary}** on ${when}${link ? `\nLink: ${link}` : ""}`;
    }

    if (action === "delete") {
      const eventId = args.event_id as string;
      if (!eventId) return "Missing event_id for delete.";
      const result = await composioExecute({
        toolSlug: "GOOGLECALENDAR_DELETE_EVENT",
        userId: composioUser,
        arguments: { event_id: eventId, calendar_id: "primary" },
      });
      if (!result.successful) return `Failed to delete event: ${result.error || "unknown"}`;
      return `Event deleted: ${eventId}`;
    }

    return `Unknown calendar action: ${action}`;
  } catch (err) {
    console.error("[gcalToolComposio]", err);
    return `Calendar error: ${err instanceof Error ? err.message : "unknown error"}`;
  }
}

// ─── Reddit via Composio ─────────────────────────────────────────────────────

/** Returns true iff the user has an active Composio-backed Reddit connection. */
async function hasRedditComposio(ctx: ToolContext): Promise<boolean> {
  const backend = await getIntegrationBackend(ctx, "reddit");
  return backend === "composio";
}

/**
 * Composio's REDDIT_SEARCH_ACROSS_SUBREDDITS response shape is
 *   { data: { search_results: { data: { children: [{ data: post }, ...] } } } }
 * Legacy passes sometimes return a flatter shape — we support both defensively.
 */
function extractRedditPosts(raw: unknown): Array<Record<string, unknown>> {
  const data = (raw as Record<string, unknown>) || {};
  const sr = (data.search_results as Record<string, unknown>) || {};
  const srData = (sr.data as Record<string, unknown>) || {};
  const srChildren = (srData.children as Array<Record<string, unknown>>) || [];
  if (srChildren.length) {
    return srChildren.map((c) => (c.data as Record<string, unknown>) || c);
  }
  // Fallbacks for other shapes
  const responseData = (data.response_data as Record<string, unknown>) || data;
  const postsField = responseData.posts as Array<Record<string, unknown>> | undefined;
  if (postsField) return postsField;
  const rdData = (responseData.data as Record<string, unknown>) || {};
  const rdChildren = (rdData.children as Array<Record<string, unknown>>) || [];
  return rdChildren.map((c) => (c.data as Record<string, unknown>) || c);
}

/** Reddit search only accepts relevance|new|top|comments. Map hot/rising → top. */
function normalizeRedditSort(raw: unknown): "relevance" | "new" | "top" | "comments" {
  const s = (typeof raw === "string" ? raw : "").toLowerCase();
  if (s === "new" || s === "top" || s === "relevance" || s === "comments") return s;
  // hot / rising / everything else → top (best approximation for search)
  return "top";
}

function formatRedditPost(p: Record<string, unknown>): string {
  const title = (p.title as string) || "(no title)";
  const subreddit = (p.subreddit as string) || (p.subreddit_name_prefixed as string) || "";
  const author = (p.author as string) || "";
  const score = (p.score as number) ?? (p.ups as number) ?? 0;
  const comments = (p.num_comments as number) ?? 0;
  const permalink = (p.permalink as string) || "";
  const url = permalink ? `https://reddit.com${permalink}` : ((p.url as string) || "");
  const body = ((p.selftext as string) || "").slice(0, 240);
  return `- **${title}** (r/${subreddit.replace(/^r\//, "")})\n  ${score} upvotes · ${comments} comments · by u/${author}\n  ${url}${body ? `\n  ${body}${body.length >= 240 ? "…" : ""}` : ""}`;
}

async function redditSearchViaComposio(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return "Your workspace code is missing — reconnect Reddit from the Tools menu.";

  const query = (args.query as string) || "";
  const subreddit = args.subreddit as string | undefined;
  const limit = Math.min((args.limit as number) || 10, 25);
  const sort = normalizeRedditSort(args.sort);

  const composioArgs: Record<string, unknown> = {
    search_query: subreddit
      ? `subreddit:${subreddit.replace(/^r\//, "")}${query ? " " + query : ""}`.trim()
      : query,
    sort,
    limit,
  };

  const result = await composioExecute({
    toolSlug: "REDDIT_SEARCH_ACROSS_SUBREDDITS",
    userId: composioUser,
    arguments: composioArgs,
  });
  if (!result.successful) return `Reddit search failed: ${result.error || "unknown"}`;

  const posts = extractRedditPosts(result.data);
  if (!posts.length) return `No Reddit results for "${query || subreddit || "(no query)"}".`;
  return `Found ${posts.length} post(s):\n\n${posts.slice(0, limit).map(formatRedditPost).join("\n\n")}`;
}

async function redditCommentsViaComposio(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return "Your workspace code is missing — reconnect Reddit from the Tools menu.";

  const permalink = (args.permalink as string) || "";
  // Composio's REDDIT_RETRIEVE_POST_COMMENTS expects the post's article ID.
  // Extract it from the permalink /r/<sub>/comments/<id>/...
  const m = permalink.match(/\/comments\/([a-z0-9]+)/i);
  const article = m ? m[1] : permalink;

  const result = await composioExecute({
    toolSlug: "REDDIT_RETRIEVE_POST_COMMENTS",
    userId: composioUser,
    arguments: { article },
  });
  if (!result.successful) return `Reddit comments fetch failed: ${result.error || "unknown"}`;

  const data = (result.data as Record<string, unknown>) || {};
  const responseData = (data.response_data as Record<string, unknown>) || data;
  const comments = (responseData.comments as Array<Record<string, unknown>>) || [];
  if (comments.length === 0) return "No comments found.";

  const lines = comments.slice(0, (args.limit as number) || 15).map((c) => {
    const author = (c.author as string) || "?";
    const body = ((c.body as string) || "").slice(0, 220);
    const score = (c.score as number) ?? (c.ups as number) ?? 0;
    return `- u/${author} (${score}): ${body}${body.length >= 220 ? "…" : ""}`;
  });
  return `${comments.length} comment(s):\n\n${lines.join("\n")}`;
}

async function redditSubredditPostsViaComposio(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  // Composio doesn't have a direct "subreddit listing" action — use search with empty query restricted to the sub.
  const subreddit = ((args.subreddit as string) || "").replace(/^r\//, "");
  return redditSearchViaComposio(ctx, {
    query: "",
    subreddit,
    sort: normalizeRedditSort(args.sort),
    limit: Math.min((args.limit as number) || 10, 25),
  });
}

async function redditSubmitPost(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  if (!(await hasRedditComposio(ctx))) return "Reddit is not connected. Ask the user to connect it from the Tools menu.";
  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return "Your workspace code is missing — reconnect Reddit from the Tools menu.";

  const text = args.text as string | undefined;
  const url = args.url as string | undefined;
  const kind = text ? "self" : url ? "link" : "self";

  const result = await composioExecute({
    toolSlug: "REDDIT_CREATE_REDDIT_POST",
    userId: composioUser,
    arguments: {
      subreddit: ((args.subreddit as string) || "").replace(/^r\//, ""),
      title: (args.title as string) || "",
      kind,
      text: text || "",
      url: url || "",
      flair_id: (args.flair_id as string) || "",
    },
  });
  if (!result.successful) return `Reddit post failed: ${result.error || "unknown"}`;
  const data = (result.data as Record<string, unknown>) || {};
  const responseData = (data.response_data as Record<string, unknown>) || data;
  const postUrl = (responseData.url as string) || (responseData.permalink as string) || "";
  return `Post submitted.${postUrl ? ` ${postUrl}` : ""}`;
}

async function redditScrapeViaComposio(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return "Your workspace code is missing — reconnect Reddit from the Tools menu.";

  const subreddit = ((args.subreddit as string) || "").replace(/^r\//, "");
  if (!subreddit) return "Error: subreddit is required for scrape_reddit.";
  const query = (args.query as string) || "";
  const sort = normalizeRedditSort(args.sort);
  const limit = Math.min(Math.max((args.limit as number) || 10, 1), 25);
  const commentsPerPost = Math.min(Math.max((args.comments_per_post as number) ?? 3, 0), 5);

  const listRes = await composioExecute({
    toolSlug: "REDDIT_SEARCH_ACROSS_SUBREDDITS",
    userId: composioUser,
    arguments: {
      search_query: query.trim()
        ? `subreddit:${subreddit} ${query.trim()}`
        : `subreddit:${subreddit}`,
      sort,
      limit,
    },
  });
  if (!listRes.successful) return `Failed to list r/${subreddit}: ${listRes.error || "unknown"}`;

  const posts = extractRedditPosts(listRes.data);
  if (!posts.length) {
    return query
      ? `No posts in r/${subreddit} matching "${query}".`
      : `No posts in r/${subreddit} (${sort}).`;
  }

  // Bounded parallel comment fetches
  const commentLookups: Array<Array<Record<string, unknown>>> = [];
  if (commentsPerPost > 0) {
    const tasks = posts.slice(0, limit).map(async (p) => {
      const permalink = (p.permalink as string) || "";
      const m = permalink.match(/\/comments\/([a-z0-9]+)/i);
      const article = m ? m[1] : (p.id as string) || "";
      if (!article) return [] as Array<Record<string, unknown>>;
      const r = await composioExecute({
        toolSlug: "REDDIT_RETRIEVE_POST_COMMENTS",
        userId: composioUser,
        arguments: { article },
      });
      if (!r.successful) return [];
      const d = (r.data as Record<string, unknown>) || {};
      const rd = (d.response_data as Record<string, unknown>) || d;
      const cs = (rd.comments as Array<Record<string, unknown>>) || [];
      return cs
        .filter((c) => (c.body as string) && !(c.stickied as boolean))
        .slice(0, commentsPerPost);
    });
    const settled = await Promise.all(tasks);
    commentLookups.push(...settled);
  } else {
    posts.slice(0, limit).forEach(() => commentLookups.push([]));
  }

  const header = query
    ? `r/${subreddit} — search "${query}" (${sort}, ${posts.length} posts):`
    : `r/${subreddit} — ${sort} (${posts.length} posts):`;

  const sections = posts.slice(0, limit).map((p, i) => {
    const title = (p.title as string) || "(no title)";
    const score = (p.score as number) ?? (p.ups as number) ?? 0;
    const nComments = (p.num_comments as number) ?? 0;
    const author = (p.author as string) || "[deleted]";
    const permalink = (p.permalink as string) || "";
    const selftext = (p.selftext as string) || "";
    const flair = (p.link_flair_text as string) || "";
    const text = selftext ? selftext.slice(0, 300) + (selftext.length > 300 ? "..." : "") : "";
    const head = [
      `${i + 1}. [${score} pts, ${nComments} comments] ${title}`,
      `   u/${author}${flair ? ` • ${flair}` : ""}`,
      text ? `   ${text}` : null,
      `   https://reddit.com${permalink}`,
    ].filter(Boolean) as string[];

    const cs = commentLookups[i];
    if (cs && cs.length > 0) {
      head.push(`   Top comments:`);
      for (const c of cs) {
        const body = ((c.body as string) || "").slice(0, 250).replace(/\n+/g, " ");
        const cAuthor = (c.author as string) || "[deleted]";
        const cScore = (c.score as number) ?? (c.ups as number) ?? 0;
        head.push(`     - [${cScore} pts] u/${cAuthor}: ${body}${((c.body as string) || "").length > 250 ? "..." : ""}`);
      }
    }
    return head.join("\n");
  });

  return `${header}\n\n${sections.join("\n\n")}`;
}

async function redditCommentOnPost(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
  if (!(await hasRedditComposio(ctx))) return "Reddit is not connected. Ask the user to connect it from the Tools menu.";
  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return "Your workspace code is missing — reconnect Reddit from the Tools menu.";

  const result = await composioExecute({
    toolSlug: "REDDIT_POST_REDDIT_COMMENT",
    userId: composioUser,
    arguments: {
      thing_id: (args.thing_id as string) || (args.post_id as string) || "",
      text: (args.text as string) || "",
    },
  });
  if (!result.successful) return `Reddit comment failed: ${result.error || "unknown"}`;
  return `Comment posted.`;
}

// ─── Generic Composio meta-tool dispatcher ──────────────────────────────────
//
// For Batch-3 toolkits we expose ONE meta-tool per toolkit instead of 20-300
// named tools. The model reads the action slug it wants from the tool's
// description, we forward to Composio. This keeps the schema budget small
// (9 tools × ~500B) regardless of toolkit breadth.

async function composioMetaDispatch(
  ctx: ToolContext,
  provider: string,
  slugPrefix: string,
  args: Record<string, unknown>
): Promise<string> {
  const action = (args.action as string) || "";
  if (!action) {
    return `Missing 'action'. Specify which ${provider} action to run (e.g. ${slugPrefix}SEND_EMAIL). See the tool description for examples.`;
  }
  // Normalize: accept bare action (SEND_EMAIL) or full slug (OUTLOOK_OUTLOOK_SEND_EMAIL)
  const slug = action.toUpperCase().startsWith(slugPrefix)
    ? action.toUpperCase()
    : `${slugPrefix}${action.toUpperCase()}`;

  const composioUser = await getComposioUserId(ctx);
  if (!composioUser) return `Workspace code missing — reconnect ${provider} from the Tools menu.`;

  // Verify integration is currently active (pre-flight guard against stale tool
  // definitions when a user has disconnected mid-conversation)
  const { data: integ } = await ctx.supabase
    .from("integrations")
    .select("status, metadata")
    .eq("user_id", ctx.userId)
    .eq("provider", provider)
    .eq("status", "active")
    .limit(1);
  if (!integ || integ.length === 0) {
    return `${provider} is not connected. Ask the user to click Connect on ${provider} in the Tools menu.`;
  }
  const meta = (integ[0].metadata || {}) as Record<string, unknown>;
  if (meta.connected_via !== "composio") {
    return `${provider} was connected via a legacy flow. Ask the user to reconnect it from the Tools menu.`;
  }

  const callArgs = { ...args };
  delete callArgs.action;

  const result = await composioExecute({
    toolSlug: slug,
    userId: composioUser,
    arguments: callArgs,
  });
  if (!result.successful) return `${provider} ${slug} failed: ${result.error || "unknown"}`;

  // Return a compact summary of the result payload — avoid dumping huge blobs.
  try {
    const data = (result.data as Record<string, unknown>) || {};
    const response = (data.response_data as unknown) ?? data;
    const str = typeof response === "string" ? response : JSON.stringify(response, null, 2);
    return str.length > 4000 ? str.slice(0, 4000) + "\n\n[...truncated]" : str;
  } catch {
    return `${provider} ${slug} succeeded.`;
  }
}

async function gcalTool(
  ctx: ToolContext,
  action: string,
  args: Record<string, unknown>
): Promise<string> {
  // Verify Google Calendar integration is active in DB
  const active = await isGoogleIntegrationActive(ctx, "google_calendar");
  if (!active) return "Google Calendar is not connected. Ask the user to connect it from the Tools menu.";

  // New connections route through Composio
  const backend = await getIntegrationBackend(ctx, "google_calendar");
  if (backend === "composio") {
    return gcalToolComposio(ctx, action, args);
  }

  const token = await refreshGoogleToken(ctx.userId);
  if (!token) return "Google Calendar token has expired or been revoked. Ask the user to reconnect from the Tools menu.";

  const BASE = "https://www.googleapis.com/calendar/v3";

  try {
    if (action === "list") {
      const maxResults = Math.min((args.max_results as number) || 10, 50);
      const timeMin = (args.time_min as string) || new Date().toISOString();
      const params = new URLSearchParams({
        maxResults: String(maxResults),
        timeMin,
        orderBy: "startTime",
        singleEvents: "true",
      });
      if (args.time_max) params.set("timeMax", args.time_max as string);
      if (args.query) params.set("q", args.query as string);

      const res = await fetch(`${BASE}/calendars/primary/events?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json();
        return `Calendar error: ${err.error?.message || res.statusText}`;
      }
      const data = await res.json();
      const events = data.items || [];

      if (events.length === 0) return "No upcoming events found.";

      const lines = events.map((ev: Record<string, unknown>) => {
        const start = (ev.start as Record<string, string>)?.dateTime || (ev.start as Record<string, string>)?.date || "?";
        const end = (ev.end as Record<string, string>)?.dateTime || (ev.end as Record<string, string>)?.date || "";
        const attendees = (ev.attendees as Array<Record<string, string>>) || [];
        const attendeeStr = attendees.length > 0
          ? `\n  Attendees: ${attendees.map(a => a.email).join(", ")}`
          : "";
        return `- **${ev.summary || "(no title)"}** (ID: ${ev.id})\n  ${start}${end ? ` → ${end}` : ""}${ev.location ? `\n  Location: ${ev.location}` : ""}${attendeeStr}`;
      });

      return `Found ${events.length} event(s):\n\n${lines.join("\n\n")}`;
    }

    if (action === "create") {
      const summary = args.summary as string;
      const start = args.start as string;
      const end = (args.end as string) || new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString();

      const event: Record<string, unknown> = {
        summary,
        start: { dateTime: start },
        end: { dateTime: end },
      };
      if (args.description) event.description = args.description as string;
      if (args.location) event.location = args.location as string;
      if (args.attendees) {
        event.attendees = (args.attendees as string).split(",").map(e => ({ email: e.trim() }));
      }

      const res = await fetch(`${BASE}/calendars/primary/events?sendUpdates=all`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      });

      if (!res.ok) {
        const err = await res.json();
        return `Failed to create event: ${err.error?.message || res.statusText}`;
      }

      const created = await res.json();
      return `Event created: **${created.summary}** on ${created.start?.dateTime || created.start?.date}\nLink: ${created.htmlLink || ""}`;
    }

    if (action === "delete") {
      const eventId = args.event_id as string;
      const sendUpdates = (args.send_updates as string) || "all";

      const res = await fetch(`${BASE}/calendars/primary/events/${eventId}?sendUpdates=${sendUpdates}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok && res.status !== 204) {
        const err = await res.json().catch(() => ({}));
        return `Failed to delete event: ${(err as Record<string, Record<string, string>>).error?.message || res.statusText}`;
      }

      return "Event deleted successfully.";
    }

    return `Unknown Calendar action: ${action}`;
  } catch (err) {
    console.error("[gcalTool]", err);
    return "Google Calendar request failed. The token may have expired — ask the user to reconnect.";
  }
}

// ─── Outreach Pipeline Tool ─────────────────────────────────────────────────

async function outreachPipelineTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const action = (args.action as string) || "list";

  switch (action) {
    case "list": {
      const { data, error } = await ctx.supabase
        .from("outreach_campaigns")
        .select("id, name, status, stats, created_at, updated_at")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) return `Error listing campaigns: ${error.message}`;
      if (!data?.length) return "No outreach campaigns found. Use action='create' to start one.";

      return data.map((c) => {
        const stats = c.stats || {};
        return `**${c.name}** (${c.status})\nID: ${c.id}\nSourced: ${stats.sourced || 0} | Filtered: ${stats.filtered || 0} | Researched: ${stats.researched || 0} | Scored: ${stats.scored || 0} | Activated: ${stats.activated || 0}\nCreated: ${c.created_at}`;
      }).join("\n\n");
    }

    case "create": {
      const name = (args.name as string) || "New Campaign";
      const icpCriteria = (args.icp_criteria as Record<string, unknown>) || {};
      const senderContext = (args.sender_context as string) || null;
      const sequenceId = (args.sequence_id as string) || null;

      const { data, error } = await ctx.supabase
        .from("outreach_campaigns")
        .insert({
          user_id: ctx.userId,
          name,
          status: "draft",
          icp_criteria: icpCriteria,
          sender_context: senderContext,
          sequence_id: sequenceId,
        })
        .select()
        .single();

      if (error) return `Error creating campaign: ${error.message}`;
      return `Campaign created: **${data.name}** (ID: ${data.id})\nStatus: draft\n\nNext: use action='add_leads' to add leads, then action='run' to process them through the pipeline.`;
    }

    case "add_leads": {
      const campaignId = args.campaign_id as string;
      if (!campaignId) return "Error: campaign_id is required";

      const leads = args.leads as Array<Record<string, string>> | undefined;
      if (!leads?.length) return "Error: leads array is required (non-empty)";

      // Verify campaign ownership
      const { data: campaign, error: campErr } = await ctx.supabase
        .from("outreach_campaigns")
        .select("id, user_id, name, status, icp_criteria, source_config, sender_context, sequence_id, stats")
        .eq("id", campaignId)
        .eq("user_id", ctx.userId)
        .single();

      if (campErr || !campaign) return "Campaign not found or not owned by you.";

      const { phaseSource } = await import("@/lib/outreach/pipeline");
      const result = await phaseSource(ctx.supabase, campaign, leads);

      // Update campaign status
      await ctx.supabase
        .from("outreach_campaigns")
        .update({ status: "sourcing", updated_at: new Date().toISOString() })
        .eq("id", campaignId);

      return `Added ${result.succeeded} leads to campaign "${campaign.name}".\nFailed: ${result.failed}${result.errors.length ? `\nErrors: ${result.errors.join(", ")}` : ""}\n\nUse action='run' with phase='all' to process them through the pipeline.`;
    }

    case "run": {
      const campaignId = args.campaign_id as string;
      if (!campaignId) return "Error: campaign_id is required";

      const phase = (args.phase as string) || "all";

      const { data: campaign, error: campErr } = await ctx.supabase
        .from("outreach_campaigns")
        .select("id, user_id, name, status, icp_criteria, source_config, sender_context, sequence_id, stats")
        .eq("id", campaignId)
        .eq("user_id", ctx.userId)
        .single();

      if (campErr || !campaign) return "Campaign not found or not owned by you.";

      const pipeline = await import("@/lib/outreach/pipeline");

      if (phase === "all") {
        const { phases, summary } = await pipeline.runPipeline(ctx.supabase, campaign);

        // Fetch what Gemma actually produced so Ultron can report it
        const { data: processedLeads } = await ctx.supabase
          .from("outreach_pipeline_leads")
          .select("company_name, contact_name, contact_email, score, tier, dossier, outreach_content, stage")
          .eq("campaign_id", campaignId)
          .in("stage", ["ready", "activated"])
          .order("score", { ascending: false })
          .limit(10);

        let gemmaOutput = "";
        if (processedLeads?.length) {
          gemmaOutput = "\n\n--- GEMMA OUTPUT ---\n";
          for (const lead of processedLeads) {
            gemmaOutput += `\n**${lead.company_name || "Unknown"}** (${lead.contact_name || "?"}) — Score: ${lead.score}/100, Tier: ${lead.tier}\n`;

            if (lead.dossier) {
              const d = lead.dossier as Record<string, unknown>;
              if (d.pain_signals) gemmaOutput += `Pain signals: ${(d.pain_signals as string[]).slice(0, 3).join("; ")}\n`;
              if (d.hooks) gemmaOutput += `Outreach hooks: ${(d.hooks as string[]).slice(0, 3).join("; ")}\n`;
              if (d.tech_stack) gemmaOutput += `Tech: ${(d.tech_stack as string[]).slice(0, 5).join(", ")}\n`;
            }

            if (lead.outreach_content) {
              const oc = lead.outreach_content as Record<string, unknown>;
              const emails = oc.emails as Array<{ type: string; subject: string }> | undefined;
              if (emails?.length) {
                gemmaOutput += `Generated emails:\n`;
                for (const e of emails) {
                  gemmaOutput += `  - [${e.type}] ${e.subject}\n`;
                }
              }
              if (oc.linkedin_note) gemmaOutput += `LinkedIn note: ${(oc.linkedin_note as string).slice(0, 150)}...\n`;
            }

            if (lead.contact_email) gemmaOutput += `Email: ${lead.contact_email}\n`;
          }
        }

        return `Pipeline run complete for "${campaign.name}":\n${summary}\n\nDetails:\n${Object.entries(phases).map(([p, r]) => `- ${p}: ${r.succeeded}/${r.processed} succeeded, ${r.failed} failed${r.errors.length ? ` (${r.errors[0]})` : ""}`).join("\n")}${gemmaOutput}`;
      }

      let result;
      switch (phase) {
        case "filter":
          result = await pipeline.phaseFilter(ctx.supabase, campaign);
          break;
        case "enrich":
          result = await pipeline.phaseEnrich(ctx.supabase, campaign);
          break;
        case "research":
          result = await pipeline.phaseResearch(ctx.supabase, campaign);
          break;
        case "synthesize":
          result = await pipeline.phaseSynthesize(ctx.supabase, campaign);
          break;
        case "activate":
          result = await pipeline.phaseActivate(ctx.supabase, campaign);
          break;
        default:
          return `Unknown phase: ${phase}. Use: all, filter, enrich, research, synthesize, activate.`;
      }

      return `Phase "${phase}" complete for "${campaign.name}":\n- Processed: ${result.processed}\n- Succeeded: ${result.succeeded}\n- Failed: ${result.failed}${result.errors.length ? `\n- Errors: ${result.errors.join(", ")}` : ""}`;
    }

    case "status": {
      const campaignId = args.campaign_id as string;
      if (!campaignId) return "Error: campaign_id is required";

      const { data: campaign, error } = await ctx.supabase
        .from("outreach_campaigns")
        .select("*")
        .eq("id", campaignId)
        .eq("user_id", ctx.userId)
        .single();

      if (error || !campaign) return "Campaign not found.";

      // Count leads by stage
      const { data: stageCounts } = await ctx.supabase
        .from("outreach_pipeline_leads")
        .select("stage")
        .eq("campaign_id", campaignId);

      const counts: Record<string, number> = {};
      for (const row of stageCounts || []) {
        counts[row.stage] = (counts[row.stage] || 0) + 1;
      }

      // Recent runs
      const { data: runs } = await ctx.supabase
        .from("outreach_pipeline_runs")
        .select("phase, status, input_count, output_count, error_count, started_at, completed_at")
        .eq("campaign_id", campaignId)
        .order("started_at", { ascending: false })
        .limit(5);

      let out = `**${campaign.name}** — ${campaign.status}\n\n`;
      out += `**Pipeline stages:**\n`;
      for (const stage of ["sourced", "filtered", "researching", "researched", "scored", "ready", "activated", "skipped"]) {
        if (counts[stage]) out += `- ${stage}: ${counts[stage]}\n`;
      }

      if (runs?.length) {
        out += `\n**Recent runs:**\n`;
        for (const r of runs) {
          out += `- ${r.phase} (${r.status}): ${r.output_count}/${r.input_count} ok, ${r.error_count} errors — ${r.started_at}\n`;
        }
      }

      return out;
    }

    case "results": {
      const campaignId = args.campaign_id as string;
      if (!campaignId) return "Error: campaign_id is required";

      const { data: leads, error } = await ctx.supabase
        .from("outreach_pipeline_leads")
        .select("company_name, contact_name, contact_email, stage, score, tier, error")
        .eq("campaign_id", campaignId)
        .eq("user_id", ctx.userId)
        .in("stage", ["ready", "activated"])
        .order("score", { ascending: false })
        .limit(50);

      if (error) return `Error: ${error.message}`;
      if (!leads?.length) return "No ready/activated leads yet. Run the pipeline first.";

      return leads.map((l, i) => {
        return `${i + 1}. **${l.company_name || "Unknown"}** — ${l.contact_name || "?"} (${l.contact_email || "no email"})\n   Score: ${l.score || "?"}/100, Tier: ${l.tier || "?"}, Stage: ${l.stage}`;
      }).join("\n");
    }

    case "save_linkedin_cookie": {
      const liAt = args.li_at as string;
      if (!liAt) return "Error: li_at cookie value is required. Ask the user to paste their LinkedIn li_at cookie.";

      const { encrypt } = await import("@/lib/encryption");

      // Store as a special social account entry
      const { error } = await ctx.supabase
        .from("social_accounts")
        .upsert(
          {
            user_id: ctx.userId,
            provider: "linkedin_cookie",
            provider_account_id: "li_at",
            access_token: encrypt(liAt),
            refresh_token: null,
            token_expires_at: null,
            scopes: ["email_enrichment"],
            status: "active",
            username: null,
            display_name: "LinkedIn Cookie",
            avatar_url: null,
            metadata: {},
            last_synced_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,provider,provider_account_id" }
        );

      if (error) return `Error saving cookie: ${error.message}`;
      return "LinkedIn li_at cookie saved and encrypted. Email enrichment is now enabled for your campaigns.";
    }

    case "check_linkedin_cookie": {
      const { data } = await ctx.supabase
        .from("social_accounts")
        .select("id, status, updated_at")
        .eq("user_id", ctx.userId)
        .eq("provider", "linkedin_cookie")
        .eq("provider_account_id", "li_at")
        .single();

      if (!data) return "No LinkedIn cookie stored. Ask the user to provide their li_at cookie so email enrichment can work. They can find it in browser DevTools → Application → Cookies → linkedin.com → li_at.";
      const daysAgo = Math.floor((Date.now() - new Date(data.updated_at).getTime()) / (1000 * 60 * 60 * 24));
      if (daysAgo > 14) {
        return `⚠️ LinkedIn cookie may be stale (saved ${daysAgo} days ago — last updated: ${data.updated_at}). LinkedIn session cookies expire after 1-4 weeks. Ask the user to refresh it: go to linkedin.com → DevTools (F12) → Application → Cookies → linkedin.com → copy the li_at value → paste it here.`;
      }
      return `LinkedIn cookie is stored (saved ${daysAgo} days ago, last updated: ${data.updated_at}). Email enrichment is ready.`;
    }

    default:
      return `Unknown action: "${action}". Valid: list, create, add_leads, run, status, results, save_linkedin_cookie, check_linkedin_cookie.`;
  }
}

// ─── Gemma Delegated Task Tools ───────────────────────────────────────────

async function gemmaRepurposeContentTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const content = args.content as string;
  if (!content) return "Error: content is required.";
  const sourceType = (args.source_type as string) || "other";
  const platforms = (args.platforms as string[]) || ["twitter", "linkedin"];
  const saveAsDrafts = args.save_as_drafts === true;

  // Get user's voice/tone from company profile
  let voiceTone: string | undefined;
  const { data: profile } = await ctx.supabase
    .from("company_profiles")
    .select("voice_tone")
    .eq("user_id", ctx.userId)
    .single();
  if (profile?.voice_tone) voiceTone = profile.voice_tone;

  const { repurposeContent } = await import("@/lib/cloudflare-ai");
  const result = await repurposeContent(content, sourceType, platforms, voiceTone);

  if (!result.ok) return `Gemma error: ${result.error}`;
  if (!result.response) return "Gemma returned no output.";

  // Try to parse JSON
  let parsed: Record<string, unknown> | null = null;
  try {
    const jsonMatch = result.response.match(/\{[\s\S]*\}/);
    if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
  } catch { /* return raw if parse fails */ }

  // Save as draft social posts if requested
  if (saveAsDrafts && parsed?.variants) {
    const variants = parsed.variants as Array<{ platform: string; content: string; subject_line?: string; hashtags?: string[] }>;
    for (const v of variants) {
      const platformMap: Record<string, string> = { twitter: "twitter", linkedin: "linkedin", instagram: "instagram" };
      const provider = platformMap[v.platform];
      if (!provider) continue; // skip newsletter — not a social post

      await ctx.supabase.from("social_posts").insert({
        user_id: ctx.userId,
        platform: provider,
        post_type: "text",
        content: v.content + (v.hashtags?.length ? "\n\n" + v.hashtags.map(h => `#${h}`).join(" ") : ""),
        status: "draft",
        metadata: { source: "gemma_repurpose", source_type: sourceType },
      });
    }
  }

  // Format output
  if (parsed?.variants) {
    const variants = parsed.variants as Array<{ platform: string; content: string; subject_line?: string; hashtags?: string[]; thread?: string[] }>;
    let out = `**Content repurposed** (${result.latency_ms}ms, ${result.input_tokens || "?"}→${result.output_tokens || "?"} tokens)\n\n`;

    for (const v of variants) {
      out += `### ${v.platform.toUpperCase()}\n`;
      out += v.content + "\n";
      if (v.hashtags?.length) out += `Hashtags: ${v.hashtags.map(h => `#${h}`).join(" ")}\n`;
      if (v.subject_line) out += `Subject: ${v.subject_line}\n`;
      if (v.thread?.length) out += `Thread (${v.thread.length} tweets):\n${v.thread.map((t, i) => `  ${i + 1}. ${t}`).join("\n")}\n`;
      out += "\n";
    }

    if (parsed.key_angles) out += `**Key angles:** ${(parsed.key_angles as string[]).join("; ")}\n`;
    if (parsed.suggested_cta) out += `**Suggested CTA:** ${parsed.suggested_cta}\n`;
    if (saveAsDrafts) out += `\n✓ Saved as draft social posts.`;

    return out;
  }

  return `**Gemma output** (${result.latency_ms}ms):\n${result.response}`;
}

async function gemmaDraftReplyTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const incomingEmail = args.incoming_email as string;
  if (!incomingEmail) return "Error: incoming_email is required.";
  const threadContext = (args.thread_context as string) || "(no previous thread)";
  const leadId = args.lead_id as string | undefined;
  let senderContext = args.sender_context as string | undefined;

  // Get sender context from company profile if not provided
  if (!senderContext) {
    const { data: profile } = await ctx.supabase
      .from("company_profiles")
      .select("business_name, description, icp")
      .eq("user_id", ctx.userId)
      .single();
    if (profile) {
      senderContext = `Company: ${profile.business_name || "Unknown"}\nDescription: ${profile.description || "N/A"}\nICP: ${profile.icp || "N/A"}`;
    } else {
      senderContext = "(no company profile available)";
    }
  }

  // Pull lead dossier + CRM activity if lead_id provided
  let leadDossier = "(no lead dossier available)";
  if (leadId) {
    // Check outreach_pipeline_leads for dossier
    const { data: pipelineLead } = await ctx.supabase
      .from("outreach_pipeline_leads")
      .select("dossier, company_name, contact_name, score, tier")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (pipelineLead?.dossier) {
      leadDossier = JSON.stringify(pipelineLead.dossier);
    } else {
      // Fall back to lead record
      const { data: lead } = await ctx.supabase
        .from("leads")
        .select("name, company, title, industry, score, status, lead_source, notes, research_summary")
        .eq("id", leadId)
        .single();
      if (lead) leadDossier = JSON.stringify(lead);
    }

    // Get recent CRM activity
    const { data: activities } = await ctx.supabase
      .from("crm_activities")
      .select("type, title, description, created_at")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false })
      .limit(10);

    if (activities?.length) {
      leadDossier += `\n\nRecent activity:\n${activities.map(a => `- [${a.type}] ${a.title}: ${a.description || ""} (${a.created_at})`).join("\n")}`;
    }
  }

  const { draftEmailReply } = await import("@/lib/cloudflare-ai");
  const result = await draftEmailReply(incomingEmail, threadContext, leadDossier, senderContext);

  if (!result.ok) return `Gemma error: ${result.error}`;
  if (!result.response) return "Gemma returned no output.";

  // Try to parse JSON
  let parsed: Record<string, unknown> | null = null;
  try {
    const jsonMatch = result.response.match(/\{[\s\S]*\}/);
    if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
  } catch { /* return raw if parse fails */ }

  if (parsed) {
    let out = `**Email Reply Draft** (${result.latency_ms}ms)\n\n`;

    const reply = parsed.reply as { subject?: string; body?: string } | undefined;
    if (reply) {
      if (reply.subject) out += `**Subject:** ${reply.subject}\n\n`;
      out += `**Draft:**\n${reply.body || "(empty)"}\n\n`;
    }

    const analysis = parsed.analysis as { sentiment?: string; intent?: string; buying_signals?: string[]; objections?: string[]; urgency?: string } | undefined;
    if (analysis) {
      out += `**Analysis:**\n`;
      out += `- Sentiment: ${analysis.sentiment || "?"}\n`;
      out += `- Intent: ${analysis.intent || "?"}\n`;
      out += `- Urgency: ${analysis.urgency || "?"}\n`;
      if (analysis.buying_signals?.length) out += `- Buying signals: ${analysis.buying_signals.join("; ")}\n`;
      if (analysis.objections?.length) out += `- Objections: ${analysis.objections.join("; ")}\n`;
      out += "\n";
    }

    const actions = parsed.suggested_actions as string[] | undefined;
    if (actions?.length) out += `**Suggested next steps:** ${actions.join("; ")}\n\n`;

    const alts = parsed.alternative_approaches as Array<{ tone: string; body: string }> | undefined;
    if (alts?.length) {
      out += `**Alternative approaches:**\n`;
      for (const alt of alts) {
        out += `- *${alt.tone}*: ${alt.body.slice(0, 200)}${alt.body.length > 200 ? "..." : ""}\n`;
      }
    }

    return out;
  }

  return `**Gemma output** (${result.latency_ms}ms):\n${result.response}`;
}

async function gemmaMeetingBriefTool(
  ctx: ToolContext,
  args: Record<string, unknown>
): Promise<string> {
  const meetingTitle = (args.meeting_title as string) || "Upcoming Meeting";
  const attendees = (args.attendees as string) || "Unknown";
  const leadId = args.lead_id as string | undefined;
  const companyName = args.company_name as string | undefined;
  const meetingDate = args.meeting_date as string | undefined;

  // Get sender context
  let senderContext = "(no company profile)";
  const { data: profile } = await ctx.supabase
    .from("company_profiles")
    .select("business_name, description, icp, industry")
    .eq("user_id", ctx.userId)
    .single();
  if (profile) {
    senderContext = `Company: ${profile.business_name || "Unknown"}\nDescription: ${profile.description || "N/A"}\nICP: ${profile.icp || "N/A"}\nIndustry: ${profile.industry || "N/A"}`;
  }

  // Find lead by ID or company name
  let resolvedLeadId = leadId;
  if (!resolvedLeadId && companyName) {
    const { data: leads } = await ctx.supabase
      .from("leads")
      .select("id")
      .ilike("company", `%${companyName}%`)
      .eq("user_id", ctx.userId)
      .limit(1);
    if (leads?.length) resolvedLeadId = leads[0].id;
  }

  // Pull dossier
  let leadDossier = "(no lead dossier available)";
  if (resolvedLeadId) {
    const { data: pipelineLead } = await ctx.supabase
      .from("outreach_pipeline_leads")
      .select("dossier, company_name, contact_name, score, tier, outreach_content")
      .eq("lead_id", resolvedLeadId)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (pipelineLead?.dossier) {
      leadDossier = JSON.stringify(pipelineLead.dossier);
    } else {
      const { data: lead } = await ctx.supabase
        .from("leads")
        .select("name, company, title, email, industry, score, status, lead_source, notes, research_summary, company_domain")
        .eq("id", resolvedLeadId)
        .single();
      if (lead) leadDossier = JSON.stringify(lead);
    }
  }

  // Pull CRM activity
  let crmActivity = "(no CRM activity)";
  if (resolvedLeadId) {
    const { data: activities } = await ctx.supabase
      .from("crm_activities")
      .select("type, title, description, created_at")
      .eq("lead_id", resolvedLeadId)
      .order("created_at", { ascending: false })
      .limit(15);

    if (activities?.length) {
      crmActivity = activities.map(a => `[${a.created_at}] ${a.type}: ${a.title}${a.description ? ` — ${a.description}` : ""}`).join("\n");
    }

    // Also pull deals
    const { data: deals } = await ctx.supabase
      .from("deals")
      .select("title, stage, value, currency, expected_close, created_at")
      .eq("lead_id", resolvedLeadId)
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(5);

    if (deals?.length) {
      crmActivity += "\n\nDeals:\n" + deals.map(d => `- ${d.title} (${d.stage}) — ${d.currency || "$"}${d.value || "?"}, close: ${d.expected_close || "?"}`).join("\n");
    }
  }

  const titleWithDate = meetingDate ? `${meetingTitle} (${meetingDate})` : meetingTitle;
  const { generateMeetingBrief } = await import("@/lib/cloudflare-ai");
  const result = await generateMeetingBrief(titleWithDate, attendees, leadDossier, crmActivity, senderContext);

  if (!result.ok) return `Gemma error: ${result.error}`;
  if (!result.response) return "Gemma returned no output.";

  // Try to parse JSON
  let parsed: Record<string, unknown> | null = null;
  try {
    const jsonMatch = result.response.match(/\{[\s\S]*\}/);
    if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
  } catch { /* return raw if parse fails */ }

  if (parsed) {
    const brief = (parsed.brief || parsed) as Record<string, unknown>;
    let out = `**Meeting Brief** (${result.latency_ms}ms)\n\n`;

    if (brief.executive_summary) out += `**Executive Summary:** ${brief.executive_summary}\n\n`;

    const snap = brief.company_snapshot as Record<string, unknown> | undefined;
    if (snap) {
      out += `**Company:** ${snap.name || "?"} — ${snap.industry || "?"}, ${snap.size || "?"}\n`;
      if (snap.key_facts) out += `Key facts: ${(snap.key_facts as string[]).join("; ")}\n\n`;
    }

    const profiles = brief.attendee_profiles as Array<{ name: string; title: string; background?: string }> | undefined;
    if (profiles?.length) {
      out += `**Attendees:**\n`;
      for (const p of profiles) {
        out += `- **${p.name}** (${p.title})${p.background ? ` — ${p.background}` : ""}\n`;
      }
      out += "\n";
    }

    const history = brief.relationship_history as Record<string, unknown> | undefined;
    if (history) {
      out += `**Relationship:** Stage: ${history.current_stage || "?"}, Deal value: ${history.deal_value || "N/A"}\n`;
      if (history.touchpoints) out += `Touchpoints: ${(history.touchpoints as string[]).join("; ")}\n`;
      out += "\n";
    }

    const talkingPoints = brief.talking_points as Array<{ topic: string; why_it_matters: string; suggested_framing: string }> | undefined;
    if (talkingPoints?.length) {
      out += `**Talking Points:**\n`;
      for (const tp of talkingPoints) {
        out += `- **${tp.topic}**: ${tp.why_it_matters}\n  → *${tp.suggested_framing}*\n`;
      }
      out += "\n";
    }

    const questions = brief.questions_to_ask as string[] | undefined;
    if (questions?.length) out += `**Questions to Ask:**\n${questions.map(q => `- ${q}`).join("\n")}\n\n`;

    const landmines = brief.landmines as string[] | undefined;
    if (landmines?.length) out += `**Landmines (avoid):**\n${landmines.map(l => `- ${l}`).join("\n")}\n\n`;

    const outcomes = brief.desired_outcomes as string[] | undefined;
    if (outcomes?.length) out += `**Desired Outcomes:**\n${outcomes.map(o => `- ${o}`).join("\n")}\n\n`;

    const nextSteps = brief.next_steps_to_propose as string[] | undefined;
    if (nextSteps?.length) out += `**Next Steps to Propose:**\n${nextSteps.map(n => `- ${n}`).join("\n")}\n`;

    return out;
  }

  return `**Gemma output** (${result.latency_ms}ms):\n${result.response}`;
}

