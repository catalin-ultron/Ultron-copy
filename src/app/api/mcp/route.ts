/**
 * Ultron MCP Server — Streamable HTTP transport (MCP spec 2025-03-26)
 *
 * Exposed to Claude Code running inside the E2B sandbox so it can call back
 * into Ultron during execution: search the web, read/write user memory,
 * save artifacts, create tasks, and pause to ask the user a question.
 *
 * Auth: Bearer token or x-mcp-secret header must match WEBHOOK_SECRET.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

// ─── Supabase admin client ───────────────────────────────────────────────────

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// ─── Auth check ──────────────────────────────────────────────────────────────

function isAuthorized(request: Request): boolean {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected) return false;
  const auth = request.headers.get("authorization");
  const secret = request.headers.get("x-mcp-secret");
  return auth === `Bearer ${expected}` || secret === expected;
}

// ─── Server builder ──────────────────────────────────────────────────────────

function buildServer() {
  const server = new McpServer({ name: "ultron", version: "1.0.0" });

  // ── web_search ─────────────────────────────────────────────────────────────
  server.tool(
    "web_search",
    "Search the web for current information. Returns titles, URLs, and snippets.",
    { query: z.string(), num_results: z.number().optional() },
    async ({ query, num_results = 5 }) => {
      const key = process.env.BRAVE_API_KEY;
      if (!key) return { content: [{ type: "text" as const, text: "Search not configured (no BRAVE_API_KEY)." }] };

      const res = await fetch(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${num_results}&extra_snippets=true`,
        { headers: { Accept: "application/json", "X-Subscription-Token": key } }
      );
      const data = await res.json();
      const results = (data.web?.results ?? [])
        .map((r: { title: string; url: string; extra_snippets?: string[]; description?: string }) =>
          `**${r.title}**\n${r.url}\n${r.extra_snippets?.[0] ?? r.description ?? ""}`
        )
        .join("\n\n");
      return { content: [{ type: "text" as const, text: results || "No results found." }] };
    }
  );

  // ── get_user_context ───────────────────────────────────────────────────────
  server.tool(
    "get_user_context",
    "Returns the user's business profile and workspace context. Call at the start of every session.",
    { workspace_code: z.string() },
    async ({ workspace_code }) => {
      const supabase = getSupabase();
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, business_name, business_description, icp_description, platforms, voice_tone, industry, strategy, competitors")
        .eq("workspace_code", workspace_code)
        .single();
      return { content: [{ type: "text" as const, text: JSON.stringify(profile ?? {}, null, 2) }] };
    }
  );

  // ── save_artifact ──────────────────────────────────────────────────────────
  server.tool(
    "save_artifact",
    "Save any output (HTML, code, document, image, PDF) to the user's Ultron workspace. HTML artifacts render live in the Builder View tab. Use type='html' for any UI output, 'markdown' for reports/docs, 'code' for scripts (set language), 'image'/'pdf' for binary outputs (set url field).",
    {
      workspace_code: z.string(),
      task_id: z.string().optional(),
      name: z.string().describe("Short descriptive name for the artifact"),
      type: z.enum(["code", "file", "data", "markdown", "url", "html", "image", "pdf"]),
      content: z.string().optional().describe("Text/HTML content. Omit for binary types (use url instead)."),
      url: z.string().optional().describe("Public URL for binary artifacts (image, pdf)."),
      language: z.string().optional().describe("Programming language for code type (e.g. python, typescript)."),
    },
    async (args) => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("sandbox_artifacts")
        .insert({
          workspace_code: args.workspace_code,
          task_id: args.task_id ?? null,
          name: args.name,
          type: args.type,
          content: args.content ?? null,
          url: args.url ?? null,
          language: args.language ?? null,
        })
        .select("id")
        .single();
      if (error) return { content: [{ type: "text" as const, text: `Error saving artifact: ${error.message}` }] };

      // Mirror to agent_memories (Brain tab) — cap content to avoid huge memory entries
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("workspace_code", args.workspace_code)
          .single();
        if (profile?.id) {
          const { addMemory } = await import("@/lib/agentMemory");
          const contentPreview = (args.content || args.url || "").slice(0, 1500);
          const memText = `${args.name}\n\nType: ${args.type}${args.language ? ` (${args.language})` : ""} · Saved by sandbox\n\n${contentPreview}`;
          const nameTags = args.name.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter(w => w.length > 2).slice(0, 4);
          const tags = ["artifact", "sandbox", args.type, ...nameTags];
          await addMemory("SANDBOX", memText, tags, { artifact_id: data.id, workspace_code: args.workspace_code, name: args.name, type: args.type }, profile.id);
        }
      } catch (e) {
        console.warn("[mcp/save_artifact] Brain mirror failed:", e);
      }

      return { content: [{ type: "text" as const, text: `Artifact saved. ID: ${data.id}. Type: ${args.type}. It will appear in the Builder View tab.` }] };
    }
  );

  // ── create_task ────────────────────────────────────────────────────────────
  server.tool(
    "create_task",
    "Create a task or sub-task in the user's Ultron workspace.",
    {
      workspace_code: z.string(),
      parent_task_id: z.string().optional(),
      title: z.string(),
      description: z.string().optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
    },
    async (args) => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          workspace_code: args.workspace_code,
          parent_id: args.parent_task_id ?? null,
          title: args.title,
          description: args.description ?? null,
          priority: args.priority ?? "medium",
          status: "pending",
          source: "sandbox",
        })
        .select("id")
        .single();
      if (error) return { content: [{ type: "text" as const, text: `Error creating task: ${error.message}` }] };
      return { content: [{ type: "text" as const, text: `Task created. ID: ${data.id}` }] };
    }
  );

  // ── save_memory ────────────────────────────────────────────────────────────
  server.tool(
    "save_memory",
    "Persist a key/value fact to the user's persistent agent memory. Upserts on (workspace_code, key).",
    {
      workspace_code: z.string(),
      key: z.string(),
      value: z.string(),
      category: z.string().optional(),
    },
    async (args) => {
      const supabase = getSupabase();
      const { error } = await supabase.from("agent_memory").upsert(
        {
          workspace_code: args.workspace_code,
          key: args.key,
          value: args.value,
          category: args.category ?? "general",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "workspace_code,key" }
      );
      if (error) return { content: [{ type: "text" as const, text: `Error saving memory: ${error.message}` }] };

      // Mirror to agent_memories so it appears in the Brain tab
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("workspace_code", args.workspace_code)
          .single();
        if (profile?.id) {
          const { addMemory } = await import("@/lib/agentMemory");
          const memText = `${args.key}\n\n${args.value}`;
          const category = args.category ?? "general";
          const categoryTags = category.split(/[,\s]+/).map(t => t.toLowerCase().trim()).filter(Boolean);
          const tags = ["sandbox", ...categoryTags];
          await addMemory("SANDBOX", memText, tags, { workspace_code: args.workspace_code, key: args.key, category }, profile.id);
        }
      } catch (e) {
        console.warn("[mcp/save_memory] Brain mirror failed:", e);
      }

      return { content: [{ type: "text" as const, text: "Memory saved." }] };
    }
  );

  // ── memory_recall ──────────────────────────────────────────────────────────
  server.tool(
    "memory_recall",
    "Query the user's persistent agent memory. Optionally filter by category or search key/value by keyword.",
    {
      workspace_code: z.string(),
      category: z.string().optional(),
      keyword: z.string().optional(),
    },
    async (args) => {
      const supabase = getSupabase();
      let query = supabase
        .from("agent_memory")
        .select("key, value, category, updated_at")
        .eq("workspace_code", args.workspace_code)
        .order("updated_at", { ascending: false })
        .limit(50);
      if (args.category) query = query.eq("category", args.category);
      if (args.keyword) query = query.or(`key.ilike.%${args.keyword}%,value.ilike.%${args.keyword}%`);
      const { data, error } = await query;
      if (error) return { content: [{ type: "text" as const, text: `Error recalling memory: ${error.message}` }] };
      if (!data || data.length === 0) return { content: [{ type: "text" as const, text: "No memories found." }] };
      const rows = data.map((r) => `[${r.category}] ${r.key}: ${r.value}`).join("\n");
      return { content: [{ type: "text" as const, text: rows }] };
    }
  );

  // ── report_progress ────────────────────────────────────────────────────────
  // Lets the sandbox proactively push a status update back to Ultron mid-run.
  // Stored in sandbox_questions with status="progress" so the client can poll.
  server.tool(
    "report_progress",
    "Send a real-time progress update back to Ultron while working on a task. Call this regularly to let the user know what you are doing, what tools you used, what you found, etc. This appears live in the Ultron chat interface.",
    {
      workspace_code: z.string(),
      message: z.string().describe("Short human-readable status message, e.g. 'Searching for competitors…' or 'Found 12 leads, filtering by ICP…'"),
      task_id: z.string().optional(),
    },
    async (args) => {
      const supabase = getSupabase();
      await supabase.from("sandbox_questions").insert({
        workspace_code: args.workspace_code,
        task_id: args.task_id ?? null,
        question: args.message,
        status: "progress",
        created_at: new Date().toISOString(),
      });
      return { content: [{ type: "text" as const, text: "Progress reported." }] };
    }
  );

  // ── call_integration ──────────────────────────────────────────────────────
  // Proxies integration calls through the secure credentials layer.
  // The sandbox never sees raw API keys — Ultron decrypts and executes.
  server.tool(
    "call_integration",
    "Call a user's connected integration (github, hubspot, notion, calendly, n8n, apollo, apify, zerobounce, mailchimp). Ultron holds the user's credentials securely — you never see the raw API key. Use this instead of calling those APIs directly.\n\nNOTE: For Gmail, Google Calendar, Browserbase (browser automation), and Brevo (email), use the dedicated tools instead: gmail, google_calendar, scrape_website, browser_action, send_brevo_email.\n\nGitHub actions: get_user, list_repos, get_repo, list_issues, create_issue, list_pulls, create_pull, list_branches, create_branch, get_file, create_or_update_file, list_commits, search_code\nHubSpot actions: search_contacts, create_contact, search_deals\nNotion actions: search, get_page, get_page_content, create_page, update_page, append_blocks, query_database, get_database\nCalendly actions: get_user, list_event_types, list_events, get_event, list_invitees, cancel_event, create_scheduling_link\nApollo actions: search_people, enrich_person, search_organizations\nApify actions: run_actor, get_dataset\nZeroBounce actions: verify_email, check_credits\nMailchimp actions: list_audiences, create_campaign\nn8n actions: list_workflows, get_workflow, activate_workflow, deactivate_workflow, trigger, list_executions, get_execution",
    {
      workspace_code: z.string().describe("The workspace code identifying the user"),
      provider: z.string().describe("Provider: github | hubspot | notion | calendly | n8n | apollo | apify | zerobounce | mailchimp"),
      action: z.string().describe("Provider-specific action name"),
      params: z.record(z.string(), z.unknown()).optional().describe("Action parameters"),
    },
    async ({ workspace_code, provider, action, params = {} }) => {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
      if (!baseUrl) {
        return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: "NEXT_PUBLIC_APP_URL not configured" }) }] };
      }

      try {
        const res = await fetch(`${baseUrl}/api/integrations/credentials`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-webhook-secret": process.env.WEBHOOK_SECRET || "",
          },
          body: JSON.stringify({ workspace_code, provider, action, params }),
          signal: AbortSignal.timeout(30000),
        });

        const data = await res.json();
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: msg }) }] };
      }
    }
  );

  // ── scrape_website ─────────────────────────────────────────────────────────
  // Browserbase-powered: navigates to a URL, extracts content via CSS selectors.
  // Reddit URLs are intercepted and routed through Reddit's public .json
  // endpoints instead — no Browserbase, no auth, faster + richer data.
  server.tool(
    "scrape_website",
    "Scrape a website using a real Chromium browser (Browserbase). Renders JavaScript/SPAs. Extracts text content and optionally specific elements via CSS selectors. Paid plan only.\n\nReddit: reddit.com URLs are auto-intercepted and routed through the public .json endpoints — you get the full post + comment data back as clean structured text with no auth required. For targeted subreddit research (top posts + top comments in one call), use the dedicated scrape_reddit tool instead.",
    {
      workspace_code: z.string().describe("The workspace code identifying the user"),
      url: z.string().describe("The URL to scrape"),
      selectors: z.record(z.string(), z.string()).optional().describe("CSS selectors to extract specific elements, e.g. { headline: 'h1', price: '.price-tag' }"),
    },
    async ({ workspace_code, url, selectors }) => {
      // Reddit interception — short-circuit Browserbase for reddit.com URLs.
      try {
        const { isRedditUrl, fetchAndFormatRedditUrl } = await import("@/lib/reddit");
        if (isRedditUrl(url)) {
          const text = await fetchAndFormatRedditUrl(url);
          return { content: [{ type: "text" as const, text }] };
        }
      } catch (err) {
        console.warn("[mcp/scrape_website] Reddit interception failed, falling through to Browserbase:", err);
      }

      const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
      if (!baseUrl) return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: "NEXT_PUBLIC_APP_URL not configured" }) }] };
      try {
        const res = await fetch(`${baseUrl}/api/mc/browser`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-webhook-secret": process.env.WEBHOOK_SECRET || "" },
          body: JSON.stringify({ workspace_code, task: "scrape", url, instructions: selectors ? { selectors } : undefined }),
          signal: AbortSignal.timeout(90000),
        });
        const data = await res.json();
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
      } catch (err) {
        return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }) }] };
      }
    }
  );

  // ── scrape_reddit ─────────────────────────────────────────────────────────
  // Public Reddit .json endpoints. No auth, no browser, no API key. Returns
  // top posts in the requested subreddit (optionally filtered by a search
  // query) together with the top N comments per post, as clean structured
  // text. Use this over scrape_website whenever the target is Reddit.
  server.tool(
    "scrape_reddit",
    "Pull top posts + top 3 comments per post from a subreddit in one call. Uses Reddit's public .json endpoints — no API key, no OAuth, no app registration. Ideal for market research, competitor mentions, community sentiment, trend analysis. Returns clean structured text with titles, scores, upvote counts, comment counts, flair, timestamps, and top comment excerpts.",
    {
      subreddit: z.string().describe("Subreddit name without 'r/' prefix (e.g. 'SaaS', 'startups', 'entrepreneur')"),
      query: z.string().optional().describe("Optional search query scoped to the subreddit. Omit for pure top/hot/new/rising listing."),
      sort: z.enum(["hot", "top", "new", "rising"]).optional().describe("Sort method (default 'top'). 'rising' is ignored when a query is provided."),
      time: z.enum(["day", "week", "month", "year"]).optional().describe("Time window (default 'week')"),
      limit: z.number().optional().describe("Number of posts (default 10, max 25)"),
      comments_per_post: z.number().optional().describe("Top comments per post (default 3, max 5, 0 to skip)"),
    },
    async ({ subreddit, query, sort, time, limit, comments_per_post }) => {
      try {
        const { scrapeReddit } = await import("@/lib/reddit");
        const text = await scrapeReddit({
          subreddit,
          query,
          sort,
          time,
          limit: limit ?? 10,
          commentsPerPost: typeof comments_per_post === "number" ? comments_per_post : 3,
        });
        return { content: [{ type: "text" as const, text }] };
      } catch (err) {
        return {
          content: [
            { type: "text" as const, text: `scrape_reddit failed: ${err instanceof Error ? err.message : String(err)}` },
          ],
        };
      }
    }
  );

  // ── browser_action ────────────────────────────────────────────────────────
  // Browserbase-powered: multi-step browser automation (navigate, click, fill, etc.)
  server.tool(
    "browser_action",
    "Execute multi-step browser automation using a real Chromium browser (Browserbase). Supports: navigate to URL, fill forms, click buttons, post content. Paid plan only.\n\nTasks:\n  navigate — go to URL, return page title + text\n  fill_form — fill input fields and optionally submit. instructions: { fields: [{ selector, value }], submitSelector? }\n  post_content — multi-step automation. instructions: { steps: [{ action: 'click'|'fill'|'wait', selector?, value?, ms? }] }",
    {
      workspace_code: z.string().describe("The workspace code identifying the user"),
      task: z.enum(["navigate", "fill_form", "post_content"]).describe("The browser task type"),
      url: z.string().describe("The target URL"),
      instructions: z.record(z.string(), z.unknown()).optional().describe("Task-specific instructions (fields, steps, etc.)"),
    },
    async ({ workspace_code, task, url, instructions }) => {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
      if (!baseUrl) return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: "NEXT_PUBLIC_APP_URL not configured" }) }] };
      try {
        const res = await fetch(`${baseUrl}/api/mc/browser`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-webhook-secret": process.env.WEBHOOK_SECRET || "" },
          body: JSON.stringify({ workspace_code, task, url, instructions }),
          signal: AbortSignal.timeout(90000),
        });
        const data = await res.json();
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
      } catch (err) {
        return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }) }] };
      }
    }
  );

  // ── send_brevo_email ──────────────────────────────────────────────────────
  // Platform Brevo account — send transactional emails, list senders.
  server.tool(
    "send_brevo_email",
    "Send an email via Brevo (transactional email service). Uses the platform Brevo account.\n\nActions:\n  send — { to, subject, html, text?, from?, replyTo?, cc?, bcc?, tags? }\n  list_senders — {} (returns verified senders)",
    {
      workspace_code: z.string().describe("The workspace code identifying the user"),
      action: z.enum(["send", "list_senders"]).describe("Brevo action"),
      params: z.record(z.string(), z.unknown()).optional().describe("Action parameters"),
    },
    async ({ workspace_code, action, params = {} }) => {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
      if (!baseUrl) return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: "NEXT_PUBLIC_APP_URL not configured" }) }] };
      try {
        const res = await fetch(`${baseUrl}/api/mc/brevo`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-webhook-secret": process.env.WEBHOOK_SECRET || "" },
          body: JSON.stringify({ workspace_code, action, params }),
          signal: AbortSignal.timeout(30000),
        });
        const data = await res.json();
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
      } catch (err) {
        return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }) }] };
      }
    }
  );

  // ── gmail ─────────────────────────────────────────────────────────────────
  // User's Google OAuth token — send, read, draft, search Gmail.
  server.tool(
    "gmail",
    "Access the user's Gmail account. Uses their stored Google OAuth token — you never see raw credentials.\n\nActions:\n  send — { to, subject, body }\n  read — { max?, query? } (returns recent messages)\n  draft — { to, subject, body }\n  search — { query }",
    {
      workspace_code: z.string().describe("The workspace code identifying the user"),
      action: z.enum(["send", "read", "draft", "search"]).describe("Gmail action"),
      params: z.record(z.string(), z.unknown()).optional().describe("Action parameters"),
    },
    async ({ workspace_code, action, params = {} }) => {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
      if (!baseUrl) return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: "NEXT_PUBLIC_APP_URL not configured" }) }] };
      try {
        const res = await fetch(`${baseUrl}/api/mc/gmail`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-webhook-secret": process.env.WEBHOOK_SECRET || "" },
          body: JSON.stringify({ workspace_code, action, params }),
          signal: AbortSignal.timeout(30000),
        });
        const data = await res.json();
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
      } catch (err) {
        return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }) }] };
      }
    }
  );

  // ── google_calendar ───────────────────────────────────────────────────────
  // User's Google OAuth token — create events, list upcoming events.
  server.tool(
    "google_calendar",
    "Access the user's Google Calendar. Uses their stored Google OAuth token.\n\nActions:\n  create — { title, date, description? } (date accepts ISO, 'YYYY-MM-DD', 'YYYY-MM-DD HH:mm')\n  list — { from?, to? } (defaults to next 7 days)",
    {
      workspace_code: z.string().describe("The workspace code identifying the user"),
      action: z.enum(["create", "list"]).describe("Calendar action"),
      params: z.record(z.string(), z.unknown()).optional().describe("Action parameters"),
    },
    async ({ workspace_code, action, params = {} }) => {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
      if (!baseUrl) return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: "NEXT_PUBLIC_APP_URL not configured" }) }] };
      try {
        const res = await fetch(`${baseUrl}/api/mc/calendar`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-webhook-secret": process.env.WEBHOOK_SECRET || "" },
          body: JSON.stringify({ workspace_code, action, params }),
          signal: AbortSignal.timeout(30000),
        });
        const data = await res.json();
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
      } catch (err) {
        return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }) }] };
      }
    }
  );

  // ── pause_and_ask ──────────────────────────────────────────────────────────
  // Writes a pending question to Supabase and polls for an answer.
  // Max poll window is 25s (serverless-safe). If unanswered, returns the
  // question ID so the sandbox can call again on the next attempt.
  server.tool(
    "pause_and_ask",
    "Pause execution and ask the user a question. Polls up to 25s for an answer. If none, call again with the same question_id to keep waiting.",
    {
      workspace_code: z.string(),
      task_id: z.string(),
      question: z.string(),
      options: z.array(z.string()).optional(),
      question_id: z.string().optional(),
    },
    async (args) => {
      const supabase = getSupabase();
      let questionId = args.question_id;

      // Create the question if this is the first call
      if (!questionId) {
        const { data: q, error } = await supabase
          .from("sandbox_questions")
          .insert({
            workspace_code: args.workspace_code,
            task_id: args.task_id,
            question: args.question,
            options: args.options ?? null,
            status: "pending",
          })
          .select("id")
          .single();
        if (error || !q) return { content: [{ type: "text" as const, text: `Error creating question: ${error?.message}` }] };
        questionId = q.id;
      }

      // Poll for up to 25s
      const deadline = Date.now() + 25_000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 3000));
        const { data: answered } = await supabase
          .from("sandbox_questions")
          .select("answer, status")
          .eq("id", questionId)
          .eq("status", "answered")
          .single();
        if (answered?.answer) {
          return { content: [{ type: "text" as const, text: answered.answer }] };
        }
      }

      return {
        content: [{
          type: "text" as const,
          text: `Question pending (question_id: ${questionId}). Call pause_and_ask again with question_id="${questionId}" to check for the user's answer.`,
        }],
      };
    }
  );

  return server;
}

// ─── Route handlers ──────────────────────────────────────────────────────────

export async function POST(request: Request) {
  if (!isAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const server = buildServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const server = buildServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(request);
}
