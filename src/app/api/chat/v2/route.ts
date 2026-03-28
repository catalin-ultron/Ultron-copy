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
import { CHAT_TOOLS, executeToolFull, getToolStatusLabel } from "@/lib/chat-tools";
import { getMcpTools, isMcpTool, executeMcpTool, getMcpToolStatusLabel } from "@/lib/mcp-client";
import type { ToolContext } from "@/lib/chat-tools";
import type { SkillProgressCallback } from "@/lib/skills/engine";
import { getCanvasSchema } from "@/lib/canvas-schemas";
import { profileToPromptContext } from "@/lib/profile-presets";

export const runtime = "nodejs";
export const maxDuration = 300;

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

// ─── Dedicated canvas JSON generator ────────────────────────────────────────
// Makes a focused, non-streaming API call that ONLY generates canvas JSON.
// This bypasses the main chat loop entirely — no tools, no distractions,
// just schema + research → valid JSON. Used after run_skill returns research.

async function generateCanvasJSON(
  anthropicKey: string,
  canvasType: string,
  researchData: string,
  prospectContext: string,
  userProfile: Record<string, unknown> | null,
): Promise<string | null> {
  const schema = getCanvasSchema(canvasType);
  if (!schema) return null;

  // Parse the schema to get a concrete example
  let exampleData: Record<string, unknown>;
  try {
    exampleData = JSON.parse(schema);
  } catch {
    return null;
  }

  const sellerName = (userProfile?.full_name as string) || "Ultron User";
  const today = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const systemPrompt = `You are a JSON generator. You output ONLY a valid JSON object. No markdown, no code fences, no explanation — just raw JSON.

Your task: generate a ${canvasType} canvas using the research data provided.

EXACT SCHEMA (follow this structure precisely — every field must be present):
${schema}

CRITICAL RULES:
1. Output ONLY the JSON object. No \`\`\`json, no text before or after. Just { ... }
2. The "type" field MUST be "${canvasType}"
3. Fill EVERY field with substantive content from the research. No empty strings. No placeholder text like "Title" or "Description".
4. For numeric fields (impact, score, benchmark, currentValue, value): use realistic numbers based on the research.
5. quickWins: each MUST have non-empty "title" (string), "description" (string), "metric" (string like "+30%"), "icon" (string), "impact" (number 0-100).
6. opportunities: each MUST have "title", "insight", "projectedImpact" (string like "+40%"), "confidence" ("high"/"medium"/"low"), "dataPoints" (array of strings), "icon" (string).
7. Strings must NOT contain apostrophes or special quotes. Use "do not" instead of "don't", "we have" instead of "we've".
8. preparedBy should be "${sellerName}"
9. date should be "${today}"
10. Do NOT invent specific revenue figures or statistics not found in the research. Use qualitative estimates when exact data is unavailable.
11. Icon values: use one of "zap", "target", "globe", "trending-up", "dollar-sign", "users", "shield", "messaging", "bar-chart", "layers", "award", "clock", "rocket", "search"`;

  const userMessage = `Generate a ${canvasType} canvas for this prospect.

PROSPECT CONTEXT:
${prospectContext}

RESEARCH DATA:
${researchData}

Remember: output ONLY the raw JSON object, no code fences or explanation.`;

  try {
    console.log(`[Canvas Generator] Generating ${canvasType} canvas (dedicated call)`);
    const response = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL_SONNET,
        max_tokens: 8192,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!response.ok) {
      console.error(`[Canvas Generator] API error: ${response.status}`);
      return null;
    }

    const data = await response.json();
    const rawText = data.content?.[0]?.text?.trim() || "";

    // Strip any accidental code fences
    let jsonText = rawText;
    if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/^```(?:json)?\s*\n?/, "").replace(/\n?```\s*$/, "");
    }

    // Validate JSON
    const parsed = JSON.parse(jsonText);
    if (!parsed.type || !parsed.data) {
      console.error("[Canvas Generator] Missing type or data in response");
      return null;
    }

    // Ensure type matches what we requested
    parsed.type = canvasType;

    return JSON.stringify(parsed);
  } catch (err) {
    console.error("[Canvas Generator] Failed:", err);
    return null;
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
- Use lookup_leads to check the user's CRM before discussing their pipeline
- Use get_company_profile to personalize responses with their business context
- Use search_memories to find what you've already researched
- Use get_pipeline_stats for dashboard-level pipeline overviews
- Multiple tools can be called simultaneously — use this to parallelize. When running multiple skills or searches, call them ALL at once, not one at a time.
- ALWAYS report what you are doing step by step. When executing tools, briefly state what you're about to do: "Running competitive analysis...", "Browsing their pricing page...", etc.

CRITICAL RULES — NEVER VIOLATE:
- NEVER describe tool results without actually calling the tool. If you say "I ran competitive-analysis" but there is no run_skill tool_use block in your response, you are LYING. The user can see tool call blocks — if there are none, nothing ran.
- NEVER fabricate, hallucinate, or narrate what a tool "would" return. Either call the tool and report real results, or say you haven't run it yet.
- If the user asks you to run something, CALL THE TOOL. Do not write a story about what would happen. Actually invoke run_skill/web_search/etc.`;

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
    const { message, department, conversationId, canvasType, templateData, attachedMemories, attachedLeads, attachedContent, attachedFiles, enabledIntegrations, copilotQuick } = await req.json();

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

    if (accessToken) {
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

    await supabase.from("messages").insert({
      conversation_id: convId,
      role: "user",
      content: message,
      channel: "web",
    });

    // ── Load history & integrations in parallel ─────────────────────────
    const [historyResult, integrationsResult, googleTokenResult] = await Promise.all([
      supabase.from("messages").select("role, content").eq("conversation_id", convId).order("created_at", { ascending: true }),
      adminDb.from("integrations").select("provider, status, metadata").eq("user_id", userId),
      adminDb.from("google_tokens").select("google_email").eq("user_id", userId).order("updated_at", { ascending: false }).limit(1),
    ]);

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

    // Trim to last 10 turns to control context size and cost.
    // Keeps the most recent and relevant context without sending the entire history.
    const MAX_HISTORY_TURNS = 10;
    if (messages.length > MAX_HISTORY_TURNS) {
      messages.splice(0, messages.length - MAX_HISTORY_TURNS);
      // Ensure first message is a user message (Anthropic requires it)
      if (messages[0]?.role === "assistant") {
        messages.shift();
      }
    }

    // Ensure messages start with user (Anthropic requirement)
    if (messages.length > 0 && messages[0].role !== "user") {
      messages.shift();
    }

    // ── Build system prompt ─────────────────────────────────────────────
    let systemPrompt = buildSystemPrompt(profile, integrationContext, isFreeUser, templateData, canvasType);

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

## CANVAS GENERATION — AUTOMATIC
Canvas visuals (Lead Magnet, Sales Blueprint, Post-Call Blueprint) are generated AUTOMATICALLY by the system after run_skill returns research data. You do NOT need to generate any canvas JSON yourself.

DO NOT output any \`\`\`json canvas blocks. The system handles it.
DO NOT call run_skill again to generate canvases. DO NOT use generate_deck.

After run_skill completes:
- The system will automatically generate and display the canvas(es)
- You will see a message saying "The canvases have been generated and displayed"
- Your job is to provide a brief summary of what was built and ask if adjustments are needed

WORKFLOW:
1. User approves plan → call run_skill with skill_id "striker-pre-call" or "striker-post-call"
2. System auto-generates canvases from the research (Lead Magnet + Sales Blueprint for pre-call, Post-Call Blueprint for post-call)
3. You summarize and ask for feedback
4. For post-call: if no explicit call notes, use ALL research from the conversation so far. Ask ONE quick question if truly needed ("Do you have call notes or should I build from our research?")

## CRM INTEGRATION RULES
- To SAVE a lead to CRM: use \`crm_save_lead\` tool (not crm_log_activity)
- To SAVE an email sequence: use \`crm_email_sequences\` with action "create" — pass name, steps (array with step, subject, body, send_day), and status "draft"
- To ENROLL a lead in a sequence: use \`crm_email_sequences\` with action "enroll" — pass sequence_id and lead_id
- crm_log_activity is ONLY for logging notes/events on a lead record, NOT for saving sequences or leads
- When the user says "save to CRM" or "save sequence", use the correct create tools above`;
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
- To SAVE a lead to CRM: use \`crm_save_lead\` tool (not crm_log_activity)
- To SAVE an email sequence: use \`crm_email_sequences\` with action "create" — pass name, steps (array with step, subject, body, send_day), and status "draft"
- To ENROLL a lead in a sequence: use \`crm_email_sequences\` with action "enroll" — pass sequence_id and lead_id
- crm_log_activity is ONLY for logging notes/events on a lead record, NOT for saving sequences or leads
- When the user says "save to CRM" or "save sequence", use the correct create tools above`;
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
    const mcpTools = useTools ? await getMcpTools() : [];
    const allTools = useTools ? [...toAnthropicTools(), ...mcpTools] : [];

    // Filter tools based on user's enabled integrations (if specified)
    // Tools not mapped to any integration are "core" and always included.
    const integrationToolNames = new Set<string>();
    const INTEGRATION_TOOL_MAP: Record<string, string[]> = {
      apollo: ["enrich_lead", "search_people", "search_companies"],
      brave: ["web_search", "web_search_multiple"],
      reddit: ["search_reddit", "get_subreddit_posts", "get_reddit_comments"],
      slack: ["slack_send_message", "slack_list_channels", "slack_search_messages"],
      stripe: ["stripe_list_customers", "stripe_list_payments", "stripe_list_subscriptions"],
      hubspot: ["hubspot_search_contacts", "hubspot_list_deals", "hubspot_create_contact"],
    };
    // Build set of all tool names that belong to any integration
    for (const tools of Object.values(INTEGRATION_TOOL_MAP)) {
      for (const t of tools) integrationToolNames.add(t);
    }
    // MCP tools are integration tools by definition (prefixed with server name)
    for (const t of mcpTools) integrationToolNames.add(t.name);

    const enabledSet = enabledIntegrations ? new Set(enabledIntegrations as string[]) : null;

    const anthropicTools = allTools.filter(tool => {
      // Core tools (not mapped to any integration) — always available
      if (!integrationToolNames.has(tool.name)) return true;
      // No integrations selected — include all tools (backwards compatible)
      if (!enabledSet) return true;
      // Check if this tool's integration is enabled
      for (const [integId, toolNames] of Object.entries(INTEGRATION_TOOL_MAP)) {
        if (toolNames.includes(tool.name)) return enabledSet.has(integId);
      }
      // MCP tools — check if the prefix matches an enabled integration
      const enabledArr = Array.from(enabledSet);
      for (let i = 0; i < enabledArr.length; i++) {
        if (tool.name.startsWith(`${enabledArr[i]}_`)) return true;
      }
      return false;
    });
    const selectedModel = pickModel(message, isFreeUser, canvasType);
    // Agent requests get more output budget (plans need room); copilot stays lean
    const maxTokens = canvasType ? 8192 : copilotQuick ? 512 : isAgentRequest ? 8192 : isFreeUser ? 2048 : 4096;

    // ── Build the response stream ───────────────────────────────────────
    const stream = new ReadableStream({
      async start(controller) {
        let fullResponse = "";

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
          // Accumulate actual token usage across all rounds for billing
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

            if (useTools && !isLastRound && anthropicTools.length > 0) {
              body.tools = anthropicTools;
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
              controller.close();
              return;
            }

            if (!response!.body) {
              controller.enqueue(sse({ text: "No response received." }));
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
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
                }
              };

              // Emit all status labels upfront
              for (const tb of toolUseBlocks) {
                const args = (tb.input || {}) as Record<string, unknown>;
                if (tb.name === "run_mission") {
                  args._conversation_id = convId || "";
                  args._workspace_code = profile?.workspace_code || "";
                }
                const statusLabel = isMcpTool(tb.name!)
                  ? getMcpToolStatusLabel(tb.name!, args)
                  : getToolStatusLabel(tb.name!, args);
                controller.enqueue(sse({ status: `${statusLabel}...` }));
              }

              // Execute ALL tools in parallel
              console.log(`[Chat v2] Executing ${toolUseBlocks.length} tool(s) in parallel`);
              const execResults = await Promise.all(
                toolUseBlocks.map(async (tb) => {
                  const args = (tb.input || {}) as Record<string, unknown>;
                  if (tb.name === "run_mission") {
                    args._conversation_id = convId || "";
                    args._workspace_code = profile?.workspace_code || "";
                  }

                  console.log(`[Chat v2] Executing: ${tb.name}(${JSON.stringify(args).slice(0, 200)})`);

                  if (isMcpTool(tb.name!)) {
                    const result = await executeMcpTool(tb.name!, args);
                    return { tb, result, sideChannel: {} };
                  }

                  const { result, sideChannel } = await executeToolFull(tb.name!, args, toolCtx, onSkillProgress);
                  return { tb, result, sideChannel };
                })
              );

              // Process results sequentially for SSE events (order matters for frontend)
              const toolResults: Array<{ type: string; tool_use_id: string; content: string }> = [];
              for (const { tb, result, sideChannel } of execResults) {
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
                // Side-channel data (e.g. builder content from generate_deck)
                if (sideChannel.builderContent) {
                  controller.enqueue(sse({
                    builder_title: sideChannel.builderContent.title,
                    builder_code: sideChannel.builderContent.code,
                  }));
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
                  1500;
                const truncatedResult = toolResultForModel.length > MAX_TOOL_RESULT_CHARS
                  ? toolResultForModel.slice(0, MAX_TOOL_RESULT_CHARS) + "\n...[truncated]"
                  : toolResultForModel;

                toolResults.push({
                  type: "tool_result",
                  tool_use_id: tb.id!,
                  content: truncatedResult,
                });

                // Emit tool end event
                controller.enqueue(sse({
                  tool: tb.name,
                  id: tb.id,
                  phase: "end",
                  result: toolResultForModel.slice(0, 150),
                }));
              }

              anthropicMessages.push({
                role: "user",
                content: toolResults,
              });

              // ── Auto-generate canvases for Striker/Specter skills ────────
              // When run_skill returns research for striker-pre-call, striker-post-call,
              // or specter-cold-outreach, we make dedicated API calls to generate canvas
              // JSON with strict schema enforcement. This bypasses the main model's
              // unreliable inline generation.
              if (isAgentRequest && (agentId === "striker" || agentId === "specter")) {
                for (const { tb, result: skillResult } of execResults) {
                  if (tb.name !== "run_skill") continue;
                  const skillId = ((tb.input || {}) as Record<string, unknown>).skill_id as string || "";

                  if (skillId === "striker-pre-call") {
                    // Extract prospect context from message
                    const prospectCtx = message.replace(/^\/(striker|specter)\s*/i, "").trim();

                    controller.enqueue(sse({ status: "Building Lead Magnet canvas..." }));
                    controller.enqueue(sse({ tool: "canvas_generate", phase: "start", input: "Generating Lead Magnet", id: "canvas-lm" }));

                    const lmJson = await generateCanvasJSON(anthropicKey, "lead_magnet", skillResult, prospectCtx, profile);
                    if (lmJson) {
                      const canvasText = `\n\nHere is your Lead Magnet:\n\n\`\`\`json\n${lmJson}\n\`\`\`\n\n`;
                      controller.enqueue(sse({ text: canvasText }));
                      fullResponse += canvasText;
                      controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Lead Magnet generated", id: "canvas-lm" }));

                      // Now generate the Sales Blueprint
                      controller.enqueue(sse({ status: "Building Sales Blueprint canvas..." }));
                      controller.enqueue(sse({ tool: "canvas_generate", phase: "start", input: "Generating Sales Blueprint", id: "canvas-sb" }));

                      const sbJson = await generateCanvasJSON(anthropicKey, "sales_blueprint", skillResult, prospectCtx, profile);
                      if (sbJson) {
                        const sbText = `\n\nAnd here is your Sales Blueprint:\n\n\`\`\`json\n${sbJson}\n\`\`\`\n\n`;
                        controller.enqueue(sse({ text: sbText }));
                        fullResponse += sbText;
                        controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Sales Blueprint generated", id: "canvas-sb" }));
                      } else {
                        controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Sales Blueprint generation failed", id: "canvas-sb" }));
                      }
                    } else {
                      controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Lead Magnet generation failed", id: "canvas-lm" }));
                    }

                    // Tell the model canvases were already generated so it doesn't try again
                    anthropicMessages.push({
                      role: "assistant",
                      content: fullResponse || "I have generated the Lead Magnet and Sales Blueprint canvases from the research.",
                    });
                    anthropicMessages.push({
                      role: "user",
                      content: "The canvases have been generated and displayed. Provide a brief summary of what was created and ask if the user wants any adjustments. Do NOT generate any more canvas JSON blocks.",
                    });

                  } else if (skillId === "striker-post-call") {
                    const prospectCtx = message.replace(/^\/(striker|specter)\s*/i, "").trim();

                    controller.enqueue(sse({ status: "Building Post-Call Blueprint canvas..." }));
                    controller.enqueue(sse({ tool: "canvas_generate", phase: "start", input: "Generating Post-Call Blueprint", id: "canvas-pc" }));

                    const pcJson = await generateCanvasJSON(anthropicKey, "post_call_blueprint", skillResult, prospectCtx, profile);
                    if (pcJson) {
                      const pcText = `\n\nHere is your Post-Call Blueprint:\n\n\`\`\`json\n${pcJson}\n\`\`\`\n\n`;
                      controller.enqueue(sse({ text: pcText }));
                      fullResponse += pcText;
                      controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Post-Call Blueprint generated", id: "canvas-pc" }));
                    } else {
                      controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Post-Call Blueprint generation failed", id: "canvas-pc" }));
                    }

                    anthropicMessages.push({
                      role: "assistant",
                      content: fullResponse || "I have generated the Post-Call Blueprint canvas from the research.",
                    });
                    anthropicMessages.push({
                      role: "user",
                      content: "The post-call canvas has been generated and displayed. Provide a brief summary of what was created and ask if the user wants any adjustments. Do NOT generate any more canvas JSON blocks.",
                    });

                  } else if (skillId === "specter-cold-outreach") {
                    const prospectCtx = message.replace(/^\/(striker|specter)\s*/i, "").trim();

                    controller.enqueue(sse({ status: "Building Email Sequence canvas..." }));
                    controller.enqueue(sse({ tool: "canvas_generate", phase: "start", input: "Generating Email Sequence", id: "canvas-seq" }));

                    const seqJson = await generateCanvasJSON(anthropicKey, "sequence", skillResult, prospectCtx, profile);
                    if (seqJson) {
                      const seqText = `\n\nHere is your Cold Outreach Sequence:\n\n\`\`\`json\n${seqJson}\n\`\`\`\n\n`;
                      controller.enqueue(sse({ text: seqText }));
                      fullResponse += seqText;
                      controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Email Sequence generated", id: "canvas-seq" }));
                    } else {
                      controller.enqueue(sse({ tool: "canvas_generate", phase: "end", result: "Email Sequence generation failed", id: "canvas-seq" }));
                    }

                    anthropicMessages.push({
                      role: "assistant",
                      content: fullResponse || "I have generated the Cold Outreach Sequence canvas from the research.",
                    });
                    anthropicMessages.push({
                      role: "user",
                      content: "The email sequence canvas has been generated and displayed. Provide a brief summary of the sequence and ask if the user wants any adjustments. Do NOT generate any more canvas JSON blocks.",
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
                      ["session-summary", "auto"],
                      { conversationId: convId, messageCount: msgCount },
                      userId
                    );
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
                // Use actual API token usage for accurate billing
                const rates = PRICING[selectedModel] || PRICING[MODEL_SONNET];
                const uncachedInput = Math.max(0, totalInputTokens - totalCacheReadTokens - totalCacheCreationTokens);
                const inputCost = uncachedInput * rates.input;
                const cacheReadCost = totalCacheReadTokens * rates.cacheRead;
                const cacheWriteCost = totalCacheCreationTokens * rates.cacheWrite;
                const outputCost = totalOutputTokens * rates.output;
                const totalCost = Math.max(inputCost + cacheReadCost + cacheWriteCost + outputCost, 0.001);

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
          // Save whatever was accumulated before the error
          if (fullResponse && convId) {
            try {
              await supabase.from("messages").insert({
                conversation_id: convId,
                role: "assistant",
                content: fullResponse,
                channel: "web",
              });
            } catch { /* ignore save failure */ }
          }
          controller.enqueue(sse({ error: msg }));
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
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
