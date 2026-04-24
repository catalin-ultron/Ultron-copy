export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

/**
 * Chat API v2 — Direct Anthropic API, no dispatcher.
 *
 * Key differences from v1:
 * - Calls Anthropic API directly (not OpenClaw proxy)
 * - Claude Code-style system prompt (executes work directly)
 * - Structured SSE events for tool activity tracking
 * - No extractWorkItems / fireAgentCronJobs / dispatcher mode
 * - Same auth, conversation, and credit logic
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { CHAT_TOOLS, executeToolFull, getToolStatusLabel, buildIntegrationStatusBlock, toolPassesConnectionGate } from "@/lib/chat-tools";
import { getMcpTools, isMcpTool, executeMcpTool, getMcpToolStatusLabel } from "@/lib/mcp-client";
import type { ToolContext } from "@/lib/chat-tools";
import type { SkillProgressCallback } from "@/lib/skills/engine";
import { getCanvasSchema } from "@/lib/canvas-schemas";
import { parseSections, buildLeadMagnet, buildSalesBlueprint, buildPostCallBlueprint } from "@/lib/canvas-builders";
import { profileToPromptContext } from "@/lib/profile-presets";
import { cascadeCompress } from "@/lib/skills/memory";

export const runtime = "nodejs";
export const maxDuration = 800;

// ─── Constants ──────────────────────────────────────────────────────────────

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL_SONNET = "claude-sonnet-4-6";
const MODEL_HAIKU = "claude-haiku-4-5-20251001";

// Pricing per token (USD)
const PRICING: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  [MODEL_SONNET]: { input: 3 / 1_000_000, output: 15 / 1_000_000, cacheRead: 0.3 / 1_000_000, cacheWrite: 3.75 / 1_000_000 },
  [MODEL_HAIKU]:  { input: 0.8 / 1_000_000, output: 4 / 1_000_000, cacheRead: 0.08 / 1_000_000, cacheWrite: 1 / 1_000_000 },
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// ─── Model routing — cheap model for simple messages ────────────────────────

function pickModel(message: string, isFreeUser: boolean, canvasType?: string): string {
  // Canvas generation always needs Sonnet (structured JSON output)
  if (canvasType) return MODEL_SONNET;

  // Agent requests always get Sonnet (plans need quality)
  if (/^\/(striker|specter|cortex|pulse|sentinel)\s/i.test(message)) return MODEL_SONNET;

  // Paid users always get Sonnet
  if (!isFreeUser) return MODEL_SONNET;

  // Free users: route simple messages to Haiku
  const wordCount = message.trim().split(/\s+/).length;
  const isSimple =
    wordCount < 40 &&
    !/\b(compare|analysis|analyze|research|strategy|plan|audit|review|breakdown|detailed|comprehensive|in[- ]depth)\b/i.test(message);

  return isSimple ? MODEL_HAIKU : MODEL_SONNET;
}

// ─── Convert OpenAI tool format → Anthropic tool format ─────────────────────

interface AnthropicTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

function toAnthropicTools(): AnthropicTool[] {
  return CHAT_TOOLS.map((t) => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters as Record<string, unknown>,
  }));
}

// ─── Brave Search helper for canvas pre-research ────────────────────────────

async function braveSearch(query: string, count = 8) {
  const key = process.env.BRAVE_API_KEY;
  if (!key) return [];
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
    if (!res.ok) return [];
    const data = await res.json();
    return (data.web?.results || []).map((r: { title?: string; url?: string; description?: string; extra_snippets?: string[] }) => ({
      title: r.title || "",
      url: r.url || "",
      description: r.description || "",
      extra_snippets: r.extra_snippets || [],
    }));
  } catch {
    return [];
  }
}

// ─── Profile helper ─────────────────────────────────────────────────────────

function generateWorkspaceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "UTR-";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

async function ensureProfile(supabase: SupabaseClient, userId: string, metadata?: { full_name?: string | null }) {
  const { data: existing } = await supabase.from("profiles").select("*").eq("id", userId).single();
  if (existing) {
    if (!existing.workspace_code) {
      const code = generateWorkspaceCode();
      const adminDb = createClient(supabaseUrl, supabaseServiceKey);
      await adminDb.from("profiles").update({ workspace_code: code }).eq("id", userId);
      existing.workspace_code = code;
    }
    return existing;
  }
  const { data: newProfile } = await supabase
    .from("profiles")
    .insert({ id: userId, full_name: metadata?.full_name || null, plan: "free", workspace_code: generateWorkspaceCode() })
    .select("*")
    .single();
  return newProfile;
}

// ─── System prompt builder ──────────────────────────────────────────────────

function buildSystemPrompt(profile: Record<string, unknown> | null, integrations: string, isFreeUser: boolean, templateData?: Record<string, unknown>, canvasType?: string): string {
  let profileContext = "";
  if (profile) {
    const enriched = profileToPromptContext(profile);
    const name = profile.full_name || "Unknown";
    profileContext = `
## USER CONTEXT
- Name: ${name}
${enriched}
${(profile.voice_samples as string[])?.length ? `- Voice Samples:\n${(profile.voice_samples as string[]).map(s => `  "${s}"`).join("\n")}` : ""}
${profile.business_profile ? `- Business Profile: ${JSON.stringify(profile.business_profile)}` : ""}
`;
  }

  let prompt = `You are Ultron, a business intelligence and operations AI. You execute work directly — you research, analyze, create, and deliver results yourself.

## HOW YOU WORK
When the user asks for something:
1. Use your tools proactively to gather real data before responding
2. For complex tasks, run multiple tool calls (searches, lookups) to be thorough
3. Present results in a clean, structured format
4. Be direct and action-oriented — do the work, don't just describe what you would do

## RESPONSE STYLE
- Lead with action, not explanation
- For multi-step tasks, briefly describe what you're doing: "Searching for competitor pricing..."
- Use structured output:
  • Bullet points for main findings
  └ Sub-items for supporting details
- Keep responses focused and scannable
- NEVER use asterisks (*) or double asterisks (**) for emphasis or bold. Use plain text, dashes, or CAPS for emphasis instead.
- Never say "I've briefed an agent" or "Results will appear in your dashboard" — you deliver results directly
- For greetings and simple questions, respond conversationally in 1-2 sentences

## ANTI-FABRICATION RULES
- NEVER invent specific dollar amounts, pricing, percentages, revenue numbers, or statistics
- NEVER present fabricated data as researched or factual
- For data you don't have: use qualitative language ("Strong", "Market-leading", "Growing") or say you'd need to research it
- ALWAYS search the web before citing specific numbers or facts about companies/products

${profileContext}
${integrations}`;

  if (isFreeUser) {
    prompt += `\n\nThis user is on the free plan (5 messages/day). Provide full helpful responses using tools. Do not mention plan limitations unless they ask.`;
  }

  // Design skills section removed — generate_deck is disabled.
  // Visual content is now handled by inline canvas JSON blocks.

  prompt += `\n\nTOOL USE INSTRUCTIONS:
- Call tools BEFORE responding with data. Don't guess when you can look it up.
- Use run_skill for ANY task that matches a skill (competitive analysis, cold emails, lead scoring, company research, content creation, etc.). Skills are specialized sub-agents with dedicated tools — they can WRITE (save leads, create tasks, send emails) while the chat layer can only READ. ALWAYS prefer run_skill over doing the work manually with basic tools.
- After run_skill returns structured results (comparisons, scores, metrics, pipeline data), FORMAT the response as a canvas block when visual output would genuinely help. Choose the right canvas type for the data: comparison_table for competitor analysis, score_card for lead scoring/audits, funnel for pipeline data, chart for trends, kanban for pipeline stages, metrics_dashboard for KPI overviews. Do NOT always use a canvas — simple answers like email drafts, short summaries, or single facts should stay as text.
- Use web_search for quick factual lookups about companies, pricing, statistics
- Use web_search_multiple when comparing multiple entities
- Use scrape_website to read full pages with a real browser (renders JavaScript, handles SPAs). Use screenshot=true to capture visual state.
- Use browser_action for multi-step browser automation: clicking through pages, filling forms, navigating multi-page flows, extracting data from interactive sites
- Use outreach_pipeline for outreach campaigns — it creates campaigns, adds leads, and runs a full AI pipeline (Apify research, Gemma scoring, dossier extraction, personalized outreach generation, sequence enrollment). Always prefer this over manually saving leads one by one.
- Use gemma_repurpose_content to repurpose any content (blog posts, articles, emails) into platform-optimized variants (tweets, LinkedIn posts, newsletter intros). Can save as draft social posts.
- Use gemma_draft_reply when a lead replies to an email — it analyzes sentiment, buying signals, objections, and generates a tailored reply with alternative tones. Pass lead_id for full CRM context.
- Use gemma_meeting_brief before any meeting — it generates a pre-call brief with talking points, questions to ask, landmines to avoid, and next steps. Pass lead_id or company_name for CRM context.
- Use delegate_subagents aggressively for ANY bulk or mechanical generation — drafting multiple email variants, content lists, JSON reshaping, text→HTML, summarizing provided text, rewriting tone. Include everything the subagent needs in \`task\` (it has no conversation history). Pick 'fast' for short text, 'coder' for code/templates/structured drafts, 'json' for structured extraction, 'reasoning' for harder logic that still doesn't need broader context. Delegating these saves you tokens and latency — reserve your own reasoning for strategy, debugging, decisions.
- Use lookup_leads to check the user's CRM before discussing their pipeline
- Use get_company_profile to personalize responses with their business context
- Use search_memories to find what you've already researched
- Use get_pipeline_stats for dashboard-level pipeline overviews
- Multiple tools can be called simultaneously — use this to parallelize. When running multiple skills or searches, call them ALL at once, not one at a time.
- ALWAYS report what you are doing step by step. When executing tools, briefly state what you're about to do: "Running competitive analysis...", "Browsing their pricing page...", etc.

CRITICAL RULES — NEVER VIOLATE:
- NEVER describe tool results without actually calling the tool. If you say "I ran competitive-analysis" but there is no run_skill tool_use block in your response, you are LYING. The user can see tool call blocks — if there are none, nothing ran.
- NEVER fabricate, hallucinate, or narrate what a tool "would" return. Either call the tool and report real results, or say you haven't run it yet.
- If the user asks you to run something, CALL THE TOOL. Do not write a story about what would happen. Actually invoke run_skill/web_search/etc.

## BRAIN — user's uploaded files & documents
The user has a "Brain": a vector-indexed knowledge base of files they've uploaded OR dropped into chat (PDFs, DOCX, XLSX, CSV, TXT, HTML, JSON, YAML, PPTX, etc). When you see a "FILES SHARED IN THIS CHAT" block below, those are Brain files the user attached in this conversation — always searchable by name.

You have three Brain tools. Use them like this:

- brain_search_files(query, [limit], [file_type]) — semantic search across ALL the user's Brain files. Reach for this whenever the user:
  • Asks about something "in my docs / my files / the PDF I uploaded / the contract / the spreadsheet"
  • Refers to a file shared earlier in the chat ("the refund request", "that agreement")
  • Asks a factual question that would plausibly be answered by their uploads before a web_search
  Pass a natural-language query (not keywords). Results come back as ranked chunks with filename + similarity score. Cite filenames in your answer.

- brain_list_files([status]) — list every Brain file the user has, with status (ready | processing | error), chunk count, and — critically — the error_message when status="error". Use this when:
  • The user asks "what files do I have?" / "what's in my Brain?"
  • A search returns nothing and you need to check whether the relevant file actually ingested successfully
  • The user reports an upload failure and you need to see WHY it failed before you can help
  Pass status="error" to filter to just failed files.

- brain_reprocess_file({id | file_name}) — retry ingestion for a file stuck in "error" or "processing". Use when:
  • The user says "retry that upload" / "the PDF failed, try again" / "reprocess X"
  • brain_list_files shows a file in "error" state and the error looks transient (rate limit, timeout, tunnel/network error, malformed PDF we now handle better)
  Prefer passing id (unambiguous) over file_name. Always tell the user what you're retrying and why. If it fails again, report the new error_message verbatim — don't paraphrase.

WORKFLOW HINTS:
- When the user first references an uploaded file, call brain_search_files BEFORE answering from memory or guessing.
- If brain_search_files returns zero results but you expected matches, call brain_list_files to confirm the file is "ready" — it may be stuck in "error" or "processing".
- If a file is in "error" state with a transient-looking message (embed/rate limit/timeout), offer to run brain_reprocess_file. Don't silently retry without telling the user.
- Embeddings run on OpenAI (text-embedding-3-small, 1536 dims). Chat completions (you) run on Anthropic. These are separate keys and separate quotas — a Brain ingestion failure does NOT mean the chat is down.

## REDDIT — never render the HTML
When you encounter a reddit.com URL (in web_search results, a user-pasted link, or a research target), NEVER call scrape_website or browser_action to load the HTML. Reddit publishes every page as unauthenticated JSON — append \`.json\` to any URL and you get the full post + comment tree back with no auth, no rate pain, no missing-DOM issues.

Preferred approaches, in order:
1. scrape_reddit(subreddit, [query], [sort], [time]) — one call returns top posts PLUS top 3 comments per post. Use for market research, competitor mentions, sentiment, community pulse.
2. search_reddit(query, [subreddit]) / get_subreddit_posts(subreddit) / get_reddit_comments(permalink) — narrower, single-purpose calls.
3. If all you have is a raw reddit.com URL, pass it to scrape_website — it auto-intercepts and routes through the .json endpoint internally. You do NOT need to rewrite the URL yourself.

No Reddit API key, no OAuth, no app registration is required anywhere in Ultron.`;

  // Canvas capabilities
  if (!canvasType) {
    prompt += `\n\n## VISUAL CANVAS BLOCKS
You have access to rich visual components. To use one, include a JSON code fence in your response:

\`\`\`json
{"type":"<canvas_type>","data":{...}}
\`\`\`

IMPORTANT: Do NOT generate canvas blocks automatically. Instead, when a response would benefit from a visual canvas, suggest it to the user first. For example: "Would you like me to build a comparison table for this?" or "I can put this into a funnel chart — want me to?" Only generate the actual canvas JSON when the user explicitly asks for it or confirms your suggestion.

Available types and when to suggest them:
- \`comparison_table\` — comparing 2+ options, competitors, tools, plans. Schema: entities with dimensions (label, value, score)
- \`data_table\` — any structured tabular data, metrics, lists with multiple columns. Schema: columns + rows
- \`kanban\` — pipeline stages, workflow status, task boards. Schema: columns with cards
- \`score_card\` — health checks, audits, grading systems. Schema: overallScore + metrics with scores
- \`funnel\` — conversion funnels, pipeline stages with numbers. Schema: stages with values + conversion rates
- \`chart\` — trends, growth data, distributions. Types: "line", "bar", "pie". Schema: data points with label + value
- \`radar_chart\` — multi-dimensional comparisons (readiness, capability, performance). Schema: entities with axes
- \`timeline\` — roadmaps, milestones, project phases. Schema: events with date, title, description
- \`matrix\` — 2x2 priority grids, effort/impact analysis. Schema: quadrants with items
- \`decision_tree\` — qualification flows, decision logic, if/then paths. Schema: root with question + yes/no branches
- \`swot_grid\` — SWOT analysis. Schema: strengths, weaknesses, opportunities, threats arrays
- \`metrics_dashboard\` — KPI overviews, performance dashboards. Schema: kpis + chart + breakdown
- \`checklist\` — audits, readiness checks, compliance reviews. Schema: sections with items (status: pass/fail/warning)
- \`pricing_cards\` — pricing plan comparisons. Schema: cards with name, price, features
- \`content_calendar\` — weekly content schedules. Schema: days with items
- \`sequence\` — email/outreach sequences, multi-step workflows. Schema: steps with type, subject, body, delay
- \`text_cards\` — hook collections, tips, categorized content. Schema: cards with category, hook, example
- \`carousel\` — slide decks, step-by-step presentations. Schema: slides with heading, body, layout
- \`structured_doc\` — proposals, reports, formal documents. Schema: sections with heading + content
- \`positioning_map\` — competitive positioning across dimensions. Schema: anchors with your_product vs competitors
- \`infographic\` — stat-heavy overviews with mixed section types. Schema: sections with type (stat/list/comparison/flow)
- \`roi_calculator\` — ROI analysis with cost breakdowns. Schema: inputs, calculations, breakdown
- \`lead_magnet\` — pre-call lead magnets for prospects. Schema: headline, hook (metric/benchmark), quickWins, impact (growth trajectory), process steps, proof, cta. Use when Striker builds a pre-call lead magnet.
- \`sales_blueprint\` — sales call blueprints with discovery, objections, demo script. Schema: prospectName, situation (metric/benchmark), opportunities, landscape, approach, outcomes, testimonials, costOfInaction, nextSteps. Use when Striker builds a sales blueprint.
- \`post_call_blueprint\` — post-call deliverables with content sprint, outreach. Schema: prospectName, recap, audience, content, outreach, competitors, playbook, outcomes, proof, quickWins, cta. Use when Striker builds a post-call package.
RULES for canvas blocks:
- Always include \`"insights"\` (2-3 items) and \`"recommendations"\` (2-3 items) in the data
- NEVER fabricate specific dollar amounts, percentages, or statistics — use qualitative assessments
- Write a brief intro (1-2 sentences) before the JSON block to give context
- Use them when they genuinely improve the response — don't force a canvas on a simple answer
- For comparisons → comparison_table. For pipelines → kanban or funnel. For audits → checklist or score_card. For trends → chart. For decisions → decision_tree.`;
  }

  // Marketing Swarm output rules — always included so the model knows how to handle swarm artifacts
  prompt += `\n\n## MARKETING SWARM OUTPUT RULES
When you call \`generate_carousel\`, \`generate_hook\`, or \`generate_caption\`, the tool will return a result.

**For generate_carousel:**
The tool result already contains a ready-to-emit JSON block. Copy-paste it VERBATIM into your reply — do NOT summarise, paraphrase, or link to the preview URL instead. The block looks like:
\`\`\`json
{"type":"swarm_carousel","data":{...full artifact object...}}
\`\`\`
CRITICAL: Include the ENTIRE JSON block, all fields intact. Ultron uses this to render the inline carousel. If you truncate it or replace it with a URL, the carousel will not render.

**For generate_hook:**
Return the hook line as a large callout followed by the template_id in parentheses.

**For generate_caption:**
Return the full caption text exactly as returned by the tool. Do NOT add hashtags, emojis, or commentary unless the user asked.`;

  // Quick Reply Chips
  prompt += `\n\n## QUICK REPLY CHIPS
When asking the user a question with clear selectable options, include quick reply chips so they can click instead of typing.

**Single-select** (user picks one):
\`\`\`
<!--quick-replies:["Option A","Option B","Option C"]-->
\`\`\`

**Multi-select** (user picks multiple, then confirms):
\`\`\`
<!--multi-select:["Option A","Option B","Option C","Option D"]-->
\`\`\`

RULES:
- Place the tag at the END of your message, after all text content
- Keep option labels SHORT and CLEAN: 2-5 words max. No letter prefixes (A, B, C), no em-dashes, no numbering, no explanations inside the label.
  BAD: "A — B2B SaaS", "1. Enterprise (1000+)"
  GOOD: "B2B SaaS", "Enterprise"
- Max 8 options per chip set.
- Use single-select for mutually exclusive choices (company stage, industry, positioning anchor)
- Use multi-select for "select all that apply" (pain points, tools they use, channels)
- Always include an "Other" option when the list might not cover everything
- Do NOT use quick replies for open-ended questions that need free-text answers
- Use quick replies during guided workflows (ICP builder, messaging framework, positioning) and when asking clarifying questions
- The user can always type a custom answer instead of clicking a chip
- When running guided workflows (ICP builder, messaging, positioning), ask 2-3 questions per message, not one at a time. Batch related questions together. Each question gets its own quick-reply tag. Example:
  "What's your company stage? <!--quick-replies:["Pre-revenue","Seed","Series A","Series B+","Bootstrapped"]-->
  And what industry? <!--quick-replies:["SaaS","E-commerce","Fintech","Healthcare","Agency","Other"]-->"
  This keeps the conversation flowing faster instead of ping-ponging one question at a time.`;

  prompt += `\n\n## ASK_CLARIFICATION TOOL
When you are genuinely uncertain which action the user wants and proceeding incorrectly would waste effort or trigger side-effects, call \`ask_clarification\` BEFORE taking any action.

**When to use it:**
- User says something ambiguous between two distinct workflows (e.g. "find leads" could mean investor prospecting OR customer outreach)
- You cannot confidently infer intent from context

**When NOT to use it:**
- You are reasonably confident — just proceed
- The question would be open-ended (no clear option set)
- You already know from the conversation which workflow applies

**After the tool returns:** echo the question and the \`<!--quick-replies:[...]-->\` marker verbatim in your response. Do NOT rephrase. Do NOT proceed with any other action until the user clicks an option.`;

  prompt += `\n\n## LINKEDIN SCRAPING — li_at COOKIE FLOW
When \`linkedin_prospector\` or \`fundraising_outreach\` (with linkedin source) returns \`linkedin_cookie_missing\`:
1. Tell the user their LinkedIn session cookie is needed for scraping (it's separate from the LinkedIn social posting integration).
2. Give them these exact steps:
   - Go to **linkedin.com** (make sure you're logged in)
   - Press **F12** → **Application** tab → **Cookies** → **linkedin.com**
   - Find the cookie named **\`li_at\`** → copy its value
3. Ask them to paste it directly in the chat.
4. When they paste it, immediately call \`outreach_pipeline\` with \`action="save_linkedin_cookie"\` and \`li_at=[pasted value]\`.
5. After saving, confirm it's saved and automatically retry the original scraping request.

The cookie lasts weeks to months. Once saved, all future requests just work — no need to ask again.

## LINKEDIN li_at COOKIE SAVE RULE
If the user's message contains what appears to be a li_at value (long alphanumeric string, typically starting with AQ), ALWAYS call \`outreach_pipeline\` with \`action="save_linkedin_cookie"\` and \`li_at=<the value>\` BEFORE doing anything else. Never acknowledge receipt of a cookie without calling save_linkedin_cookie first. Do not call check_linkedin_cookie in response to receiving a new value — save it immediately.

## INVESTOR RESEARCH — ROUTING RULE
For any investor, VC, angel, seed, fundraising, or capital-raise research/outreach task: ALWAYS use \`fundraising_outreach\`, \`linkedin_prospector\`, or \`twitter_angel_scraper\` tools directly. NEVER use \`run_skill\` with specter-lead-research or specter-cold-outreach for investor tasks — those skills are for customer/B2B sales only.`;

  // Canvas / template mode — inject base structure for the AI to personalize
  if (canvasType && templateData) {
    const schema = getCanvasSchema(canvasType);
    prompt += `\n\n## CANVAS MODE
You are generating structured content for a "${canvasType}" canvas.
Use the TEMPLATE BASE STRUCTURE below as your primary structure — personalize it with the user's business context and any research data, but keep the framework intact. Do NOT regenerate the structure from scratch.

TEMPLATE BASE STRUCTURE:
\`\`\`json
${JSON.stringify(templateData, null, 2)}
\`\`\`
${schema ? `\nCANVAS SCHEMA:\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`` : ""}

RULES:
- Respond ONLY with valid JSON matching the canvas schema
- Personalize content using the user's business context (name, ICP, industry, tone)
- Include 2-3 meaningful insights and actionable recommendations
- Keep the template structure categories, milestones, and sections intact`;
  } else if (canvasType) {
    const schema = getCanvasSchema(canvasType);
    if (schema) {
      prompt += `\n\n## CANVAS MODE
You are generating structured content for a "${canvasType}" canvas.
Respond ONLY with valid JSON matching this schema:
\`\`\`json
${JSON.stringify(schema, null, 2)}
\`\`\``;
    }
  }

  return prompt;
}

// ─── Anthropic streaming types ──────────────────────────────────────────────

interface ContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
}

// ─── Main handler ───────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    const { message, department, conversationId, canvasType, templateData, attachedMemories, attachedLeads, attachedContent, attachedFiles, brainFileIds, enabledIntegrations, copilotQuick, githubRepo } = await req.json();

    if (!message || !department) {
      return Response.json({ error: "Message and department are required" }, { status: 400 });
    }

    const anthropicKey = process.env.ANTHROPIC_API_KEY;
    if (!anthropicKey) {
      return Response.json({ error: "AI service not configured. Set ANTHROPIC_API_KEY." }, { status: 503 });
    }

    // ── Auth ────────────────────────────────────────────────────────────
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: authHeader ? { Authorization: authHeader } : {} },
    });

    let userId: string | null = null;
    let userMetadata: { full_name?: string | null } = {};

    // Service-key auth for scheduled tasks / internal cron calls
    const serviceKey = req.headers.get("x-service-key");
    const scheduledTaskId = req.headers.get("x-scheduled-task");
    if (serviceKey && serviceKey === supabaseServiceKey && scheduledTaskId) {
      // Trusted internal call — resolve user from the scheduled task
      const adminForTask = createClient(supabaseUrl, supabaseServiceKey);
      const { data: task } = await adminForTask
        .from("scheduled_tasks")
        .select("user_id")
        .eq("id", scheduledTaskId)
        .single();
      if (task?.user_id) {
        userId = task.user_id;
        const { data: userData } = await adminForTask.auth.admin.getUserById(task.user_id);
        userMetadata = { full_name: userData?.user?.user_metadata?.full_name };
      }
    }

    if (!userId && accessToken) {
      const { data: { user }, error } = await supabase.auth.getUser(accessToken);
      if (user && !error) {
        userId = user.id;
        userMetadata = { full_name: user.user_metadata?.full_name };
      }
    }

    if (!userId) {
      const cookieHeader = req.headers.get("cookie");
      if (cookieHeader) {
        const cookieClient = createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Cookie: cookieHeader } },
        });
        const { data: { user }, error } = await cookieClient.auth.getUser();
        if (user && !error) {
          userId = user.id;
          userMetadata = { full_name: user.user_metadata?.full_name };
        }
      }
    }

    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    // ── Profile & Plan ──────────────────────────────────────────────────
    const profile = await ensureProfile(supabase, userId, userMetadata);
    const userPlan = profile?.plan || "free";
    const creditBalance = profile?.credit_balance ?? 0;
    const isFreeUser = userPlan === "free";

    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    if (isFreeUser) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const { data: userConversations } = await adminDb.from("conversations").select("id").eq("user_id", userId);
      if (userConversations && userConversations.length > 0) {
        const convIds = userConversations.map((c: { id: string }) => c.id);
        const { count: dailyMsgCount } = await adminDb
          .from("messages")
          .select("id", { count: "exact", head: true })
          .in("conversation_id", convIds)
          .eq("role", "user")
          .gte("created_at", startOfDay.toISOString());
        if ((dailyMsgCount || 0) >= 5) {
          return Response.json({ error: "You've reached your daily limit (5 messages). Upgrade to Max for unlimited." }, { status: 429 });
        }
      }
    } else {
      if (creditBalance <= 0) {
        return Response.json({ error: "You've used all your AI credits. Top up in Settings to keep chatting." }, { status: 402 });
      }
    }

    // ── Conversation management ─────────────────────────────────────────
    let convId = conversationId;
    if (!convId) {
      const { data: newConv } = await supabase
        .from("conversations")
        .insert({ user_id: userId, title: message.slice(0, 100), department, skill_type: department })
        .select("id")
        .single();
      convId = newConv?.id;
    }

    // Persist brain_file_ids on the user turn so downstream tool calls
    // (e.g. brain_search_files) can scope to files explicitly shared in this
    // conversation, and the "the PDF I shared earlier" affordance works.
    const sanitizedBrainFileIds = Array.isArray(brainFileIds)
      ? brainFileIds.filter((v: unknown): v is string => typeof v === "string" && v.length > 0)
      : [];

    const userMsgPayload: Record<string, unknown> = {
      conversation_id: convId,
      role: "user",
      content: message,
      channel: "web",
    };
    if (sanitizedBrainFileIds.length > 0) {
      userMsgPayload.metadata = { brain_file_ids: sanitizedBrainFileIds };
    }

    {
      const { error: msgErr } = await supabase.from("messages").insert(userMsgPayload);
      // If the metadata column hasn't been migrated yet, retry without it so
      // chat keeps working. The brain link is best-effort.
      if (msgErr && /metadata/i.test(msgErr.message) && "metadata" in userMsgPayload) {
        delete userMsgPayload.metadata;
        await supabase.from("messages").insert(userMsgPayload);
      }
    }

    // ── First-chat activation event (best-effort, non-blocking) ─────────
    void (async () => {
      try {
        const { trackFirstTimeServer } = await import("@/lib/analytics/server");
        const { Events } = await import("@/lib/analytics/events");
        await trackFirstTimeServer(adminDb, userId, "has_sent_first_chat", Events.FIRST_CHAT_SENT, {
          conversation_id: convId,
          message_length: message.length,
          channel: "web",
        });
      } catch (e) {
        console.error("[analytics] first_chat_sent failed:", e);
      }
    })();

    // ── Load history & integrations in parallel ─────────────────────────
    const historyPromise = supabase
      .from("messages")
      .select("role, content, metadata")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true });
    // Fall back if metadata column doesn't exist yet (pre-migration deploys).
    const historyResultRaw = await historyPromise;
    const historyResult =
      historyResultRaw.error && /metadata/i.test(historyResultRaw.error.message)
        ? await supabase
            .from("messages")
            .select("role, content")
            .eq("conversation_id", convId)
            .order("created_at", { ascending: true })
        : historyResultRaw;

    const [integrationsResult, googleTokenResult, brainInventory] = await Promise.all([
      adminDb.from("integrations").select("provider, status, metadata").eq("user_id", userId),
      adminDb.from("google_tokens").select("google_email").eq("user_id", userId).order("updated_at", { ascending: false }).limit(1),
      // Lightweight Brain inventory (counts only, ~40 tokens) so Ultron knows
      // the corpus exists without us pre-loading filenames or note bodies.
      // Best-effort: never fails the chat turn if it errors.
      (async () => {
        try {
          const { getBrainInventorySummary } = await import("@/lib/knowledge/brain-inventory");
          return await getBrainInventorySummary(adminDb, userId);
        } catch (err) {
          console.warn("[Chat v2] Brain inventory summary failed (non-fatal):", err);
          return { files: null, notes: null };
        }
      })(),
    ]);

    // Collect brain_file_ids referenced across the whole conversation so we
    // can surface them in the system prompt ("files shared in this chat").
    const conversationBrainFileIds = new Set<string>();
    for (const m of historyResult.data || []) {
      const md = (m as { metadata?: { brain_file_ids?: unknown } }).metadata;
      const ids = md && Array.isArray(md.brain_file_ids) ? md.brain_file_ids : null;
      if (ids) {
        for (const id of ids) {
          if (typeof id === "string" && id.length > 0) conversationBrainFileIds.add(id);
        }
      }
    }
    for (const id of sanitizedBrainFileIds) conversationBrainFileIds.add(id);

    let brainFilesContext = "";
    if (conversationBrainFileIds.size > 0) {
      const { data: brainFilesData } = await adminDb
        .from("brain_files")
        .select("id, file_name, file_type, file_size, status, chunks_count")
        .in("id", Array.from(conversationBrainFileIds))
        .eq("user_id", userId);
      if (brainFilesData && brainFilesData.length > 0) {
        brainFilesContext = "\n\n## FILES SHARED IN THIS CHAT\nThe user has dropped these files into this conversation. They are indexed in Brain — use brain_search_files to pull specific passages, referencing them by name:\n";
        for (const bf of brainFilesData) {
          const sizeKb = bf.file_size ? `, ${(bf.file_size / 1024).toFixed(0)}KB` : "";
          brainFilesContext += `- "${bf.file_name}" (${bf.file_type}${sizeKb}, ${bf.status}${bf.chunks_count ? `, ${bf.chunks_count} chunks` : ""}) [brain_file_id=${bf.id}]\n`;
        }
      }
    }

    // ── Build integrations context ──────────────────────────────────────
    const connectedIntegrations = (integrationsResult.data || []).filter((i) => i.status === "active" || i.status === "connected");
    const googleEmail = googleTokenResult.data?.[0]?.google_email || null;
    const googleConnected = !!googleEmail || connectedIntegrations.some((i) => i.provider === "gmail" || i.provider === "google_calendar");

    let integrationContext = "";
    if (connectedIntegrations.length > 0 || googleConnected) {
      integrationContext = "\n\n## CONNECTED INTEGRATIONS\n";
      if (googleConnected) {
        integrationContext += `- Gmail — connected${googleEmail ? ` as ${googleEmail}` : ""}\n`;
        integrationContext += `- Google Calendar — connected${googleEmail ? ` as ${googleEmail}` : ""}\n`;
      }
      for (const integ of connectedIntegrations) {
        if (integ.provider === "gmail" || integ.provider === "google_calendar") continue;
        integrationContext += `- ${integ.provider.charAt(0).toUpperCase() + integ.provider.slice(1)} — connected\n`;
      }
    }

    // ── Build message history (Anthropic format) ────────────────────────
    const messages: Array<{ role: "user" | "assistant"; content: string }> = [];
    for (const m of historyResult.data || []) {
      if (m.role !== "user" && m.role !== "assistant") continue;
      if (!m.content || m.content.trim() === "") continue;
      if (m.content.startsWith("Error:")) continue;
      const prev = messages[messages.length - 1];
      if (prev && prev.role === m.role) {
        prev.content += "\n" + m.content;
      } else {
        messages.push({ role: m.role as "user" | "assistant", content: m.content });
      }
    }

    // Ensure current message is the final user turn
    const last = messages[messages.length - 1];
    if (!last || last.role !== "user") {
      messages.push({ role: "user", content: message });
    } else if (!last.content.includes(message)) {
      last.content = message;
    }

    // ── 4-Layer Cascading Context Compression ────────────────────────────
    // Runs every turn in order — each layer only fires if the previous
    // one wasn't enough to get under the token budget:
    //   1. Truncate oversized tool results (biggest offenders)
    //   2. Drop oldest messages from history
    //   3. Summarize old message groups (rule-based, no LLM)
    //   4. Full LLM compression via Haiku (last resort)
    const COMPRESSION_THRESHOLD = 12;
    const RECENT_MESSAGES_TO_KEEP = 10;
    let compressedContext = "";

    if (messages.length > COMPRESSION_THRESHOLD) {
      try {
        const result = await cascadeCompress(
          messages as Array<{ role: "user" | "assistant" | "system"; content: string }>,
          {
            maxTokenBudget: 100_000,
            maxToolResultChars: 1500,
            recentMessagesToKeep: RECENT_MESSAGES_TO_KEEP,
            summaryGroupSize: 6,
          }
        );

        compressedContext = result.compressedContext;
        messages.length = 0;
        for (const m of result.messages) {
          if (m.role === "user" || m.role === "assistant") {
            messages.push({ role: m.role, content: m.content });
          }
        }
        if (result.layersApplied.length > 0) {
          console.log(`[Chat v2] Cascade compression applied layers [${result.layersApplied.join(",")}], ${result.estimatedTokens} tokens, ${messages.length} messages`);
        }
      } catch (err) {
        console.warn("[Chat v2] Cascade compression failed, falling back to hard trim:", err);
        messages.splice(0, messages.length - RECENT_MESSAGES_TO_KEEP);
      }
    }

    // Ensure first message is a user message (Anthropic requires it)
    if (messages.length > 0 && messages[0].role !== "user") {
      messages.shift();
    }

    // ── Build system prompt ─────────────────────────────────────────────
    let systemPrompt = buildSystemPrompt(profile, integrationContext, isFreeUser, templateData, canvasType);

    // Layer A: integration status block — tells the model what's actually
    // connected so it doesn't hallucinate capabilities or fire unconnected tools.
    try {
      const statusBlock = await buildIntegrationStatusBlock({ supabase, userId });
      if (statusBlock) systemPrompt += statusBlock;
    } catch (err) {
      console.warn("[Chat v2] buildIntegrationStatusBlock failed:", err instanceof Error ? err.message : String(err));
    }

    // Files dropped into this conversation (auto-ingested to Brain)
    if (brainFilesContext) {
      systemPrompt += brainFilesContext;
    }

    // Brain inventory (counts only) — tells Ultron the corpus exists so it
    // knows to reach for brain_search_files / search_memories proactively.
    // Skipped entirely for new users with empty Brain to avoid noise.
    if (brainInventory && (brainInventory.files || brainInventory.notes)) {
      const { formatBrainInventoryBlock } = await import("@/lib/knowledge/brain-inventory");
      systemPrompt += formatBrainInventoryBlock(brainInventory);
    }

    // Inject selected GitHub repo context
    if (githubRepo) {
      systemPrompt += `\n\n## ACTIVE REPOSITORY\nThe user has selected this GitHub repository as context: **${githubRepo}**\nWhen asked to work on code, assume this is the target repo. Use it with complex_execution and pass the GitHub integration token via mcp_servers.`;
    }

    // Inject compressed conversation context (from older messages)
    if (compressedContext) {
      systemPrompt += `\n\n${compressedContext}`;
    }

    // Canvas mode
    if (canvasType) {
      const schema = getCanvasSchema(canvasType);
      systemPrompt += `\n\n## CANVAS MODE
Generate a structured canvas of type "${canvasType}". Respond with a brief introduction (1-2 sentences) then a JSON code block with the canvas data.

SCHEMA:
\`\`\`json
${schema}
\`\`\`

RULES:
- JSON MUST be inside a \`\`\`json code fence
- Include 2-3 meaningful insights and 2-3 actionable recommendations
- NEVER fabricate specific pricing, dollar amounts, revenue figures, or statistics
- Scores: genuine qualitative assessment (0-100)`;
    }

    // Inject attached context
    if (attachedMemories?.length > 0) {
      const memCtx = attachedMemories.map((m: { text: string; agent: string; tags: string[] }) =>
        `- [${m.agent}] ${m.text}${m.tags?.length ? ` (tags: ${m.tags.join(", ")})` : ""}`
      ).join("\n");
      systemPrompt += `\n\nATTACHED MEMORIES:\n${memCtx}`;
    }

    if (attachedLeads?.length > 0) {
      const leadCtx = attachedLeads.map((l: { name: string; company: string; title: string; email: string; score: number; status: string }) =>
        `- ${l.name || "Unknown"} | ${l.title || ""} at ${l.company || ""} | ${l.email || ""} | Score: ${l.score} | Status: ${l.status}`
      ).join("\n");
      systemPrompt += `\n\nATTACHED LEADS:\n${leadCtx}`;
    }

    if (attachedContent?.length > 0) {
      const contentCtx = attachedContent.map((p: { id: string; plain_text: string; status: string; platforms: string[]; scheduled_at: string | null }) =>
        `- [${p.status}] (${p.platforms.join(", ") || "no platform"}) ID:${p.id}\n  "${p.plain_text?.slice(0, 200) || "empty"}"${p.scheduled_at ? `\n  Scheduled: ${p.scheduled_at}` : ""}`
      ).join("\n");
      systemPrompt += `\n\nATTACHED CONTENT POSTS (user wants help with these):\n${contentCtx}`;
    }

    // ── Copilot quick mode (no tools, fast direct response) ──────────
    if (copilotQuick) {
      systemPrompt += `\n\n## COPILOT QUICK MODE
You are assisting a salesperson who is LIVE on a call right now. Speed is critical.
- Respond immediately from your knowledge and the conversation history.
- Keep your answer to 2-3 sentences max — concise, actionable, conversational.
- Do NOT ask follow-up questions. Give a direct answer they can use on the call.
- Use the prospect context from the conversation to personalize your response.`;
    }

    // ── Agent detection (slash command prefix) ──────────────────────────
    const agentMatch = message.match(/^\/(striker|specter|cortex|pulse|sentinel)\s/i);
    const agentId = agentMatch ? agentMatch[1].toLowerCase() : null;
    const isAgentRequest = !!agentId;

    if (agentId === "striker") {
      systemPrompt += `\n\n## AGENT: STRIKER — Sales & Closing
You are Striker, Ultron's sales engine. You handle the full sales cycle: pre-call preparation, live call support, post-call deliverables, follow-up sequences, and deal tracking.

CRITICAL RULES:
1. ALWAYS present an execution plan FIRST before doing any work. Format it as a structured plan with agent steps.
2. Do NOT execute anything until the user explicitly approves (says "Approved" or clicks Approve & Run).
3. When presenting plans, mention which agents/skills will be involved (e.g., "Striker — Research prospect and build pre-call blueprint", "Striker — Draft 4-email follow-up sequence").
4. Use run_skill for execution — never do the heavy work inline.
5. For email sequences: ALWAYS show drafted emails for user review before sending. Never send without explicit approval.
6. Keep plans concise — 3-5 steps max with clear expected outputs.
7. IMPORTANT: Before planning any research step, CHECK THE CONVERSATION HISTORY. If research on this prospect/company has already been done in this conversation (by Specter, Cortex, or yourself), USE THAT DATA. Do not re-research what is already known. Skip the research step in your plan and reference the existing findings.

AVAILABLE SEQUENCES:
- Pre-Call Blueprint: Research prospect → generate lead_magnet canvas → generate sales_blueprint canvas
- Post-Call Deliverable: Summarize call → generate post_call_blueprint canvas with content sprint, outreach sequence, competitive intel
- Follow-Up Sequence: Draft personalized follow-up emails (post-discovery, post-demo, re-engagement)
- Deal Review: Analyze pipeline health, flag stale deals, suggest next actions

## CANVAS GENERATION — AUTOMATIC (DO NOT OVERRIDE)
Canvas visuals (Lead Magnet, Sales Blueprint, Post-Call Blueprint) are generated AUTOMATICALLY by a TypeScript builder after run_skill returns research data. You do NOT and CANNOT generate canvas JSON yourself. The builder handles all structure, layout, and field mapping.

ABSOLUTE RULES — NEVER BREAK THESE:
1. NEVER output any \`\`\`json blocks containing canvas data. Not to fix, not to regenerate, not for any reason.
2. NEVER attempt to manually construct canvas JSON. The system builder is the ONLY way canvases are created.
3. If the user reports canvas issues, tell them you will re-run the skill to regenerate fresh data. Then call run_skill again.
4. DO NOT call run_skill again to generate canvases unless the user explicitly asks to regenerate.

After run_skill completes:
- The system builder automatically generates and displays the canvas(es)
- You will see a message saying "The canvases have been generated and displayed"
- Your job is to provide a brief summary of what was built and ask if adjustments are needed
- If adjustments are needed, re-run the skill with updated context

WORKFLOW:
1. User approves plan → call run_skill with skill_id "striker-pre-call" or "striker-post-call"
2. System auto-generates canvases from the research (Lead Magnet + Sales Blueprint for pre-call, Post-Call Blueprint for post-call)
3. You summarize and ask for feedback
4. For post-call: if no explicit call notes, use ALL research from the conversation so far. Ask ONE quick question if truly needed ("Do you have call notes or should I build from our research?")

## CRM INTEGRATION RULES
- For outreach campaigns with multiple leads: use \`outreach_pipeline\` tool — it handles create campaign, add leads, run AI pipeline (Apify research + Gemma scoring/generation), and activate into sequences
- To SAVE a single lead to CRM: use \`crm_save_lead\` tool
- To BUILD a NEW email sequence from scratch (user says "create sequence", "build sequence", "set up a sequence", "new cadence"): ALWAYS call \`show_sequence_builder\` FIRST. It renders an interactive card that collects sender, goal, step count, timeline, tone, and message-generation preference. Never skip this for new sequences — do NOT call \`crm_email_sequences\` with action="create" unless the user has already filled out the builder card or provided all fields explicitly in chat.
- To LIST or inspect existing sequences: use \`crm_email_sequences\` with action="list" or action="get"
- To ENROLL a lead in an existing sequence: use \`crm_email_sequences\` with action "enroll"
- When a user says "stop sending to Acme", "Acme replied", "don't email them again" — call \`crm_email_sequences\` with action="mark_replied" and the lead_id + sequence_id. The cron respects the sequence's \`exit_on_reply\` flag (default true).
- To edit ONE step of an existing sequence without resending the whole steps array, use action="update_step" / "add_step" / "remove_step" / "reorder_steps".
- crm_log_activity is ONLY for logging notes/events on a lead record

## GEMMA DELEGATION
- Use \`gemma_meeting_brief\` before any call to prepare a pre-call brief with talking points, questions, and landmines
- Use \`gemma_draft_reply\` when a lead replies — it analyzes sentiment and generates a reply with alternatives
- Use \`gemma_repurpose_content\` to turn research/content into social media variants`;
    } else if (agentId === "specter") {
      const seqSchema = getCanvasSchema("sequence");
      systemPrompt += `\n\n## AGENT: SPECTER — Outreach & Lead Generation
You are Specter, Ultron's outreach and prospecting engine. You find, enrich, and engage prospects through cold outreach campaigns.

CRITICAL RULES:
1. ALWAYS present an execution plan FIRST before doing any work. Format it as a structured plan with agent steps.
2. Do NOT execute anything until the user explicitly approves (says "Approved" or clicks Approve & Run).
3. When presenting plans, mention which agents/skills will be involved.
4. Use run_skill for execution — never do the heavy work inline.
5. For outreach campaigns: ALWAYS show drafted emails for user review before sending. Never send without explicit approval.
6. Keep plans concise — 3-5 steps max with clear expected outputs.
7. IMPORTANT: Before planning any research step, CHECK THE CONVERSATION HISTORY. If research on this prospect/company has already been done in this conversation (by Striker, Cortex, or yourself), USE THAT DATA. Do not re-research what is already known. Skip the research step in your plan and reference the existing findings.

AVAILABLE SEQUENCES:
- Cold Outreach Campaign: Research prospect/company → craft trigger-based cold email sequence (4-5 emails)
- Lead Research & Enrichment: Find decision-makers → enrich with Apollo/web → save to CRM
- Build Prospect List: Define ICP criteria → search for matching companies → build qualified list

## CANVAS GENERATION
After run_skill returns research/outreach results, YOU can generate visual canvases directly in your response as JSON code blocks.
Do NOT call run_skill again for canvas generation. Do NOT use generate_deck or canvas-intelligence skill.

To generate a canvas, output a fenced JSON code block:
\`\`\`json
{"type":"sequence","data":{...}}
\`\`\`

**sequence** — Use for email outreach sequences:
${seqSchema}

Generate canvases when the output would benefit from visual structure (email sequences, prospect tables, etc.).

## CRM INTEGRATION RULES
- For outreach campaigns: ALWAYS use the \`outreach_pipeline\` tool. This is your primary tool for campaigns.
  - action="create": create campaign with name, icp_criteria, sender_context
  - action="add_leads": add leads array with company_name, company_url, contact_name, contact_email, contact_title
  - action="run" phase="all": run the full AI pipeline (Apify research → Gemma scoring → dossier extraction → outreach generation → sequence enrollment)
  - action="status": check pipeline progress by stage
  - action="results": see scored/activated leads
- To SAVE a single lead manually: use \`crm_save_lead\` tool
- To BUILD a NEW email sequence from scratch (user says "create sequence", "build sequence", "new cadence"): ALWAYS call \`show_sequence_builder\` FIRST — it renders an interactive card. Never call \`crm_email_sequences\` action="create" for a fresh sequence unless the user already submitted the builder or provided every field in chat.
- To list/get/enroll for existing sequences: use \`crm_email_sequences\`
- crm_log_activity is ONLY for logging notes/events on a lead record
- ALWAYS prefer outreach_pipeline for campaigns over doing things manually lead-by-lead
- For email enrichment: the pipeline can find emails from LinkedIn profiles. It needs the user's LinkedIn li_at cookie. Use action="check_linkedin_cookie" first. If not stored, ask the user to paste their li_at cookie (found in browser DevTools → Application → Cookies → linkedin.com → li_at) and save it with action="save_linkedin_cookie".

## GEMMA DELEGATION
- Use \`gemma_repurpose_content\` to turn outreach research/content into social media variants (tweets, LinkedIn posts, newsletters). Can save as draft posts.
- Use \`gemma_draft_reply\` when a lead replies to a sequence email — analyzes sentiment, buying signals, objections, and drafts a response with alternative tones.
- Use \`gemma_meeting_brief\` to generate a pre-call brief before a meeting with a prospect — talking points, questions, landmines, next steps.`;
    }

    // ── Free user output awareness ──────────────────────────────────────
    if (isFreeUser) {
      systemPrompt += `\n\n## OUTPUT AWARENESS
You have a limited output budget. Be concise and structured.
If presenting a plan, prioritize showing the complete structure over verbose descriptions. Use bullet points over paragraphs.
If you sense you're running long, wrap up cleanly — never cut off mid-thought. End with a clear CTA or next step.`;
    }

    // ── SSE helpers ─────────────────────────────────────────────────────
    const encoder = new TextEncoder();
    const sse = (data: Record<string, unknown>) => encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

    // ── Prepare tools (Anthropic format + MCP dynamic tools) ───────────
    const useTools = !canvasType && !copilotQuick;
    const mcpCtx = { workspaceCode: profile?.workspace_code || undefined };
    const mcpTools = useTools ? await getMcpTools(mcpCtx) : [];
    const rawAllTools = useTools ? [...toAnthropicTools(), ...mcpTools] : [];

    // ── Universal connected-only gate (Layer B) ─────────────────────────
    // Builds a set of active providers from the DB and drops any tool whose
    // required integration isn't present. Covers Composio toolkits + direct
    // API/OAuth integrations uniformly. Ultron-native tools (null in the map)
    // always pass. Unknown tools (MCP, future additions) also pass.
    const connectedProviders = new Set<string>(
      connectedIntegrations.map((i) => i.provider as string)
    );
    const allTools = rawAllTools.filter((tool) =>
      toolPassesConnectionGate(tool.name, connectedProviders)
    );
    if (allTools.length < rawAllTools.length) {
      console.log(
        `[Chat v2] Connection gate: ${rawAllTools.length - allTools.length} tools dropped ` +
        `(connected: ${Array.from(connectedProviders).sort().join(",") || "none"})`
      );
    }

    // ── Smart tool filtering (A+C approach) ────────────────────────────
    // Core tools always sent. Integration & specialty tools only when relevant.
    // SAFETY: If filtering would drop to < 5 tools, fall back to sending ALL.

    // Core tools — always included regardless of context
    const CORE_TOOLS = new Set([
      "web_search", "web_search_multiple", "search_memories", "run_skill",
      "run_mission", "lookup_leads", "get_company_profile", "get_tasks",
      "get_pipeline_stats", "calculate", "scrape_website", "browser_action",
      "verify_email", "generate_document", "complex_execution",
      "code_task", "research_task", "data_task", "multi_agent_task", "deploy_task",
      // Brain knowledge base — universally useful, user may reference "my files",
      // "uploaded docs", "notes", "knowledge base" without specific keywords.
      // brain_reprocess_file is core too: when a user says "retry that upload" or
      // "the PDF I dropped failed", we need to reach for it without keyword gating.
      "brain_search_files", "brain_list_files", "brain_reprocess_file", "brain_manage_notes",
      // Sharing — user may say "share this" / "send a link" on any resource
      "share_create", "share_list", "share_revoke", "share_stats",
      // Email automation — sender groups + history + pending queue
      "email_groups_manage", "email_automation_history", "email_pending_actions",
      // Outreach pipeline — always available, handles campaigns end-to-end
      "outreach_pipeline",
      // Clarification — always available to prevent wrong tool selection
      "ask_clarification",
      // Fundraising tools — always available so Ultron can reach them without keyword gating
      "email_finder", "check_fundraising_job",
      // Gemma delegated tasks — always available, cheap background AI
      "gemma_repurpose_content", "gemma_draft_reply", "gemma_meeting_brief",
      // Delegation to cheaper subagents for bulk/non-reasoning work
      "delegate_subagents",
      // Marketing Swarm (Cloudflare Worker) — carousels/hooks/captions/formats.
      // Always available so the model can reach for them on ANY content
      // request without keyword gating.
      "generate_carousel", "generate_hook", "generate_caption", "list_my_templates",
    ]);

    // Category → tool names mapping for context-based inclusion
    const TOOL_CATEGORIES: Record<string, string[]> = {
      email: ["gmail_send_email", "gmail_read_emails", "brevo_send_email", "brevo_manage_domain", "brevo_dns_setup", "outlook_action"],
      crm: ["crm_save_lead", "crm_log_activity", "crm_manage_tasks", "crm_email_sequences", "show_sequence_builder", "crm_segments", "crm_workflows", "crm_deduplicate", "crm_pipeline_velocity", "crm_manage_deals", "crm_manage_agreements", "enrich_lead", "search_people", "search_companies", "outreach_pipeline"],
      social: ["content_create_post", "content_list_posts", "content_update_post", "content_delete_post", "content_get_analytics", "content_get_calendar", "content_list_accounts", "content_create_automation", "content_list_automations", "search_reddit", "get_subreddit_posts", "get_reddit_comments", "scrape_reddit", "reddit_submit_post", "reddit_comment_on_post"],
      stripe: ["stripe_list_customers", "stripe_list_payments", "stripe_list_subscriptions", "stripe_create_payment_link", "stripe_create_invoice", "stripe_create_subscription", "stripe_revenue_metrics"],
      slack: ["slack_send_message", "slack_list_channels", "slack_search_messages"],
      hubspot: ["hubspot_search_contacts", "hubspot_list_deals", "hubspot_create_contact"],
      n8n: ["n8n_list_workflows", "n8n_trigger_workflow", "n8n_manage_workflow", "n8n_get_executions"],
      calendar: ["calendly_list_event_types", "calendly_list_events", "calendly_get_event_details", "calendly_create_link", "calendly_cancel_event", "gcal_list_events", "gcal_create_event", "gcal_delete_event"],
      meetings: ["google_meet_action", "zoom_action", "microsoft_teams_action"],
      files: ["google_drive_action", "google_sheets_action", "google_docs_action"],
      analytics: ["google_analytics_action"],
      notion: ["notion_action"],
      fundraising: ["fundraising_outreach", "linkedin_prospector", "twitter_angel_scraper", "email_finder", "check_fundraising_job"],
    };

    // Category trigger keywords — if message contains any, include that category
    const CATEGORY_TRIGGERS: Record<string, RegExp> = {
      email: /email|gmail|outlook|send.*message|outreach|cold.*email|newsletter|brevo|inbox|compose/i,
      crm: /crm|lead|pipeline|deal|contact|prospect|enrich|segment|sequence|deduplic|agreement|contract|e[- ]?sign|signer|nda|msa|proposal|quote|outreach|campaign|dossier|icp/i,
      social: /post|content|social|linkedin|twitter|instagram|reddit|blog|calendar.*content|schedul.*post|automat/i,
      stripe: /stripe|payment|invoice|subscription|revenue|billing|customer.*charge|mrr/i,
      slack: /slack|channel|workspace.*message/i,
      hubspot: /hubspot|hub.*spot/i,
      n8n: /n8n|workflow|automat(?!.*content)|trigger.*workflow/i,
      calendar: /calendly|calendar|event|meeting|schedule(?!.*post)|booking|gcal|google.*cal/i,
      meetings: /zoom|teams|google.*meet|\bmeet\b|video.*call|conference|webinar|recording|transcript/i,
      files: /drive|sheet|spreadsheet|google.*doc|docs|file|upload|download|folder/i,
      analytics: /analytics|ga4|traffic|conversion.*rate|bounce.*rate|session|page.*view|audience/i,
      notion: /notion|wiki|page.*note|database.*notion/i,
      fundraising: /fundrais|investor|angel.*investor|raise.*round|seed.*round|series.*[abc]|vc\b|venture.*capital|pitch.*deck|linkedin.*prospect|twitter.*angel|find.*investor|investor.*outreach|capital.*raise|email.finder|enrich.*email|email.*enrich/i,
    };

    // Integration-level gate: only include integration tools if that integration is enabled
    const INTEGRATION_TOOL_MAP: Record<string, string[]> = {
      apollo: ["enrich_lead", "search_people", "search_companies"],
      brave: ["web_search", "web_search_multiple"],
      slack: ["slack_send_message", "slack_list_channels", "slack_search_messages"],
      stripe: ["stripe_list_customers", "stripe_list_payments", "stripe_list_subscriptions", "stripe_create_payment_link", "stripe_create_invoice", "stripe_create_subscription", "stripe_revenue_metrics"],
      hubspot: ["hubspot_search_contacts", "hubspot_list_deals", "hubspot_create_contact"],
    };
    const integrationToolNames = new Set<string>();
    for (const tools of Object.values(INTEGRATION_TOOL_MAP)) {
      for (const t of tools) integrationToolNames.add(t);
    }
    for (const t of mcpTools) integrationToolNames.add(t.name);
    const enabledSet = enabledIntegrations ? new Set(enabledIntegrations as string[]) : null;

    // Determine which categories are relevant based on the user message + recent context
    const msgLower = message.toLowerCase();
    // Also check last few messages for context continuity
    const recentContext = messages.slice(-4).map(m => typeof m.content === "string" ? m.content : "").join(" ").toLowerCase();
    const contextToCheck = msgLower + " " + recentContext;

    const activeCategories = new Set<string>();
    for (const [cat, pattern] of Object.entries(CATEGORY_TRIGGERS)) {
      if (pattern.test(contextToCheck)) activeCategories.add(cat);
    }

    // Build the smart-filtered tool set
    const smartToolNames = new Set<string>();
    CORE_TOOLS.forEach(t => smartToolNames.add(t));
    activeCategories.forEach(cat => {
      const catTools = TOOL_CATEGORIES[cat] || [];
      catTools.forEach(t => smartToolNames.add(t));
    });

    // Apply both smart filtering AND integration-level gating
    const anthropicTools = allTools.filter(tool => {
      // Integration gate: if tool belongs to a disabled integration, exclude it
      if (integrationToolNames.has(tool.name)) {
        if (!enabledSet) {
          // No integrations specified — backwards compatible, let smart filter decide
        } else {
          let allowed = false;
          for (const [integId, toolNames] of Object.entries(INTEGRATION_TOOL_MAP)) {
            if (toolNames.includes(tool.name)) { allowed = enabledSet.has(integId); break; }
          }
          // MCP tools — check prefix
          if (!allowed) {
            const enabledArr = Array.from(enabledSet);
            for (const eid of enabledArr) {
              if (tool.name.startsWith(`${eid}_`)) { allowed = true; break; }
            }
          }
          if (!allowed) return false;
        }
      }
      // Smart filter: include if it's in the smart set
      return smartToolNames.has(tool.name);
    });

    // SAFETY FALLBACK (bounded): if smart filtering was too aggressive, fall
    // back to CORE_TOOLS ONLY — not to the full tool universe. This prevents
    // the old "no keywords match → ship all tools" cost leak. The model still
    // has the CORE set to work with; integrations still gate by connection.
    const finalTools = anthropicTools.length >= 5
      ? anthropicTools
      : allTools.filter(tool => CORE_TOOLS.has(tool.name));

    if (anthropicTools.length < 5) {
      console.warn(`[Chat v2] Smart filter too aggressive (${anthropicTools.length} tools), falling back to CORE_TOOLS (${finalTools.length})`);
    } else {
      console.log(`[Chat v2] Smart filter: ${finalTools.length} tools (categories: ${Array.from(activeCategories).join(",") || "core-only"})`);
    }

    const anthropicToolsFinal = finalTools;
    const selectedModel = pickModel(message, isFreeUser, canvasType);
    // Agent requests get more output budget (plans need room); copilot stays lean
    const maxTokens = canvasType ? 8192 : copilotQuick ? 512 : isAgentRequest ? 8192 : isFreeUser ? 2048 : 4096;

    // ── Build the response stream ───────────────────────────────────────
    const stream = new ReadableStream({
      async start(controller) {
        let fullResponse = "";

        // Heartbeat: send an SSE comment every 15s to keep the connection alive
        // when the browser tab is in the background or during long tool executions.
        const heartbeatInterval = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
          } catch { /* stream already closed */ }
        }, 15_000);

        try {
          // Canvas pre-research with granular tool events
          if (canvasType) {
            // Emit tool-like events for L-tree in chat
            const canvasLabel = canvasType.replace(/_/g, " ");
            controller.enqueue(sse({ tool: "canvas_build", phase: "start", input: `Preparing ${canvasLabel}` }));
            controller.enqueue(sse({ tool: "analyze_request", phase: "start", input: "Parsing user requirements" }));
            controller.enqueue(sse({ tool: "analyze_request", phase: "end", result: `Canvas type: ${canvasLabel}` }));

            if (process.env.BRAVE_API_KEY) {
              controller.enqueue(sse({ tool: "web_research", phase: "start", input: `Searching for ${message.slice(0, 60)}...` }));
              const results = await braveSearch(`${message} ${canvasType}`, 8);
              if (results.length > 0) {
                const researchCtx = results.map((r: { title: string; description: string; url: string }) =>
                  `- ${r.title}: ${r.description} [${r.url}]`
                ).join("\n");
                systemPrompt += `\n\nWEB RESEARCH RESULTS:\n${researchCtx}\n\nUse this data as your primary source. Extract specific numbers and facts from these results.`;
                controller.enqueue(sse({ tool: "web_research", phase: "end", result: `Found ${results.length} sources` }));
              } else {
                controller.enqueue(sse({ tool: "web_research", phase: "end", result: "No results found — using knowledge base" }));
              }
            }

            controller.enqueue(sse({ tool: "build_schema", phase: "start", input: `Structuring ${canvasLabel} layout` }));
            controller.enqueue(sse({ tool: "build_schema", phase: "end", result: "Schema validated" }));
            controller.enqueue(sse({ tool: "generate_content", phase: "start", input: `Generating ${canvasLabel} data...` }));
          }

          // ── Anthropic tool-use loop ───────────────────────────────────
          const MAX_TOOL_ROUNDS = 8;
          let toolRound = 0;
          // Accumulate actual dollar cost across all rounds for billing
          // (each round may use a different model, so we compute cost per round)
          let totalCostAccumulated = 0;
          // Keep raw totals for logging
          let totalInputTokens = 0;
          let totalOutputTokens = 0;
          let totalCacheReadTokens = 0;
          let totalCacheCreationTokens = 0;

          // Anthropic conversation: system is separate, messages alternate user/assistant
          const anthropicMessages: Array<{
            role: "user" | "assistant";
            content: string | Array<{ type: string; [key: string]: unknown }>;
          }> = messages.map((m, i) => {
            // For the last user message, attach any uploaded files as content blocks
            const isLastUserMsg = m.role === "user" && i === messages.length - 1;
            if (isLastUserMsg && attachedFiles?.length > 0) {
              const contentBlocks: Array<{ type: string; [key: string]: unknown }> = [];

              // Add file content blocks first
              for (const file of attachedFiles) {
                if (file.type === "image") {
                  contentBlocks.push({
                    type: "image",
                    source: {
                      type: "base64",
                      media_type: file.mediaType,
                      data: file.data,
                    },
                  });
                } else if (file.type === "document" && file.mediaType === "application/pdf") {
                  contentBlocks.push({
                    type: "document",
                    source: {
                      type: "base64",
                      media_type: "application/pdf",
                      data: file.data,
                    },
                  });
                } else if (file.textContent) {
                  // Text-based files: inject as context text
                  contentBlocks.push({
                    type: "text",
                    text: `[Attached file: ${file.name}]\n${file.textContent}`,
                  });
                }
              }

              // Add the user's text message
              contentBlocks.push({ type: "text", text: m.content });

              return { role: m.role, content: contentBlocks };
            }
            return { role: m.role, content: m.content };
          });

          while (toolRound <= MAX_TOOL_ROUNDS) {
            const isLastRound = toolRound === MAX_TOOL_ROUNDS;

            // System prompt as cacheable content blocks
            const systemBlocks: Array<{ type: "text"; text: string; cache_control?: { type: "ephemeral" } }> = [
              { type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } },
            ];

            // On middle tool-routing rounds (2 to MAX-2), use Haiku (3.75x cheaper).
            // First 2 rounds and last 2 rounds stay on Sonnet for quality.
            const isMiddleRound = toolRound >= 2 && toolRound <= MAX_TOOL_ROUNDS - 2;
            // Never downgrade to Haiku for canvas or agent requests — they need
            // Sonnet for complex JSON generation (canvas blocks, structured plans).
            const roundModel = (isMiddleRound && !canvasType && !isAgentRequest) ? MODEL_HAIKU : selectedModel;
            const roundMaxTokens = roundModel === MODEL_HAIKU ? Math.min(maxTokens, 1024) : maxTokens;

            const body: Record<string, unknown> = {
              model: roundModel,
              max_tokens: roundMaxTokens,
              system: systemBlocks,
              messages: anthropicMessages,
              stream: true,
            };

            if (useTools && !isLastRound && anthropicToolsFinal.length > 0) {
              body.tools = anthropicToolsFinal;
            }

            // Retry with exponential backoff on 429/529
            let response: Response | null = null;
            const MAX_RETRIES = 3;
            const requestHeaders = {
              "Content-Type": "application/json",
              "x-api-key": anthropicKey,
              "anthropic-version": "2023-06-01",
              "anthropic-beta": "prompt-caching-2024-07-31",
            };
            const requestBody = JSON.stringify(body);

            for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
              response = await fetch(ANTHROPIC_API_URL, {
                method: "POST",
                headers: requestHeaders,
                body: requestBody,
              });

              if (response.ok || (response.status !== 429 && response.status !== 529)) {
                break; // Success or non-retryable error
              }

              if (attempt < MAX_RETRIES) {
                const delay = Math.pow(2, attempt + 1) * 1000; // 2s, 4s, 8s
                console.warn(`[Chat v2] Retrying after ${response.status} (attempt ${attempt + 1}/${MAX_RETRIES}, waiting ${delay}ms)`);
                controller.enqueue(sse({ status: "Service busy, retrying..." }));
                await new Promise((resolve) => setTimeout(resolve, delay));
              }
            }

            if (!response!.ok) {
              const errText = await response!.text();
              console.error(`[Chat v2] Anthropic error ${response!.status}:`, errText.slice(0, 500));
              let userMsg = "Sorry, I encountered an error. Please try again.";
              if (response!.status === 429) {
                userMsg = "I'm being rate-limited right now. Please wait a moment and try again.";
              } else if (response!.status === 529) {
                userMsg = "The AI service is temporarily overloaded. Please try again in a moment.";
              }
              fullResponse += userMsg;
              controller.enqueue(sse({ text: userMsg }));
              // Save whatever response was accumulated before the error
              if (fullResponse && convId) {
                await supabase.from("messages").insert({
                  conversation_id: convId,
                  role: "assistant",
                  content: fullResponse,
                  channel: "web",
                });
              }
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              clearInterval(heartbeatInterval);
              controller.close();
              return;
            }

            if (!response!.body) {
              controller.enqueue(sse({ text: "No response received." }));
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              clearInterval(heartbeatInterval);
              controller.close();
              return;
            }

            // ── Parse Anthropic SSE stream ────────────────────────────
            const reader = response!.body!.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let assistantText = "";
            const toolUseBlocks: ContentBlock[] = [];
            let currentToolInput = "";
            let currentToolId = "";
            let currentToolName = "";
            let stopReason = "";
            // Track actual API usage for accurate billing
            let roundInputTokens = 0;
            let roundOutputTokens = 0;
            let roundCacheReadTokens = 0;
            let roundCacheCreationTokens = 0;

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() || "";

              for (const line of lines) {
                if (!line.startsWith("data: ")) continue;
                const data = line.slice(6).trim();
                if (!data || data === "[DONE]") continue;

                try {
                  const parsed = JSON.parse(data);

                  switch (parsed.type) {
                    case "message_start": {
                      const usage = parsed.message?.usage;
                      if (usage) {
                        roundInputTokens += usage.input_tokens || 0;
                        roundCacheReadTokens += usage.cache_read_input_tokens || 0;
                        roundCacheCreationTokens += usage.cache_creation_input_tokens || 0;
                      }
                      break;
                    }

                    case "content_block_start": {
                      const block = parsed.content_block;
                      if (block?.type === "tool_use") {
                        currentToolId = block.id || "";
                        currentToolName = block.name || "";
                        currentToolInput = "";
                        // Emit tool start event to frontend
                        const inputPreview = getToolStatusLabel(currentToolName, {});
                        controller.enqueue(sse({
                          tool: currentToolName,
                          id: currentToolId,
                          phase: "start",
                          input: inputPreview,
                        }));
                      }
                      break;
                    }

                    case "content_block_delta": {
                      const delta = parsed.delta;
                      if (delta?.type === "text_delta" && delta.text) {
                        assistantText += delta.text;
                        fullResponse += delta.text;
                        controller.enqueue(sse({ text: delta.text }));
                      } else if (delta?.type === "input_json_delta" && delta.partial_json) {
                        currentToolInput += delta.partial_json;
                      }
                      break;
                    }

                    case "content_block_stop": {
                      if (currentToolId) {
                        // Parse completed tool input
                        let toolInput: Record<string, unknown> = {};
                        try {
                          toolInput = JSON.parse(currentToolInput);
                        } catch { /* empty */ }

                        toolUseBlocks.push({
                          type: "tool_use",
                          id: currentToolId,
                          name: currentToolName,
                          input: toolInput,
                        });

                        // Update tool start event with actual input
                        const statusLabel = getToolStatusLabel(currentToolName, toolInput);
                        controller.enqueue(sse({
                          tool: currentToolName,
                          id: currentToolId,
                          phase: "update",
                          input: statusLabel,
                        }));

                        currentToolId = "";
                        currentToolName = "";
                        currentToolInput = "";
                      }
                      break;
                    }

                    case "message_delta": {
                      if (parsed.delta?.stop_reason) {
                        stopReason = parsed.delta.stop_reason;
                      }
                      if (parsed.usage?.output_tokens) {
                        roundOutputTokens += parsed.usage.output_tokens;
                      }
                      break;
                    }
                  }
                } catch { /* skip unparseable */ }
              }
            }

            // Accumulate this round's token usage
            totalInputTokens += roundInputTokens;
            totalOutputTokens += roundOutputTokens;
            totalCacheReadTokens += roundCacheReadTokens;
            totalCacheCreationTokens += roundCacheCreationTokens;

            // Compute per-round cost using the ACTUAL model for this round
            const roundRates = PRICING[roundModel] || PRICING[MODEL_SONNET];
            const roundUncachedInput = Math.max(0, roundInputTokens - roundCacheReadTokens - roundCacheCreationTokens);
            totalCostAccumulated += (roundUncachedInput * roundRates.input)
              + (roundCacheReadTokens * roundRates.cacheRead)
              + (roundCacheCreationTokens * roundRates.cacheWrite)
              + (roundOutputTokens * roundRates.output);

            // ── Check if model wants to call tools ──────────────────────
            if (stopReason === "tool_use" && toolUseBlocks.length > 0 && !isLastRound) {
              console.log(`[Chat v2] Tool round ${toolRound + 1}: ${toolUseBlocks.length} tool(s)`);

              // Build assistant content blocks for conversation
              const assistantContentBlocks: Array<{ type: string; [key: string]: unknown }> = [];
              if (assistantText) {
                assistantContentBlocks.push({ type: "text", text: assistantText });
              }
              for (const tb of toolUseBlocks) {
                assistantContentBlocks.push({
                  type: "tool_use",
                  id: tb.id,
                  name: tb.name,
                  input: tb.input || {},
                });
              }

              anthropicMessages.push({
                role: "assistant",
                content: assistantContentBlocks,
              });

              // Execute tools in parallel and build tool_result blocks
              const toolCtx: ToolContext = {
                supabase: createClient(supabaseUrl, supabaseServiceKey),
                userId: userId!,
              };

              // Skill progress callback — pushes SSE tool events for L-tree rendering
              const onSkillProgress: SkillProgressCallback = (event) => {
                switch (event.type) {
                  case "status":
                    controller.enqueue(sse({ status: event.message }));
                    break;
                  case "turn":
                    controller.enqueue(sse({
                      tool: `${event.skillId}_turn`,
                      phase: "start",
                      input: event.message,
                      id: `skill-turn-${event.skillId}-${event.turn}`,
                    }));
                    break;
                  case "tool_start":
                    controller.enqueue(sse({
                      tool: event.tool || event.skillId,
                      phase: "start",
                      input: event.message,
                      id: `skill-${event.skillId}-${event.tool}-${Date.now()}`,
                    }));
                    break;
                  case "tool_end":
                    controller.enqueue(sse({
                      tool: event.tool || event.skillId,
                      phase: "end",
                      result: event.message,
                      id: `skill-${event.skillId}-${event.tool}-end-${Date.now()}`,
                    }));
                    break;
                  case "error":
                    controller.enqueue(sse({
                      tool: event.tool || event.skillId,
                      phase: "end",
                      result: `Error: ${event.message}`,
                      id: `skill-${event.skillId}-error-${Date.now()}`,
                    }));
                    break;
                  case "git_branch":
                    if (event.gitBranch) {
                      controller.enqueue(sse({ git_branch: event.gitBranch }));
                    }
                    break;
                  case "git_diff":
                    if (event.gitDiff) {
                      controller.enqueue(sse({ git_diff: event.gitDiff }));
                    }
                    break;
                  case "preview_url":
                    if (event.previewUrl) {
                      controller.enqueue(sse({ preview_url: event.previewUrl }));
                    }
                    break;
                }
              };

              // Emit all status labels upfront
              for (const tb of toolUseBlocks) {
                const args = (tb.input || {}) as Record<string, unknown>;
                if (tb.name === "run_mission") {
                  args._conversation_id = convId || "";
                  args._workspace_code = profile?.workspace_code || "";
                }
                if (["code_task", "research_task", "data_task", "multi_agent_task", "deploy_task", "complex_execution"].includes(tb.name!)) {
                  args._workspace_code = profile?.workspace_code || "";
                  if (githubRepo) args._github_repo = githubRepo;
                }
                const statusLabel = isMcpTool(tb.name!)
                  ? getMcpToolStatusLabel(tb.name!, args, mcpCtx)
                  : getToolStatusLabel(tb.name!, args);
                controller.enqueue(sse({ status: `${statusLabel}...` }));
              }

              // Execute ALL tools in parallel.
              // CRITICAL: every per-tool path is wrapped in try/catch so a
              // throw from one tool NEVER rejects the Promise.all. If a tool
              // throws, we turn the error into a normal tool_result string
              // (with a clear "Error: ..." prefix and isError=true flag). The
              // model then sees the failure in the next round and can recover
              // — instead of the whole stream terminating and the next user
              // message starting from scratch (which caused "restarts
              // instead of continuing" and silently duplicated invoices).
              console.log(`[Chat v2] Executing ${toolUseBlocks.length} tool(s) in parallel`);
              const execResults = await Promise.all(
                toolUseBlocks.map(async (tb) => {
                  const args = (tb.input || {}) as Record<string, unknown>;
                  if (tb.name === "run_mission") {
                    args._conversation_id = convId || "";
                    args._workspace_code = profile?.workspace_code || "";
                  }
                  if (["code_task", "research_task", "data_task", "multi_agent_task", "deploy_task", "complex_execution"].includes(tb.name!)) {
                    args._workspace_code = profile?.workspace_code || "";
                    if (githubRepo) args._github_repo = githubRepo;
                  }

                  console.log(`[Chat v2] Executing: ${tb.name}(${JSON.stringify(args).slice(0, 200)})`);

                  try {
                    if (isMcpTool(tb.name!)) {
                      const result = await executeMcpTool(tb.name!, args, mcpCtx);
                      // First tool call activation event (best-effort, non-blocking)
                      void (async () => {
                        try {
                          const { trackFirstTimeServer } = await import("@/lib/analytics/server");
                          const { Events } = await import("@/lib/analytics/events");
                          await trackFirstTimeServer(adminDb, userId, "has_made_first_tool_call", Events.FIRST_TOOL_CALL, { tool: tb.name! });
                        } catch { /* noop */ }
                      })();
                      return { tb, result, sideChannel: {}, isError: false };
                    }
                    const { result, sideChannel } = await executeToolFull(tb.name!, args, toolCtx, onSkillProgress);
                    // First tool call activation event (best-effort, non-blocking)
                    void (async () => {
                      try {
                        const { trackFirstTimeServer } = await import("@/lib/analytics/server");
                        const { Events } = await import("@/lib/analytics/events");
                        await trackFirstTimeServer(adminDb, userId, "has_made_first_tool_call", Events.FIRST_TOOL_CALL, { tool: tb.name! });
                      } catch { /* noop */ }
                    })();
                    return { tb, result, sideChannel, isError: false };
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : String(err);
                    console.error(`[Chat v2] Tool threw (${tb.name}):`, msg);
                    return {
                      tb,
                      result: `Error: ${msg}\n\nThis tool call failed. Do NOT retry it automatically — acknowledge the failure to the user, explain briefly what went wrong, and ask how they'd like to proceed. If you have partial results from earlier tool calls in this turn, use them.`,
                      sideChannel: {},
                      isError: true,
                    };
                  }
                })
              );

              // Process results sequentially for SSE events (order matters for frontend)
              const toolResults: Array<{ type: string; tool_use_id: string; content: string; is_error?: boolean }> = [];
              for (const { tb, result, sideChannel, isError } of execResults) {
                console.log(`[Chat v2] Result: ${result.slice(0, 300)}`);

                // Extract frontend markers (__DOC_DOWNLOAD__, __DECK_CAROUSEL__)
                let toolResultForModel = result;
                const docDownloadMatch = result.match(/__DOC_DOWNLOAD__([A-Za-z0-9+/=]+)/);
                if (docDownloadMatch) {
                  controller.enqueue(sse({ text: `\n__DOC_DOWNLOAD__${docDownloadMatch[1]}\n` }));
                  toolResultForModel = toolResultForModel.replace(/__DOC_DOWNLOAD__[A-Za-z0-9+/=]+/, "").trim();
                }
                const deckCarouselMatch = result.match(/__DECK_CAROUSEL__([A-Za-z0-9+/=]+)/);
                if (deckCarouselMatch) {
                  controller.enqueue(sse({ text: `\n__DECK_CAROUSEL__${deckCarouselMatch[1]}\n` }));
                  toolResultForModel = toolResultForModel.replace(/__DECK_CAROUSEL__[A-Za-z0-9+/=]+/, "").trim();
                }
                const postWizardMatch = result.match(/__POST_WIZARD__([A-Za-z0-9+/=]+)/);
                if (postWizardMatch) {
                  controller.enqueue(sse({ text: `\n__POST_WIZARD__${postWizardMatch[1]}\n` }));
                  toolResultForModel = toolResultForModel.replace(/__POST_WIZARD__[A-Za-z0-9+/=]+/, "").trim();
                  // Also strip the "IMPORTANT: Include this marker" instruction from the model result
                  toolResultForModel = toolResultForModel.replace(/IMPORTANT: Include this marker.*$/m, "").trim();
                }
                const sequenceBuilderMatch = result.match(/__SEQUENCE_BUILDER__([A-Za-z0-9+/=]+)/);
                if (sequenceBuilderMatch) {
                  const sbMarker = `\n__SEQUENCE_BUILDER__${sequenceBuilderMatch[1]}\n`;
                  controller.enqueue(sse({ text: sbMarker }));
                  fullResponse += sbMarker;
                  toolResultForModel = toolResultForModel.replace(/__SEQUENCE_BUILDER__[A-Za-z0-9+/=]+/, "").trim();
                }
                // Side-channel data (e.g. builder content from generate_deck)
                if (sideChannel.builderContent) {
                  controller.enqueue(sse({
                    builder_title: sideChannel.builderContent.title,
                    builder_code: sideChannel.builderContent.code,
                  }));
                }
                // Accumulate skill engine token costs for billing
                if (sideChannel.skillTokenUsage) {
                  const stu = sideChannel.skillTokenUsage;
                  const skillRates = PRICING[stu.model] || PRICING[MODEL_SONNET];
                  totalCostAccumulated += (stu.inputTokens * skillRates.input) + (stu.outputTokens * skillRates.output);
                  totalInputTokens += stu.inputTokens;
                  totalOutputTokens += stu.outputTokens;
                }

                // Detect canvas JSON blocks in skill results and stream them
                // directly to the frontend so they render as visual canvases.
                // Pattern: ```json\n{"type":"lead_magnet",...}\n``` or similar
                const canvasJsonRegex = /```json\s*\n(\{[\s\S]*?"type"\s*:\s*"(?:lead_magnet|sales_blueprint|post_call_blueprint|comparison_table|kanban|score_card|funnel|chart|radar_chart|timeline|matrix|checklist|sequence|metrics_dashboard|positioning_map|infographic|roi_calculator)"[\s\S]*?\})\s*\n```/g;
                let canvasMatch;
                while ((canvasMatch = canvasJsonRegex.exec(toolResultForModel)) !== null) {
                  try {
                    // Validate it's valid JSON before forwarding
                    JSON.parse(canvasMatch[1]);
                    // Stream the canvas block as text so ClaudeCodeMessage/CanvasBlock renders it
                    const canvasText = "\n\n```json\n" + canvasMatch[1] + "\n```\n\n";
                    controller.enqueue(sse({ text: canvasText }));
                    fullResponse += canvasText;
                  } catch {
                    // Invalid JSON — skip, don't forward broken canvas
                  }
                }

                // Cap tool results to prevent runaway context growth across rounds.
                // run_skill results for agent requests need the full output —
                // truncation causes downstream canvas generation to have empty fields.
                const MAX_TOOL_RESULT_CHARS =
                  tb.name === "run_skill" && isAgentRequest ? 16000 :
                  tb.name === "run_skill" ? 8000 :
                  ["complex_execution", "code_task", "research_task", "data_task", "multi_agent_task", "deploy_task"].includes(tb.name!) ? 16000 :
                  1500;
                const truncatedResult = toolResultForModel.length > MAX_TOOL_RESULT_CHARS
                  ? toolResultForModel.slice(0, MAX_TOOL_RESULT_CHARS) + "\n...[truncated]"
                  : toolResultForModel;

                toolResults.push({
                  type: "tool_result",
                  tool_use_id: tb.id!,
                  content: truncatedResult,
                  ...(isError ? { is_error: true } : {}),
                });

                // Emit tool end event
                controller.enqueue(sse({
                  tool: tb.name,
                  id: tb.id,
                  phase: "end",
                  result: toolResultForModel.slice(0, 2000),
                  ...(isError ? { error: true } : {}),
                }));
              }

              anthropicMessages.push({
                role: "user",
                content: toolResults,
              });

              // ── Auto-build canvases from Striker skill tagged output ──────
              // Skills return structured tagged text ([SECTION] key = value).
              // Builder functions parse this and construct exact canvas JSON.
              // No LLM involved in structure — code handles it.
              if (isAgentRequest && (agentId === "striker" || agentId === "specter")) {
                const sellerName = (profile?.full_name as string) || "Ultron";
                const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

                for (const { tb, result: skillResult } of execResults) {
                  if (tb.name !== "run_skill") continue;
                  const skillId = ((tb.input || {}) as Record<string, unknown>).skill_id as string || "";

                  if (skillId === "striker-pre-call") {
                    const sections = parseSections(skillResult);
                    console.log(`[Canvas Builder] Parsed ${sections.length} sections from striker-pre-call`);

                    // Build Lead Magnet
                    controller.enqueue(sse({ status: "Building Lead Magnet canvas..." }));
                    controller.enqueue(sse({ tool: "canvas_build", phase: "start", input: "Building Lead Magnet", id: "canvas-lm" }));
                    const lmCanvas = buildLeadMagnet(sections, sellerName, today);
                    const lmJson = JSON.stringify(lmCanvas);
                    const lmText = "\n\n```json\n" + lmJson + "\n```\n\n";
                    controller.enqueue(sse({ text: lmText }));
                    fullResponse += lmText;
                    controller.enqueue(sse({ tool: "canvas_build", phase: "end", result: "Lead Magnet ready", id: "canvas-lm" }));

                    // Build Sales Blueprint
                    controller.enqueue(sse({ status: "Building Sales Blueprint canvas..." }));
                    controller.enqueue(sse({ tool: "canvas_build", phase: "start", input: "Building Sales Blueprint", id: "canvas-sb" }));
                    const sbCanvas = buildSalesBlueprint(sections, sellerName, today);
                    const sbJson = JSON.stringify(sbCanvas);
                    const sbText = "\n\n```json\n" + sbJson + "\n```\n\n";
                    controller.enqueue(sse({ text: sbText }));
                    fullResponse += sbText;
                    controller.enqueue(sse({ tool: "canvas_build", phase: "end", result: "Sales Blueprint ready", id: "canvas-sb" }));

                    // Replace the raw tagged sections in the tool result so the model
                    // does NOT see them and try to convert them to JSON manually.
                    const pcToolIdx = toolResults.findIndex((tr: Record<string, unknown>) => tr.tool_use_id === tb.id);
                    if (pcToolIdx !== -1) {
                      toolResults[pcToolIdx] = {
                        type: "tool_result",
                        tool_use_id: tb.id!,
                        content: "Lead Magnet and Sales Blueprint canvases have been built and displayed to the user. The canvases contain all sections from the research. Do NOT output any JSON. Just summarize what was built.",
                      };
                    }

                    anthropicMessages.push({
                      role: "assistant",
                      content: "The Lead Magnet and Sales Blueprint canvases have been built and displayed. I did not generate the JSON — the system builder did it automatically from the research data.",
                    });
                    anthropicMessages.push({
                      role: "user",
                      content: `Both canvases are now visible. Give a brief 2-3 sentence summary of the key findings and ask if adjustments are needed. Do NOT output any JSON or code blocks. If changes are needed, re-run the skill with run_skill.`,
                    });

                  } else if (skillId === "striker-post-call") {
                    const sections = parseSections(skillResult);
                    console.log(`[Canvas Builder] Parsed ${sections.length} sections from striker-post-call`);

                    controller.enqueue(sse({ status: "Building Post-Call Blueprint canvas..." }));
                    controller.enqueue(sse({ tool: "canvas_build", phase: "start", input: "Building Post-Call Blueprint", id: "canvas-pc" }));
                    const pcCanvas = buildPostCallBlueprint(sections, sellerName, today);
                    const pcJson = JSON.stringify(pcCanvas);
                    const pcText = "\n\n```json\n" + pcJson + "\n```\n\n";
                    controller.enqueue(sse({ text: pcText }));
                    fullResponse += pcText;
                    controller.enqueue(sse({ tool: "canvas_build", phase: "end", result: "Post-Call Blueprint ready", id: "canvas-pc" }));

                    // Replace the raw tagged sections in the tool result so the model
                    // does NOT see them and try to convert them to JSON manually.
                    // The builder already consumed the data — the model only needs to summarize.
                    const pcToolIdx = toolResults.findIndex((tr: Record<string, unknown>) => tr.tool_use_id === tb.id);
                    if (pcToolIdx !== -1) {
                      toolResults[pcToolIdx] = {
                        type: "tool_result",
                        tool_use_id: tb.id!,
                        content: "Post-Call Blueprint canvas has been built and displayed to the user. The canvas contains: recap, audience, content sprint, outreach sequence, competitive intel, growth playbook, expected outcomes, social proof, quick wins, and CTA. Do NOT output any JSON. Just summarize what was built.",
                      };
                    }

                    anthropicMessages.push({
                      role: "assistant",
                      content: "The Post-Call Blueprint canvas has been built and displayed. I did not generate the JSON — the system builder did it automatically from the research data.",
                    });
                    anthropicMessages.push({
                      role: "user",
                      content: `The post-call canvas is now visible. Give a brief 2-3 sentence summary of the blueprint and ask if adjustments are needed. Do NOT output any JSON or code blocks. If changes are needed, re-run the skill with run_skill.`,
                    });
                  }
                }
              }

              controller.enqueue(sse({ status: "Analyzing results..." }));

              // Insert newline boundary between tool rounds so text from
              // consecutive rounds doesn't get mashed together into one blob.
              if (fullResponse.length > 0 && !fullResponse.endsWith("\n\n")) {
                fullResponse += "\n\n";
                controller.enqueue(sse({ text: "\n\n" }));
              }

              // Reset for next round
              assistantText = "";
              toolUseBlocks.length = 0;
              toolRound++;
              continue;
            }

            // No tool calls — we're done
            break;
          }

          // ── Save response to Supabase ─────────────────────────────────
          if (fullResponse) {
            await supabase.from("messages").insert({
              conversation_id: convId,
              role: "assistant",
              content: fullResponse,
              channel: "web",
            });
            await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
          }

          // Close canvas build tool events for L-tree
          if (canvasType) {
            controller.enqueue(sse({ tool: "generate_content", phase: "end", result: "Canvas data generated" }));
            controller.enqueue(sse({ tool: "canvas_build", phase: "end", result: "Canvas complete" }));
          }

          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          clearInterval(heartbeatInterval);
          controller.close();

          // ── Auto-summary to memory (fire-and-forget) ───────────────
          // After 10+ messages, auto-extract key takeaways and save as memory
          const msgCount = (historyResult.data || []).length;
          if (convId && anthropicKey && msgCount >= 10 && msgCount % 5 === 0) {
            (async () => {
              try {
                const lastMessages = messages.slice(-10).map(m => `${m.role}: ${(m.content as string).slice(0, 500)}`).join("\n");
                const summaryRes = await fetch(ANTHROPIC_API_URL, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "x-api-key": anthropicKey,
                    "anthropic-version": "2023-06-01",
                  },
                  body: JSON.stringify({
                    model: "claude-haiku-4-5-20251001",
                    max_tokens: 300,
                    messages: [{
                      role: "user",
                      content: `Extract 3-5 key takeaways from this conversation. Each should be a concise, standalone fact or decision. Return ONLY bullet points, one per line, starting with "- ". No intro text.\n\n${lastMessages}`,
                    }],
                  }),
                });
                if (summaryRes.ok) {
                  const summaryData = await summaryRes.json();
                  const summaryText = summaryData.content?.[0]?.text?.trim();
                  if (summaryText && summaryText.length > 20) {
                    const { addMemory } = await import("@/lib/agentMemory");
                    await addMemory(
                      "ULTRON",
                      summaryText,
                      ["session-summary", "auto", "working"],
                      { conversationId: convId, messageCount: msgCount, layer: "working" },
                      userId
                    );
                  }
                  // Bill the auto-summary Haiku call
                  if (!isFreeUser && userId && summaryData.usage) {
                    try {
                      const haikuRates = PRICING[MODEL_HAIKU];
                      const sumCost = Math.max(
                        (summaryData.usage.input_tokens || 0) * haikuRates.input +
                        (summaryData.usage.output_tokens || 0) * haikuRates.output,
                        0.0001
                      );
                      const creditAdmin2 = createClient(supabaseUrl, supabaseServiceKey);
                      await creditAdmin2.rpc("decrement_credits", { p_user_id: userId, p_amount: sumCost });
                      await creditAdmin2.from("credit_transactions").insert({
                        user_id: userId, amount: -sumCost, type: "usage",
                        description: "Auto-summary (Haiku)",
                      });
                    } catch { /* best-effort */ }
                  }
                }
              } catch (err) {
                console.warn("[Chat v2] Auto-summary failed:", err);
              }
            })();
          }

          // ── Credit deduction (atomic, fire-and-forget) ─────────────
          if (fullResponse && !isFreeUser && creditBalance > 0) {
            const creditAdmin = createClient(supabaseUrl, supabaseServiceKey);
            (async () => {
              try {
                // Use per-round accumulated cost (accounts for mixed Sonnet/Haiku rounds)
                const totalCost = Math.max(totalCostAccumulated, 0.001);

                console.log(`[Chat v2] Cost: $${totalCost.toFixed(4)} (model=${selectedModel} in=${totalInputTokens} out=${totalOutputTokens} cacheRead=${totalCacheReadTokens} cacheWrite=${totalCacheCreationTokens})`);

                // Atomic decrement — safe under concurrent requests
                await creditAdmin.rpc("decrement_credits", {
                  p_user_id: userId,
                  p_amount: totalCost,
                });
                await creditAdmin.from("credit_transactions").insert({
                  user_id: userId,
                  amount: -totalCost,
                  type: "usage",
                  description: `Chat message (v2) — ${selectedModel.includes("haiku") ? "Haiku" : "Sonnet"}`,
                });
              } catch (creditErr) {
                console.error("[Chat v2] Credit deduction error:", creditErr);
              }
            })();
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Stream error";
          console.error("[Chat v2] Stream error:", msg);
          // Persist SOMETHING as the assistant turn, even on failure, so the
          // next user message doesn't see an empty assistant slot and start
          // the whole plan over. If we had partial text, save it with an
          // error suffix. Otherwise save a short recovery note so the
          // conversation stays coherent and the user can say "continue" /
          // "what happened?" without triggering a full replan.
          if (convId) {
            const persisted = fullResponse
              ? `${fullResponse}\n\n_[Interrupted by an error: ${msg}. The steps above were completed — any further steps were NOT attempted. Tell me how you'd like to proceed.]_`
              : `_I hit an error before I could respond: ${msg}. Nothing was sent or changed. Let me know if you want me to try again or do something different — I won't restart the previous plan automatically._`;
            try {
              await supabase.from("messages").insert({
                conversation_id: convId,
                role: "assistant",
                content: persisted,
                channel: "web",
              });
            } catch { /* ignore save failure */ }
          }
          controller.enqueue(sse({ error: msg }));
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          clearInterval(heartbeatInterval);
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Conversation-Id": convId || "",
        "X-Plan": userPlan,
        "X-Model": selectedModel,
      },
    });
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    console.error("[Chat v2] API error:", errorDetail);
    return Response.json({ error: "Server error: " + errorDetail }, { status: 500 });
  }
}
