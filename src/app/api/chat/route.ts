export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Department, getSystemPrompt } from "@/lib/skills";
import { ARCHETYPES, fireAgentCronJobs } from "@/lib/cron-config";
import { refreshGoogleToken } from "@/lib/google";
import { canExecuteAgentWork } from "@/lib/plan-guard";
import { getCanvasSchema } from "@/lib/canvas-schemas";
import { CHAT_TOOLS, getToolStatusLabel, executeTool } from "@/lib/chat-tools";
import type { ToolContext } from "@/lib/chat-tools";

export const runtime = "nodejs";
export const maxDuration = 60;

// ─── Brave Search helper for canvas pre-research ────────────────────────────

interface BraveSearchResult {
  title: string;
  url: string;
  description: string;
  extra_snippets: string[];
}

async function braveSearch(query: string, count = 8): Promise<BraveSearchResult[]> {
  const key = process.env.BRAVE_API_KEY;
  if (!key) {
    console.warn("[braveSearch] BRAVE_API_KEY not set — skipping web search");
    return [];
  }
  try {
    console.log(`[braveSearch] searching: "${query}" (count=${count})`);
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
      console.warn(`[braveSearch] HTTP ${res.status} for query: "${query}"`);
      return [];
    }
    const data = await res.json();
    const results = (data.web?.results || []).map((r: { title?: string; url?: string; description?: string; extra_snippets?: string[] }) => ({
      title: r.title || "",
      url: r.url || "",
      description: r.description || "",
      extra_snippets: r.extra_snippets || [],
    }));
    console.log(`[braveSearch] got ${results.length} results for: "${query}"`);
    return results;
  } catch (err) {
    console.warn("[braveSearch] failed:", err);
    return [];
  }
}

// ─── Anti-fabrication instructions ────────────────────────────────────────────

const NO_SEARCH_DATA_INSTRUCTIONS = `

NO WEB SEARCH DATA AVAILABLE — ANTI-FABRICATION RULES:
Web search was not available or returned no results. You MUST follow these rules strictly:
- NEVER invent specific dollar amounts, pricing, percentages, revenue numbers, or statistics.
- NEVER present fabricated data as if it were researched or factual.
- For pricing/cost fields: write "Check [product] pricing page for current rates" or "Varies by plan".
- For metrics you don't know: use descriptive qualitative language ("Strong", "Market-leading", "Growing") instead of fake numbers.
- For competitor features: describe only what you are confident about from general knowledge. Say "Verify on their website" for specifics.
- You CAN still build complete, useful frameworks — fill them with qualitative analysis, strategic recommendations, and structural guidance.
- The canvas should still look polished — use descriptive text, not "[PLACEHOLDER]" brackets.
- Be transparent: if the user asks about a specific data point you don't have, say you'd need to research it rather than making something up.`;

const SEARCH_USAGE_INSTRUCTIONS = `

CRITICAL INSTRUCTIONS FOR USING SEARCH RESULTS:
- You MUST use the data from these search results as your primary source of truth.
- Extract specific numbers, pricing, features, and facts from the results above.
- If a search result mentions a specific price (e.g. "$20/mo"), USE that exact figure.
- If search results conflict, note the discrepancy and use the most recent/authoritative source.
- Do NOT fall back to your training data when search results provide the answer.
- For any data point not covered by search results, explicitly note it should be verified.`;

/**
 * Pre-research for canvas mode: run web searches for entities being compared
 * or topics being analyzed. Returns formatted context string.
 * Runs for ALL canvas types — every canvas benefits from real-world data.
 */
async function canvasPreResearch(userMessage: string, canvasType: string): Promise<string> {
  // Build a search query tailored to the canvas type
  const queryContext: Record<string, string> = {
    comparison_table: "pricing features review comparison",
    score_card: "metrics performance review",
    pricing_cards: "pricing plans tiers cost",
    swot_grid: "SWOT strengths weaknesses opportunities threats analysis",
    radar_chart: "comparison features capabilities review",
    funnel: "conversion funnel metrics benchmarks",
    checklist: "checklist requirements best practices",
    kanban: "workflow pipeline stages",
    content_calendar: "content strategy calendar planning",
    sequence: "outreach sequence email cadence best practices",
    chart: "statistics data metrics trends",
    timeline: "roadmap timeline milestones",
    matrix: "priority matrix framework analysis",
    decision_tree: "decision framework criteria process",
    carousel: "carousel slides presentation key points",
    metrics_dashboard: "KPIs metrics dashboard revenue growth",
    text_cards: "copywriting frameworks hooks templates",
    data_table: "data table financial metrics breakdown",
    structured_doc: "proposal document template structure",
    positioning_map: "positioning competitive landscape market",
    infographic: "infographic statistics data visualization",
    roi_calculator: "ROI calculator automation cost savings break-even",
  };
  const suffix = queryContext[canvasType] || "overview features details";

  // Extract entities using multiple strategies
  const entities = extractEntities(userMessage);

  const noSearchAvailable = !process.env.BRAVE_API_KEY;

  if (entities.length === 0 && !noSearchAvailable) {
    // Fallback: search the whole user message with canvas context
    const results = await braveSearch(`${userMessage} ${suffix}`, 8);
    if (results.length === 0) return NO_SEARCH_DATA_INSTRUCTIONS;
    return formatSearchResults("General research", results) + SEARCH_USAGE_INSTRUCTIONS;
  }

  if (noSearchAvailable) {
    console.warn("[canvasPreResearch] No BRAVE_API_KEY — cannot search. AI will use NO_SEARCH_DATA_INSTRUCTIONS.");
    return NO_SEARCH_DATA_INSTRUCTIONS;
  }

  // Run parallel searches for each entity (up to 5)
  const searches = entities.slice(0, 5).map(async (entity) => {
    const query = `${entity} ${suffix} 2026`;
    const results = await braveSearch(query, 6);
    return { entity, results };
  });

  const allResults = await Promise.all(searches);
  const sections = allResults
    .filter(r => r.results.length > 0)
    .map(r => formatSearchResults(r.entity, r.results));

  if (sections.length === 0) return NO_SEARCH_DATA_INSTRUCTIONS;

  return `\n\nWEB RESEARCH RESULTS (searched before generating canvas — USE THIS DATA):\n${sections.join("\n")}` + SEARCH_USAGE_INSTRUCTIONS;
}

/**
 * Extract entity/product/company names from a user message using multiple strategies.
 */
function extractEntities(userMessage: string): string[] {
  const entities: string[] = [];

  // Strategy 1: Explicit comparison patterns ("compare X vs Y", "X versus Y")
  const vsMatch = userMessage.match(/(?:compare\s+)?(.+?)(?:\s+across\s+.*)?$/i);
  if (vsMatch) {
    const vsParts = vsMatch[1]
      .split(/\s+(?:vs\.?|versus|against|and|,|&|or)\s+/i)
      .map(e => e.trim().replace(/^["']|["']$/g, ""))
      .filter(e => e.length > 1 && e.length < 60);
    if (vsParts.length >= 2) {
      return vsParts; // Clear comparison — use these directly
    }
  }

  // Strategy 2: Extract quoted strings
  const quoted = userMessage.match(/["']([^"']+)["']/g);
  if (quoted) {
    for (const q of quoted) {
      entities.push(q.replace(/["']/g, ""));
    }
  }

  // Strategy 3: Extract capitalized proper nouns (product/company names)
  // Match sequences of capitalized words that look like names
  const properNouns = userMessage.match(/\b[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*\b/g);
  if (properNouns) {
    // Filter out common English words that happen to start with a capital letter
    const stopWords = new Set(["I", "The", "This", "That", "What", "When", "Where", "How", "Can", "Could", "Would", "Should", "Please", "Compare", "Analyze", "Create", "Make", "Build", "Show", "Find", "Give", "Tell", "Help", "Use", "SWOT", "Check"]);
    for (const noun of properNouns) {
      if (!stopWords.has(noun) && noun.length > 1) {
        entities.push(noun);
      }
    }
  }

  // Strategy 4: Look for "X pricing", "analyze X", "X review" patterns
  const patterns = [
    /(?:analyze|review|assess|evaluate|audit)\s+(.+?)(?:\s+(?:pricing|features|performance|and|vs|,)|\s*$)/gi,
    /(.+?)\s+(?:pricing|plans|features|review|comparison|analysis)/gi,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(userMessage)) !== null) {
      const extracted = match[1].trim().replace(/^["']|["']$/g, "");
      if (extracted.length > 1 && extracted.length < 60) {
        entities.push(extracted);
      }
    }
  }

  // Deduplicate (case-insensitive)
  const seen = new Set<string>();
  return entities.filter(e => {
    const key = e.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function formatSearchResults(label: string, results: BraveSearchResult[]): string {
  const lines = results.map(r => {
    let line = `  - ${r.title}: ${r.description} [${r.url}]`;
    // Include extra_snippets for richer context — these contain specific data points
    if (r.extra_snippets.length > 0) {
      line += "\n" + r.extra_snippets.map(s => `    > ${s}`).join("\n");
    }
    return line;
  });
  return `\n### ${label}\n${lines.join("\n")}`;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// ─── LLM-based work item extraction ─────────────────────────────────────────

/**
 * Secondary LLM call to extract actionable work items from the conversation.
 * Uses gpt-4o-mini for speed. Returns empty array if no tasks found or on error.
 */
async function extractWorkItems(
  userMessage: string,
  _aiResponse: string,
  agents: Array<{ name: string; config: Record<string, string> }>
): Promise<Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }>> {
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
  if (!openclawUrl || !openclawToken) {
    console.warn("[dispatch] extractWorkItems aborted — missing OPENCLAW_API_URL or OPENCLAW_AUTH_TOKEN");
    return [];
  }

  const msg = userMessage.toLowerCase();

  // Classification LLM removed — the isDispatchResponse gate already filters
  // chat from tasks before extractWorkItems is called. The redundant classifier
  // added 400ms-5s latency and could produce false negatives that dropped valid tasks.

  // ── Keyword-based fast dispatch ──
  // Each agent has a regex and a priority weight. Higher weight = stronger signal.
  // We collect all matches, then pick the single best agent — unless the user
  // explicitly asks for multiple separate actions (detected by conjunctions).
  const findAgent = (archetype: string) =>
    agents.find((a) => a.config?.archetype === archetype)?.name || null;

  const AGENT_KEYWORDS: Array<{
    archetype: string;
    pattern: RegExp;
    weight: number; // higher = stronger primary-action signal
  }> = [
    { archetype: "cortex",   pattern: /\b(research|analyze|check|search|look\s*up|summarize|find\s+out|investigate|report\s+on|market|trend|competitor|news|strategy|benchmark|compare|competitive|industry|landscape|pricing|positioning|funnel|weakness|gap|breakdown|deep\s*dive|assessment)\b/i, weight: 3 },
    { archetype: "specter",  pattern: /\b(leads?|contacts?|prospects?|companies|CFO|VP|CEO|CTO|director|decision\s*maker|outbound|pipeline|list|find\s+companies|target|ICP|account|prospecting|scrape|enrich|database|b2b|saas|startup|founder|hiring)\b/i, weight: 2 },
    { archetype: "striker",  pattern: /\b(email|outreach|send|follow\s*up|cold|warm|reply|deal|close|pitch|proposal|invoice|contract|negotiate|demo|meeting|calendar|schedule|crm|quota|revenue|onboard|handoff|sequence)\b/i, weight: 2 },
    { archetype: "pulse",    pattern: /\b(post|content|linkedin|twitter|write|draft|blog|thread|carousel|newsletter|social\s*media|instagram|facebook|tiktok|youtube|social|campaign|brand|creative|caption|reel|story|hook|viral|engagement|subscriber|audience|growth|convert)\b/i, weight: 2 },
    { archetype: "sentinel", pattern: /\b(audit|monitor|check\s*site|uptime|performance|ssl|broken\s*link|website|deploy|infra|security|scan|backup|dns|domain|server|downtime|alert|log|error|crash|bug|health\s*check|status|certificate)\b/i, weight: 2 },
  ];

  const matched: Array<{ archetype: string; name: string; weight: number; pos: number }> = [];
  for (const ak of AGENT_KEYWORDS) {
    const m = ak.pattern.exec(msg);
    if (m) {
      const name = findAgent(ak.archetype);
      if (name) matched.push({ archetype: ak.archetype, name, weight: ak.weight, pos: m.index });
    }
  }

  if (matched.length > 0) {
    // Check if user explicitly requests multiple separate actions
    // e.g. "research competitors AND write a LinkedIn post"
    const hasExplicitMulti = /\b(and also|and then|plus also|, and\b|then also)\b/i.test(msg)
      || (matched.length >= 2 && /\band\b/i.test(msg));

    if (matched.length > 1 && hasExplicitMulti && openclawUrl && openclawToken) {
      // Multiple distinct actions requested — use LLM to split into per-agent sub-tasks
      const agentNames = matched.map((m) => m.name).join(", ");
      try {
        console.log(`[dispatch] ${matched.length} agents matched + explicit multi-action — splitting via LLM`);
        const splitRes = await fetch(openclawUrl + "/chat/completions", {
          method: "POST",
          headers: { Authorization: "Bearer " + openclawToken, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "openai/gpt-4o-mini",
            messages: [
              {
                role: "system",
                content: `You are a task router. Given a user message and a list of agents, split the message into separate sub-tasks — one per agent. Return ONLY a JSON array, nothing else.

Example input: "find companies in Singapore, research their websites, write cold emails, create a LinkedIn post"
Agents: Specter, Cortex, Striker, Pulse
Example output:
[
  {"title": "Find 5 logistics companies in Singapore doing cross-border trade", "assignee": "Specter"},
  {"title": "Research each company website and extract pain points", "assignee": "Cortex"},
  {"title": "Write personalized cold email for each company and save as leads", "assignee": "Striker"},
  {"title": "Create LinkedIn post about NXT solving logistics pain points", "assignee": "Pulse"}
]

Agents available: ${agentNames}
Return ONLY valid JSON. No markdown, no backticks, no explanation.`,
              },
              { role: "user", content: userMessage },
            ],
            temperature: 0,
          }),
        });
        if (splitRes.ok) {
          const splitData = await splitRes.json();
          let splitContent = splitData.choices?.[0]?.message?.content || "";
          console.log(`[dispatch] LLM split raw response: ${splitContent.slice(0, 500)}`);
          splitContent = splitContent.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
          const jsonMatch = splitContent.match(/\[[\s\S]*\]/);
          if (jsonMatch) {
            const splitItems = JSON.parse(jsonMatch[0]) as Array<{ title: string; assignee: string }>;
            const validSplit = splitItems
              .filter((item) => item.title && matched.some((m) => m.name.toLowerCase() === item.assignee?.toLowerCase()))
              .map((item) => ({
                title: String(item.title).slice(0, 200),
                assignee: matched.find((m) => m.name.toLowerCase() === item.assignee.toLowerCase())?.name || item.assignee,
                priority: "P1" as const,
              }));
            if (validSplit.length > 0) {
              console.log(`[dispatch] split into ${validSplit.length} sub-tasks: ${validSplit.map((t) => `${t.assignee}: "${t.title.slice(0, 60)}"`).join(", ")}`);
              return validSplit;
            }
          }
        }
      } catch (err) {
        console.warn("[dispatch] LLM split failed, falling back to primary agent:", err);
      }
    }

    // Single agent: pick best match — earliest position in message wins ties,
    // higher weight breaks ties at same position.
    matched.sort((a, b) => a.pos - b.pos || b.weight - a.weight);
    const best = matched[0];
    console.log(`[dispatch] keyword match → 1 task: ${best.name} (${best.archetype}) [matched ${matched.length} agents, picked earliest/strongest]`);
    return [{ title: userMessage.slice(0, 200), assignee: best.name, priority: "P1" }];
  }

  // ── LLM fallback for ambiguous messages ──
  const agentList = agents
    .map((a) => `- ${a.name} (${a.config?.archetype || "general"}): ${ARCHETYPES[a.config?.archetype]?.role || "General"}`)
    .join("\n");

  try {
    console.log("[dispatch] keyword match found nothing — falling back to LLM extraction");
    const response = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + openclawToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You route user requests to agents. DEFAULT TO ACTION — if the user is asking for ANYTHING to be done, create a task. Only return [] for greetings, status checks, or pure questions with no actionable intent.

Available agents:
${agentList}

Return ONLY a JSON array. Each item: {"title": "short task title", "assignee": "exact agent name", "priority": "P1"}

Routing rules:
- research/analyze/check/investigate/news/market/trend → cortex agent
- leads/contacts/prospects/companies/people → specter agent
- email/outreach/follow up/deal/pitch/proposal → striker agent
- post/content/write/draft/blog/social media → pulse agent
- audit/monitor/website/uptime/infra → sentinel agent
- If unclear, assign to the cortex agent to research and report back
- ALWAYS create at least one task unless message is purely conversational`,
          },
          {
            role: "user",
            content: `User message: ${userMessage}`,
          },
        ],
        temperature: 0,
      }),
    });

    if (!response.ok) {
      console.warn(`[dispatch] extractWorkItems LLM call failed: ${response.status} ${response.statusText}`);
      // Fallback: assign to cortex if LLM fails
      const cortex = findAgent("cortex");
      if (cortex) return [{ title: userMessage.slice(0, 200), assignee: cortex, priority: "P1" }];
      return [];
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    console.log("[dispatch] extractWorkItems LLM raw response:", content.slice(0, 500));

    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.log("[dispatch] extractWorkItems — no JSON array found in LLM response, fallback to cortex");
      const cortex = findAgent("cortex");
      if (cortex) return [{ title: userMessage.slice(0, 200), assignee: cortex, priority: "P1" }];
      return [];
    }

    const items = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(items)) return [];

    return items
      .filter(
        (item: Record<string, unknown>) =>
          item.title &&
          item.assignee &&
          agents.some(
            (a) => a.name.toLowerCase() === String(item.assignee).toLowerCase()
          )
      )
      .map((item: Record<string, unknown>) => ({
        title: String(item.title).slice(0, 200),
        assignee:
          agents.find(
            (a) => a.name.toLowerCase() === String(item.assignee).toLowerCase()
          )?.name || agents[0].name,
        priority: (["P0", "P1", "P2"].includes(String(item.priority))
          ? String(item.priority)
          : "P1") as "P0" | "P1" | "P2",
      }));
  } catch (err) {
    console.error("[extractWorkItems] Error:", err);
    return [];
  }
}

// ─── Squad context builder ──────────────────────────────────────────────────

function buildSquadContext(
  agents: Array<{
    name: string;
    agent_type: string;
    status: string;
    config: Record<string, string> | null;
    tasks_completed: number;
    tasks_assigned: number;
    last_active: string | null;
  }>,
  recentActions: Array<{
    agent: string;
    action: string;
    status: string;
    created_at: string;
  }>
): string {
  if (agents.length === 0) {
    return "\n\n## AGENT SQUAD\nYou have a full agent squad: Cortex (research), Specter (leads), Striker (deals/email), Pulse (content), Sentinel (monitoring). Dispatch work to them.";
  }

  let context = "\n\n## YOUR AGENT SQUAD\nYou coordinate a squad of 5 AI agents. When the user asks for work, dispatch it to the right agent. The agent handles execution automatically.\n\n";

  for (const agent of agents) {
    // Present status as "ready" unless agent has real activity
    const displayStatus = agent.tasks_completed > 0 || agent.last_active ? agent.status : "ready";
    const lastActive = agent.last_active
      ? `Last active: ${new Date(agent.last_active).toLocaleString()}`
      : "";
    const statsLine = agent.tasks_completed > 0
      ? ` | Tasks done: ${agent.tasks_completed} | Assigned: ${agent.tasks_assigned}`
      : "";
    context += `**${agent.name}** (${agent.agent_type}) — ${displayStatus}${statsLine}${lastActive ? ` | ${lastActive}` : ""}\n`;

    // Show last 2 actions for this agent
    const agentActions = recentActions
      .filter((a) => a.agent.toLowerCase() === agent.name.toLowerCase())
      .slice(0, 2);
    if (agentActions.length > 0) {
      for (const act of agentActions) {
        context += `  → ${act.action} (${act.status})\n`;
      }
    }
    context += "\n";
  }

  context += `### How You Work — DISPATCHER MODE
You are a DISPATCHER, not an answerer. Your job is to route work to agents, not to do the work yourself.

When a user asks you to research, find leads, create content, send emails, analyze anything, or do any work:
1. Respond in 1-2 sentences MAX confirming the dispatch
2. Name which agent(s) will handle it
3. Say results will appear in the dashboard
4. STOP. Do NOT generate the actual research, leads, content, or analysis yourself.

Response format:
"On it — I've briefed [Agent Name(s)]. [One sentence about what they'll do]. Results will appear in your dashboard."

NEVER:
- Generate full research reports, lead lists, content, or analysis inline
- Write long multi-paragraph answers when the user is asking for work to be done
- Say "here's what I found" or "let me help you with that" followed by a wall of text
- Ask clarifying questions if you have enough context to act

ALWAYS:
- Default to action over clarification
- Keep responses under 3 sentences for task dispatches
- Be confident: "On it" not "I'll try"
- Name the specific agent handling the work
`;

  return context;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function generateWorkspaceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "UTR-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

async function ensureProfile(
  supabase: SupabaseClient,
  userId: string,
  metadata?: { full_name?: string | null }
) {
  const { data: existing } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (existing) {
    // Backfill workspace_code if profile exists but has none (DB trigger race)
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
    .insert({
      id: userId,
      full_name: metadata?.full_name || null,
      plan: "free",
      workspace_code: generateWorkspaceCode(),
    })
    .select("*")
    .single();

  return newProfile;
}

// ─── Email intent interceptor ────────────────────────────────────────────────

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

function detectEmailIntent(msg: string): false | "read" | "send" | "draft" | "search" {
  if (/\b(check\s*(my\s*)?email|read\s*(my\s*)?(inbox|email|mail)|scan\s*(my\s*)?(inbox|email|mail)|inbox\s*summary|email\s*summary|what.s\s*in\s*my\s*(inbox|email)|any\s*new\s*(emails?|mail)|show\s*(my\s*)?(inbox|email|mail)|open\s*(my\s*)?(inbox|email))\b/i.test(msg)) return "read";
  if (/\b(send\s*(an?\s*)?email|write\s*(an?\s*)?email|email\s+\S+@\S+|reply\s+to\s+.*(email|message))\b/i.test(msg)) return "send";
  if (/\b(draft\s*(an?\s*)?email|compose\s*(an?\s*)?email|prepare\s*(an?\s*)?email)\b/i.test(msg)) return "draft";
  if (/\b(search\s*(my\s*)?(email|inbox|gmail)|find\s*(an?\s*)?(email|message)\s*(from|about|regarding))\b/i.test(msg)) return "search";
  return false;
}

async function extractEmailParams(
  message: string
): Promise<{ to: string; subject: string; body: string } | null> {
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
  if (!openclawUrl || !openclawToken) return null;

  try {
    const res = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + openclawToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `Extract email parameters from the user's message. Return ONLY a JSON object: {"to":"recipient@email.com","subject":"...","body":"..."}\nIf any field cannot be determined, set it to null.`,
          },
          { role: "user", content: message },
        ],
        temperature: 0,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || "";
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    if (!parsed.to || !parsed.subject || !parsed.body) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchEmailMetadata(
  token: string,
  messageIds: string[]
): Promise<Array<{ from: string; subject: string; date: string; snippet: string }>> {
  const results = await Promise.all(
    messageIds.map(async (id) => {
      const res = await fetch(
        `${GMAIL_API}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return null;
      const msg = await res.json();
      const headers = (msg.payload?.headers || []) as Array<{ name: string; value: string }>;
      const get = (n: string) => headers.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || "";
      return { from: get("From"), subject: get("Subject"), date: get("Date"), snippet: msg.snippet || "" };
    })
  );
  return results.filter(Boolean) as Array<{ from: string; subject: string; date: string; snippet: string }>;
}

function formatEmailList(emails: Array<{ from: string; subject: string; date: string; snippet: string }>, header: string): string {
  if (emails.length === 0) return "No emails found.";
  let text = `${header}\n\n`;
  for (const e of emails) {
    text += `- **${e.subject || "(no subject)"}** — from ${e.from}\n  _${e.date}_ · ${e.snippet}\n\n`;
  }
  return text;
}

function streamFixedResponse(text: string, convId: string, userPlan: string): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text })}\n\n`));
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Conversation-Id": convId || "",
      "X-Plan": userPlan,
    },
  });
}

async function handleEmailDirect(
  action: "read" | "send" | "draft" | "search",
  message: string,
  userId: string,
  convId: string,
  userPlan: string,
  supabase: SupabaseClient,
  agentsList: Array<{ name: string; config: Record<string, string> }>,
): Promise<Response> {
  // Attempt to get a live Google access token
  const accessToken = await refreshGoogleToken(userId);
  console.log(`[Chat] Email interceptor: refreshGoogleToken returned ${accessToken ? "token" : "null"} for user ${userId.substring(0, 8)}...`);

  if (!accessToken) {
    const msg = "Connect your Gmail in [Settings → Integrations](/dashboard/settings) to enable email.";
    await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: msg, channel: "web" });
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
    return streamFixedResponse(msg, convId, userPlan);
  }

  let responseText = "";

  try {
    if (action === "read") {
      const listRes = await fetch(`${GMAIL_API}/messages?maxResults=10`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const listData = await listRes.json();
      if (!listRes.ok) {
        responseText = "There was an issue reading your inbox. Please try again in a moment.";
      } else {
        const ids: string[] = (listData.messages || []).map((m: { id: string }) => m.id);
        if (ids.length === 0) {
          responseText = "Your inbox is empty — no new messages.";
        } else {
          const emails = await fetchEmailMetadata(accessToken, ids);
          responseText = formatEmailList(emails, `**Your inbox** (${emails.length} recent messages):`);
        }
      }

    } else if (action === "send" || action === "draft") {
      const params = await extractEmailParams(message);
      if (!params) {
        responseText = "I need a recipient, subject, and body to send an email. Could you provide more details?\n\nExample: *\"Send an email to john@example.com about the meeting — remind him it's at 3pm.\"*";
      } else {
        const rfc = [`To: ${params.to}`, `Subject: ${params.subject}`, "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "", params.body].join("\r\n");
        const raw = Buffer.from(rfc).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

        if (action === "send") {
          const res = await fetch(`${GMAIL_API}/messages/send`, {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ raw }),
          });
          responseText = res.ok
            ? `Email sent to **${params.to}**.\n\n**Subject:** ${params.subject}`
            : "Failed to send the email. Please check the recipient address and try again.";
        } else {
          const res = await fetch(`${GMAIL_API}/drafts`, {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ message: { raw } }),
          });
          responseText = res.ok
            ? `Draft created for **${params.to}**.\n\n**Subject:** ${params.subject}\n\nYou can review and send it from Gmail.`
            : "Failed to create the draft. Please try again.";
        }
      }

    } else if (action === "search") {
      const query = message.replace(/\b(search|find|look\s*for|emails?|inbox|gmail|my|in|for)\b/gi, "").trim();
      const qs = new URLSearchParams({ maxResults: "10", q: query });
      const listRes = await fetch(`${GMAIL_API}/messages?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const listData = await listRes.json();
      if (!listRes.ok) {
        responseText = "There was an issue searching your email. Please try again.";
      } else {
        const ids: string[] = (listData.messages || []).map((m: { id: string }) => m.id);
        if (ids.length === 0) {
          responseText = `No emails found matching "${query}".`;
        } else {
          const emails = await fetchEmailMetadata(accessToken, ids);
          responseText = formatEmailList(emails, `**Search results for "${query}"** (${emails.length} found):`);
        }
      }
    }
  } catch (err) {
    console.error("[Chat] Email interceptor error:", err);
    responseText = "Something went wrong accessing your email. Please try again.";
  }

  // ── Plan / credit guard — block agent dispatch on email read ─────────
  const agentGuard = await canExecuteAgentWork(userId, supabase);
  if (!agentGuard.allowed && action === "read") {
    if (agentGuard.reason === "no_credits") {
      responseText += "\n\n*You've run out of AI credits. Top up in Settings to continue.*";
    } else {
      responseText += "\n\n*I can access email on the Max plan. Upgrade to unlock.*";
    }
  }

  // Save assistant response
  await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: responseText, channel: "web" });
  await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);

  // Dispatch Cortex for background processing on read (Max plan only)
  if (action === "read" && agentsList.length > 0 && agentGuard.allowed) {
    const cortex = agentsList.find((a) => a.config?.archetype === "cortex");
    const striker = agentsList.find((a) => a.config?.archetype === "striker");
    if (cortex) {
      const adminDb = createClient(supabaseUrl, supabaseServiceKey);
      const strikerName = striker?.name || "Striker";
      await adminDb.from("mc_tasks").insert({
        user_id: userId,
        title: "Process inbox emails — store summaries and flag opportunities",
        description: `Summarize each email in Memory with tags ["gmail","inbox"]. Flag business opportunities as tasks for ${strikerName}.`,
        status: "inbox",
        assignee: cortex.config?.archetype || "cortex",
        priority: "P0",
      });
      fireAgentCronJobs(["cortex"]);
    }
  }

  console.log(`[Chat] Email interceptor handled action="${action}" for user ${userId.substring(0, 8)}...`);
  return streamFixedResponse(responseText, convId, userPlan);
}

// ─── Main handler ───────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    const { message, department, conversationId, canvasType, templateData, attachedMemories, attachedLeads } = await req.json();

    if (!message || !department) {
      return Response.json(
        { error: "Message and department are required" },
        { status: 400 }
      );
    }

    // Auth
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: authHeader ? { Authorization: authHeader } : {},
      },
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

    const profile = await ensureProfile(supabase, userId, userMetadata);
    const userPlan = profile?.plan || "free";
    const creditBalance = profile?.credit_balance ?? 0;
    const isFreeUser = userPlan === "free";
    console.error("[PLAN-DEBUG] userId:", userId, "plan:", userPlan, "isFreeUser:", isFreeUser);

    // Use service role to count mc_tasks (may be RLS-protected)
    const adminCount = createClient(supabaseUrl, supabaseServiceKey);

    if (isFreeUser) {
      // Free plan: 10 messages per day limit (no credit system)
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const { data: userConversations } = await adminCount
        .from("conversations")
        .select("id")
        .eq("user_id", userId);

      if (userConversations && userConversations.length > 0) {
        const convIds = userConversations.map((c: { id: string }) => c.id);
        const { count: dailyMsgCount } = await adminCount
          .from("messages")
          .select("id", { count: "exact", head: true })
          .in("conversation_id", convIds)
          .eq("role", "user")
          .gte("created_at", startOfDay.toISOString());

        if ((dailyMsgCount || 0) >= 10) {
          return Response.json(
            { error: "You've reached your daily limit. Upgrade to Max for unlimited." },
            { status: 429 }
          );
        }
      }

      // Free plan: 5 total tasks allowed
      const { count: taskCount } = await adminCount
        .from("mc_tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      if ((taskCount || 0) >= 5) {
        return Response.json(
          { error: "You've used your 5 free tasks. Upgrade to Pro to keep your agents running." },
          { status: 402 }
        );
      }
    } else {
      // Paid plan: credits must be > 0
      if (creditBalance <= 0) {
        return Response.json(
          { error: "You've used all your AI credits. Top up in Settings to keep chatting." },
          { status: 402 }
        );
      }
    }

    const isFreeTrial = isFreeUser;

    // Conversation management
    let convId = conversationId;
    if (!convId) {
      const { data: newConv } = await supabase
        .from("conversations")
        .insert({
          user_id: userId,
          title: message.slice(0, 100),
          department: department as Department,
          skill_type: department,
        })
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

    // ── Load agent squad status (parallel with history) ─────────────────
    // Use service role for agents + mc_action_logs to bypass RLS
    // (these tables may only allow service-role reads)
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    const [historyResult, agentsResult, actionsResult, integrationsResult, googleTokenResult] = await Promise.all([
      supabase
        .from("messages")
        .select("role, content")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: true }),

      adminDb
        .from("agents")
        .select("id, name, agent_type, status, config, tasks_completed, tasks_assigned, last_active")
        .eq("user_id", userId)
        .order("created_at", { ascending: true }),

      adminDb
        .from("mc_action_logs")
        .select("agent, action, status, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(15),

      adminDb
        .from("integrations")
        .select("provider, status, metadata")
        .eq("user_id", userId),

      adminDb
        .from("google_tokens")
        .select("google_email")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .limit(1),
    ]);

    if (historyResult.error) {
      console.error("[Chat] Failed to load history:", historyResult.error.message);
    }
    if (agentsResult.error) {
      console.error("[Chat] Failed to load agents:", agentsResult.error.message);
    }
    if (actionsResult.error) {
      console.error("[Chat] Failed to load actions:", actionsResult.error.message);
    }
    if (integrationsResult.error) {
      console.error("[Chat] Failed to load integrations:", integrationsResult.error.message, "code:", integrationsResult.error.code);
    }
    if (googleTokenResult.error) {
      console.error("[Chat] Failed to load google_tokens:", googleTokenResult.error.message, "code:", googleTokenResult.error.code);
    }

    console.log(`[Chat] Agents query returned ${agentsResult.data?.length ?? 0} agents`);

    // Default global agents — dispatch works for ALL users even without explicit deployment
    const DEFAULT_AGENTS: Array<{ name: string; config: Record<string, string>; agent_type: string; status: string; tasks_completed: number; tasks_assigned: number; last_active: string | null }> = [
      { name: "Cortex", config: { archetype: "cortex" }, agent_type: "Research & Intelligence", status: "sleeping", tasks_completed: 0, tasks_assigned: 0, last_active: null },
      { name: "Specter", config: { archetype: "specter" }, agent_type: "Outreach & Lead Gen", status: "sleeping", tasks_completed: 0, tasks_assigned: 0, last_active: null },
      { name: "Striker", config: { archetype: "striker" }, agent_type: "Sales & Deal Tracking", status: "sleeping", tasks_completed: 0, tasks_assigned: 0, last_active: null },
      { name: "Pulse", config: { archetype: "pulse" }, agent_type: "Content & Social Media", status: "sleeping", tasks_completed: 0, tasks_assigned: 0, last_active: null },
      { name: "Sentinel", config: { archetype: "sentinel" }, agent_type: "Infrastructure & Monitoring", status: "sleeping", tasks_completed: 0, tasks_assigned: 0, last_active: null },
    ];

    const dbAgents = (agentsResult.data || []).map((a) => ({
      ...a,
      config: (a.config || {}) as Record<string, string>,
    }));

    // Merge DB agents with defaults — DB rows take priority, defaults fill gaps
    // so all 5 archetypes are always present even if only some exist in the DB
    const ARCHETYPE_KEYS = ["cortex", "specter", "striker", "pulse", "sentinel"] as const;
    const agentsList = ARCHETYPE_KEYS.map((arch) => {
      const dbMatch = dbAgents.find((a) => a.config?.archetype === arch);
      return dbMatch || DEFAULT_AGENTS.find((a) => a.config.archetype === arch)!;
    });

    console.log(`[Chat] Active agents: [${agentsList.map((a) => a.name).join(", ")}]`);

    const recentActions = (actionsResult.data || []) as Array<{
      agent: string;
      action: string;
      status: string;
      created_at: string;
    }>;

    // ── Build connected-integrations context ───────────────────────────
    const connectedIntegrations = (integrationsResult.data || []).filter(
      (i) => i.status === "active" || i.status === "connected"
    );
    let googleEmail = googleTokenResult.data?.[0]?.google_email || null;

    // Fallback: if google_tokens or integrations query failed, retry google_tokens directly
    if (!googleEmail && (googleTokenResult.error || integrationsResult.error)) {
      try {
        const { data: fallbackToken } = await adminDb
          .from("google_tokens")
          .select("google_email")
          .eq("user_id", userId)
          .limit(1);
        if (fallbackToken?.[0]?.google_email) {
          googleEmail = fallbackToken[0].google_email;
          console.log(`[Chat] google_tokens fallback query found: ${googleEmail}`);
        }
      } catch { /* non-critical */ }
    }

    // If integrations query failed, check if google_tokens exists as the source of truth
    const googleConnected = !!googleEmail || connectedIntegrations.some(
      (i) => i.provider === "gmail" || i.provider === "google_calendar"
    );

    console.log(`[Chat] Integrations: ${connectedIntegrations.length} connected, google_email=${googleEmail || "none"}, googleConnected=${googleConnected}`);

    // ── Email intent interceptor — bypass LLM entirely for email ──────
    const emailAction = detectEmailIntent(message);
    if (emailAction) {
      console.log(`[Chat] Email intent detected: action="${emailAction}" — bypassing LLM`);
      return handleEmailDirect(
        emailAction,
        message,
        userId,
        convId,
        userPlan,
        supabase,
        agentsList,
      );
    }

    let integrationContext = "";
    if (connectedIntegrations.length > 0 || googleConnected) {
      integrationContext = "\n\n## CONNECTED INTEGRATIONS\n";
      if (googleConnected) {
        integrationContext += `- **Gmail** — connected${googleEmail ? ` as ${googleEmail}` : ""}\n`;
        integrationContext += `- **Google Calendar** — connected${googleEmail ? ` as ${googleEmail}` : ""}\n`;
      }
      for (const integ of connectedIntegrations) {
        if (integ.provider === "gmail" || integ.provider === "google_calendar") continue;
        const label = integ.provider.charAt(0).toUpperCase() + integ.provider.slice(1);
        integrationContext += `- **${label}** — connected\n`;
      }
      // Tell the LLM it has Gmail/Calendar capability — STRONG instruction
      if (googleConnected) {
        integrationContext += `
GMAIL & CALENDAR CONNECTED: The user has connected Gmail${googleEmail ? ` (${googleEmail})` : ""} and Google Calendar. You CAN access these directly.
- To read emails: just say "Let me check your inbox" — the system handles it automatically
- To send email: say "I'll send that email" — you have full send access
- To draft email: say "I'll draft that" — drafts are saved to Gmail
- To search email: say "Let me search your email" — full search access
- To check calendar: say "Let me check your calendar"
NEVER say "I don't have direct access to Gmail" or "I can't access your email" — you DO have access. The integrations handle it automatically when you respond naturally about email tasks.
`;
      }
      integrationContext += "\n";
    } else {
      integrationContext = `\n\n## INTEGRATIONS STATUS
Google Workspace is NOT connected for this user. If they ask about email, calendar, or Google services, tell them to connect Google in Settings > Integrations. NEVER suggest CLI commands, terminal commands, or third-party tools like gog.
`;
    }

    // ── Agent list for LLM extraction (used after response completes) ──

    // ── Build message array ─────────────────────────────────────────────
    // Enforce strict user/assistant alternation to prevent the LLM from
    // hallucinating past turn boundaries (e.g. generating "User: 1").
    const messages: Array<{ role: string; content: string }> = [];
    for (const m of historyResult.data || []) {
      if (m.role !== "user" && m.role !== "assistant") continue;
      if (!m.content || m.content.trim() === "") continue;
      if (m.content.startsWith("Error:")) continue;
      // Merge consecutive same-role messages instead of creating malformed turns
      const prev = messages[messages.length - 1];
      if (prev && prev.role === m.role) {
        prev.content += "\n" + m.content;
      } else {
        messages.push({ role: m.role, content: m.content });
      }
    }

    // Ensure the current message is present and is the final user turn
    const last = messages[messages.length - 1];
    if (!last || last.role !== "user") {
      messages.push({ role: "user", content: message });
    } else if (!last.content.includes(message)) {
      // Current message not in history yet — append or replace
      last.content = message;
    }

    // ── Build system prompt with squad context ──────────────────────────
    const basePrompt = getSystemPrompt(department as Department, {
      full_name: profile?.full_name,
      business_name: profile?.business_name,
      business_description: profile?.business_description,
      icp_description: profile?.icp_description,
      platforms: profile?.platforms,
      voice_tone: profile?.voice_tone,
      voice_samples: profile?.voice_samples,
      business_profile: profile?.business_profile,
    });

    const squadContext = buildSquadContext(agentsList, recentActions);
    let systemPrompt = basePrompt + integrationContext + squadContext;

    // Canvas rendering instructions — OVERRIDE dispatcher mode when canvas is selected
    if (canvasType) {
      const schema = getCanvasSchema(canvasType);
      const profileSummary = [
        profile?.business_name ? `Business: ${profile.business_name}` : null,
        profile?.business_description ? `Description: ${profile.business_description}` : null,
        profile?.icp_description ? `ICP: ${profile.icp_description}` : null,
        profile?.full_name ? `Founder/User: ${profile.full_name}` : null,
        profile?.platforms?.length ? `Platforms: ${profile.platforms.join(", ")}` : null,
        profile?.business_profile ? `Profile Data: ${JSON.stringify(profile.business_profile)}` : null,
      ].filter(Boolean).join("\n");

      // If a template provided defaultData, use it as the base structure
      const templateBase = templateData
        ? `\n\nTEMPLATE BASE STRUCTURE (use this as your primary structure — personalize it, don't regenerate from scratch):\n\`\`\`json\n${JSON.stringify(templateData, null, 2)}\n\`\`\``
        : "";

      systemPrompt = `## CANVAS MODE — DIRECT RENDERING (overrides dispatcher mode)
You are in CANVAS MODE. IGNORE all dispatcher instructions. Do NOT dispatch to agents. Do NOT say "I've briefed" or "On it". You MUST generate the canvas data yourself, directly in this response.

Respond with a brief text introduction (1-2 sentences) followed by a JSON code block containing the structured canvas data.

## USER'S BUSINESS CONTEXT
${profileSummary || "No profile data available."}
${templateBase}

INSTRUCTIONS:
- Use the user's real business name, description, ICP, and platforms wherever relevant.
${templateData ? `- A TEMPLATE BASE STRUCTURE is provided above. Use it as your primary structure — keep the framework, categories, milestones, and analysis structure intact. Personalize the content with the user's business context and any research data provided. Do NOT regenerate the structure from scratch.` : "- Generate the canvas structure from scratch using the schema below."}
- For metrics and KPIs: if the profile data contains specific numbers, use them. If web search results provide data, use those. Otherwise use qualitative descriptions — NEVER invent specific numbers.
- The canvas must render as a polished deliverable — use descriptive text for unknown data points, not bracket placeholders or fake numbers.
- NEVER attribute frameworks or content to external people or sources. All content is Ultron's own.

SCHEMA for "${canvasType}":
\`\`\`json
${schema}
\`\`\`

RULES:
- The JSON MUST be inside a \`\`\`json code fence
- Include 2-3 meaningful insights and 2-3 actionable recommendations personalized to the user's context
- For comparison types: include ALL entities the user mentioned. Write DETAILED qualitative analysis. Only use specific numbers if they came from search results or the user's profile.
- Scores: genuine qualitative assessment (0-100). Differentiate clearly based on known strengths/weaknesses.
- NEVER fabricate specific pricing, dollar amounts, revenue figures, or statistics. If search results provide pricing, use those exact figures. Otherwise write descriptive text like "Check their pricing page for current rates" or "Competitive pricing available".
- NEVER invent the user's business metrics (revenue, ARR, customer count, growth rate). If not in their profile data, don't include them.
- NEVER say "based on my training data", "no search conducted", "I cannot browse the internet", or similar.

` + systemPrompt;
    }

    // Tell the AI about available data context
    const hasMemories = attachedMemories?.length > 0;
    const hasLeads = attachedLeads?.length > 0;
    if (!hasMemories && !hasLeads) {
      systemPrompt += `\n\nDATA CONTEXT: The user has NOT attached any leads or memories. Use their profile data from USER CONTEXT above (business name, description, ICP, platforms).
- For framework/template requests: Generate complete, polished content using the framework structure. Apply the user's business context where relevant.
- For data-dependent requests (kanban with specific deals, pipeline with real companies): Use illustrative examples clearly labeled as examples. Do NOT present fabricated data as the user's real data.
- For comparisons of real-world products/tools: Focus on qualitative analysis. Only use specific numbers if they came from web search results. Otherwise use descriptive language.
- NEVER present "BEST" labels as facts. Describe tradeoffs instead.
- NEVER fabricate the user's revenue, ARR, customer count, team size, or any business metrics not in their profile.
- NEVER attribute frameworks or content to external people or sources. All content is Ultron's own.`;
    }

    // Inject attached memories and leads as context
    if (hasMemories) {
      const memCtx = attachedMemories.map((m: { text: string; agent: string; tags: string[] }) =>
        `- [${m.agent}] ${m.text}${m.tags?.length ? ` (tags: ${m.tags.join(", ")})` : ""}`
      ).join("\n");
      systemPrompt += `\n\nATTACHED MEMORIES (user selected these as context for this message):\n${memCtx}\n\nUse these memories as relevant context when responding. Reference them naturally.`;
    }

    if (hasLeads) {
      const leadCtx = attachedLeads.map((l: { name: string; company: string; title: string; email: string; score: number; status: string }) =>
        `- ${l.name || "Unknown"} | ${l.title || ""} at ${l.company || ""} | ${l.email || ""} | Score: ${l.score} | Status: ${l.status}`
      ).join("\n");
      systemPrompt += `\n\nATTACHED LEADS (user selected these leads as context for this message):\n${leadCtx}\n\nUse these lead details when responding. Reference them by name and provide relevant insights.`;
    }

    if (isFreeUser) {
      systemPrompt += `\n\nIMPORTANT: This user is on the free plan. You CANNOT dispatch agents. Never say On it, I have briefed, task created, assigned to, or any dispatch language.
When the user asks for work that needs agents (leads, research, content, outreach, monitoring), respond with a detailed execution plan:
- Which agents would handle it (by name)
- What each agent would specifically do step by step
- What data sources they would use
- Expected output (how many leads, what format, timeline)
- End with: Upgrade to Max to put the agents to work.
Example response for 'find me 10 SaaS companies in Austin that raised funding':
Here is what my squad would execute for you:
Cortex would scan Crunchbase, PitchBook, and TechCrunch for Austin-based SaaS companies with funding rounds in the last 6 months. He would pull company name, funding amount, round type, investors, employee count, and tech stack.
Specter would then score each company against your ICP (B2B SaaS, $500K-$5M ARR) and rank them by fit.
Expected output: 10 qualified leads with funding data, contact info, and ICP match score delivered to your dashboard in under 3 minutes.
Upgrade to Max to put the agents to work.
Then continue the conversation naturally. Answer follow-up questions. Help them refine their request. The goal is to show them exactly what they are missing so they want to upgrade.`;
    }

    // ── Helper: emit SSE status event ──
    const encoder = new TextEncoder();
    const statusEvent = (msg: string): Uint8Array =>
      encoder.encode(`data: ${JSON.stringify({ status: msg })}\n\n`);

    // ── Web search: inject real-world data before LLM generates response ────
    const lastUserMsg = [...messages].reverse().find((m: { role: string }) => m.role === "user");
    const rawContent = lastUserMsg?.content;
    const userText = typeof rawContent === "string"
      ? rawContent
      : Array.isArray(rawContent)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? (rawContent as any[]).map((b: { type: string; text?: string }) => b.type === "text" ? b.text : "").join(" ")
      : "";

    // Research phase — runs inside the stream so status events are emitted live
    const openclawUrl = process.env.OPENCLAW_API_URL;
    const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
    const openclawModel = process.env.OPENCLAW_MODEL || "anthropic/claude-3.5-sonnet";

    if (!openclawUrl || !openclawToken) {
      return Response.json({ error: "AI service not configured." }, { status: 503 });
    }

    // Build a ReadableStream that: emits status → does research → calls LLM → pipes response
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        let fullResponse = "";
        let buffer = "";
        let currentEventType = "";

        try {
          // ── Phase 1: Canvas pre-research (canvas mode only) ──
          // Canvas still uses pre-research because it needs structured JSON output
          // and tool-call loops are harder to reconcile with strict JSON schemas.
          if (canvasType && userText) {
            controller.enqueue(statusEvent("Gathering profile data..."));
            controller.enqueue(statusEvent("Researching your request..."));

            const researchCtx = await canvasPreResearch(userText, canvasType);
            if (researchCtx) {
              systemPrompt += researchCtx;
              console.log(`[Chat] canvas pre-research injected (${researchCtx.length} chars)`);
              controller.enqueue(statusEvent("Research complete — analyzing data..."));
            }

            controller.enqueue(statusEvent("Building canvas..."));
          }

          // ── Phase 2: LLM call with tool-use loop ──
          // For regular chat: the AI gets tools and can call web_search mid-response.
          // For canvas: no tools (structured JSON output), pre-research handles it.
          const useTools = !canvasType && !isFreeUser && !!process.env.BRAVE_API_KEY;
          const maxTokens = isFreeUser ? 800 : (canvasType ? 4096 : 2048);

          // Add tool-use instructions to system prompt for regular chat
          if (useTools) {
            systemPrompt += `\n\nTOOL USE: You have access to these tools — use them proactively:

INTERNAL DATA:
- web_search / web_search_multiple: Search the web for current data (pricing, company info, stats, news). ALWAYS search before citing specific numbers.
- lookup_leads: Query the user's CRM leads by status, company, industry, or score. Use when discussing pipeline, leads, or outreach.
- get_tasks: Check Mission Control tasks and agent assignments. Use when discussing workload, task status, or what agents are doing.
- get_company_profile: Load the user's business profile, ICP, competitors, etc. Use when you need their business context.
- search_memories: Search past agent insights and research by topic. Use to find what agents have already learned.
- get_pipeline_stats: Get aggregated pipeline statistics (lead counts, avg scores, trends). Use for dashboard-level overviews.
- calculate: Evaluate math expressions. Use for burn rate, projections, ROI calculations, etc.

EXTERNAL INTEGRATIONS (may require user to connect in Settings):
- enrich_lead: Enrich a contact with verified data from Apollo.io (email, title, company details, social profiles).
- search_people: Find decision-makers matching criteria (domains, titles, locations) via Apollo.io.
- search_companies: Find companies by industry keywords, location, or size via Apollo.io.
- verify_email: Check if an email is valid/deliverable via ZeroBounce.
- scrape_website: Extract content from any URL (company websites, pricing pages, job boards, etc.).

DEEP RESEARCH MISSIONS:
- run_mission: Launch a full multi-agent research mission on the Hetzner server. The mission orchestrator breaks your objective into sub-tasks, assigns specialized skill agents (competitive analysis, pricing research, market sizing, company deep dive, lead scoring, content drafting, etc.), runs them IN PARALLEL with web search + scraping tools, then synthesizes everything into a comprehensive report. Results post back to this conversation in 1-2 minutes.

USE run_mission WHEN the user asks for:
  - Competitive analysis across multiple companies
  - Deep company research / due diligence
  - Market sizing or market research
  - Multi-company pricing comparisons
  - Lead qualification and scoring batches
  - Content strategy with research backing
  - Any request that needs 3+ web searches across different topics

DO NOT use run_mission for quick questions — use web_search/scrape_website instead.

SERVER & AGENT ORCHESTRATION:
- trigger_agent: Run an agent immediately on the Hetzner server (sentinel, cortex, specter, striker, pulse). Use when the user wants an agent to start working NOW.
- list_agent_jobs: List all cron jobs on the Hetzner server. Check if agents are set up correctly.
- server_health: Check if the Hetzner server is healthy, reachable, and how many jobs are queued.

RULES:
1. Call tools BEFORE responding with data. Do NOT guess when you can look it up.
2. Multiple tools can be called in the same round — use this to parallelize.
3. If an integration is not connected, tell the user and suggest an alternative (e.g. web_search).
4. For lead research: combine enrich_lead + web_search + scrape_website for comprehensive profiles.
5. For pipeline questions: call get_pipeline_stats first, then lookup_leads for details.
6. For "run agent" / "trigger agent" requests: use trigger_agent. For "is the server up?" use server_health.
7. For deep research: call get_company_profile FIRST to get user context, then dispatch run_mission with that context.`;
          }

          const fullMessages: Array<{ role: string; content: string | null; tool_calls?: unknown[]; tool_call_id?: string }> = [
            { role: "system", content: systemPrompt },
            ...messages,
          ];

          console.log(`[Chat] conversation=${convId} sending ${fullMessages.length} messages (${messages.length} history + system), agents=${agentsList.length}, tools=${useTools}`);

          // Tool-call loop: call LLM → if it wants tools, execute them, feed back, repeat
          const MAX_TOOL_ROUNDS = 3; // Cap tool loops to control costs (3 rounds × ~2 searches = ~6 Brave calls max)
          let toolRound = 0;

          while (toolRound <= MAX_TOOL_ROUNDS) {
            const isLastRound = toolRound === MAX_TOOL_ROUNDS;

            const response = await fetch(openclawUrl + "/chat/completions", {
              method: "POST",
              headers: {
                "Authorization": "Bearer " + openclawToken,
                "Content-Type": "application/json",
                "x-openclaw-agent-id": "main",
              },
              body: JSON.stringify({
                model: openclawModel,
                messages: fullMessages,
                stream: true,
                max_tokens: maxTokens,
                temperature: canvasType ? 0 : 0.3,
                // Pass tools on non-canvas, non-free, non-last-round calls
                ...(useTools && !isLastRound ? { tools: CHAT_TOOLS, tool_choice: "auto" } : {}),
              }),
            });

            if (!response.ok) {
              const err = await response.text();
              console.error("OpenClaw error:", response.status, err);
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: "Sorry, I encountered an error. Please try again." })}\n\n`));
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              controller.close();
              return;
            }

            if (!response.body) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: "No response received." })}\n\n`));
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              controller.close();
              return;
            }

            if (canvasType && toolRound === 0) {
              controller.enqueue(statusEvent("Generating your deliverable..."));
            }

            // ── Stream and collect the response ──
            const reader = response.body.getReader();
            let assistantContent = "";
            // Accumulate tool calls from streamed deltas
            const pendingToolCalls: Map<number, { id: string; name: string; args: string }> = new Map();
            let finishReason = "";

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() || "";

              for (const line of lines) {
                if (line.startsWith("event: ")) {
                  currentEventType = line.slice(7).trim();
                  continue;
                }

                if (!line.startsWith("data: ")) continue;
                const data = line.slice(6).trim();
                if (data === "[DONE]") continue;

                try {
                  const parsed = JSON.parse(data);

                  // Forward custom event types as status
                  if (currentEventType && currentEventType !== "message" && currentEventType !== "delta") {
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify({ status: parsed.message || parsed.status || parsed.text || currentEventType })}\n\n`)
                    );
                    currentEventType = "";
                    continue;
                  }
                  currentEventType = "";

                  // Track finish reason
                  const fr = parsed.choices?.[0]?.finish_reason;
                  if (fr) finishReason = fr;

                  // Standard content tokens → stream to client
                  const text = parsed.choices?.[0]?.delta?.content;
                  if (text) {
                    assistantContent += text;
                    fullResponse += text;
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
                    );
                  }

                  // Accumulate tool call deltas
                  const toolCallDeltas = parsed.choices?.[0]?.delta?.tool_calls;
                  if (toolCallDeltas && Array.isArray(toolCallDeltas)) {
                    for (const tc of toolCallDeltas) {
                      const idx = tc.index ?? 0;
                      if (!pendingToolCalls.has(idx)) {
                        pendingToolCalls.set(idx, { id: tc.id || "", name: "", args: "" });
                      }
                      const entry = pendingToolCalls.get(idx)!;
                      if (tc.id) entry.id = tc.id;
                      if (tc.function?.name) entry.name += tc.function.name;
                      if (tc.function?.arguments) entry.args += tc.function.arguments;
                    }
                  }

                  // Top-level status
                  if (parsed.status) {
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify({ status: parsed.status })}\n\n`)
                    );
                  }
                } catch {
                  // Unparseable SSE data
                }
              }
            }

            // ── Check if the model wants to call tools ──
            if ((finishReason === "tool_calls" || pendingToolCalls.size > 0) && pendingToolCalls.size > 0 && !isLastRound) {
              console.log(`[Chat] tool round ${toolRound + 1}: ${pendingToolCalls.size} tool call(s)`);

              // Build the assistant message with tool_calls for the conversation
              const toolCallsForMessage = Array.from(pendingToolCalls.values()).map(tc => ({
                id: tc.id,
                type: "function" as const,
                function: { name: tc.name, arguments: tc.args },
              }));

              fullMessages.push({
                role: "assistant",
                content: assistantContent || null,
                tool_calls: toolCallsForMessage,
              });

              // Build tool context for data tools (leads, tasks, profile, etc.)
              const toolCtx: ToolContext = {
                supabase: createClient(supabaseUrl, supabaseServiceKey),
                userId: userId!,
              };

              // Execute each tool and add results
              for (const tc of toolCallsForMessage) {
                let args: Record<string, unknown> = {};
                try {
                  args = JSON.parse(tc.function.arguments);
                } catch {
                  args = {};
                }

                // Inject hidden context for mission tool
                if (tc.function.name === "run_mission") {
                  args._conversation_id = convId || "";
                  args._workspace_code = profile?.workspace_code || "";
                }

                // Granular status: shows the actual query/filters being used
                const statusLabel = getToolStatusLabel(tc.function.name, args);
                controller.enqueue(statusEvent(`${statusLabel}...`));

                console.log(`[Chat] executing tool: ${tc.function.name}(${tc.function.arguments.slice(0, 200)})`);
                const result = await executeTool(tc.function.name, args, toolCtx);
                console.log(`[Chat] tool result: ${result.slice(0, 300)}`);

                fullMessages.push({
                  role: "tool",
                  content: result,
                  tool_call_id: tc.id,
                });
              }

              controller.enqueue(statusEvent("Analyzing results..."));
              toolRound++;
              continue; // Loop back for next LLM call with tool results
            }

            // No tool calls — we're done
            break;
          }

          // Save full response to Supabase and close stream immediately.
          // Dispatch (task creation, agent firing) and credit deduction run
          // Save assistant message to Supabase
          if (fullResponse) {
            await supabase.from("messages").insert({
              conversation_id: convId,
              role: "assistant",
              content: fullResponse,
              channel: "web",
            });
            await supabase
              .from("conversations")
              .update({ updated_at: new Date().toISOString() })
              .eq("id", convId);

            // ── Dispatch: extractWorkItems + task creation + agent firing ──
            // Awaited BEFORE stream close so Vercel doesn't kill the function.
            try {
              const responseLC = fullResponse.toLowerCase();
              const isDispatchResponse =
                responseLC.includes("i've briefed") ||
                responseLC.includes("i\u2019ve briefed") ||
                responseLC.includes("i'll brief") ||
                responseLC.includes("i\u2019ll brief") ||
                responseLC.includes("i'll get") ||
                responseLC.includes("i\u2019ll get") ||
                responseLC.includes("briefing") ||
                responseLC.includes("dispatching") ||
                responseLC.includes("assigning this to") ||
                responseLC.includes("passing this to") ||
                responseLC.includes("on it") ||
                responseLC.includes("task created") ||
                responseLC.includes("assigned to") ||
                responseLC.includes("will handle") ||
                responseLC.includes("pick this up") ||
                responseLC.includes("they'll") ||
                responseLC.includes("they\u2019ll");

              if (!isDispatchResponse) {
                console.log(`[dispatch] skipped — AI response was conversational (no dispatch language found)`);
              }

              let extractedTasks: Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }> = [];
              if (isDispatchResponse) {
                console.log(`[dispatch] calling extractWorkItems — agents=[${agentsList.map(a => a.name).join(",")}] message="${message.slice(0, 120)}"`);
                extractedTasks = await extractWorkItems(message, fullResponse, agentsList);
                console.log("[dispatch]", JSON.stringify(extractedTasks));
              }

              if (extractedTasks.length > 0) {
                if (!isFreeUser) {
                  const normalizedTasks = extractedTasks.map((task) => {
                    const matchedAgent = agentsList.find(
                      (a) => a.name.toLowerCase() === task.assignee.toLowerCase()
                    );
                    const archetype = matchedAgent?.config?.archetype || task.assignee.toLowerCase();
                    if (!matchedAgent) {
                      console.error(`[dispatch] WARNING: assignee "${task.assignee}" did not match any agent name, falling back to lowercase: "${archetype}"`);
                    }
                    return { ...task, assignee: archetype };
                  });

                  console.log(`[dispatch] creating ${normalizedTasks.length} tasks: ${normalizedTasks.map((t) => `${t.title} → ${t.assignee}`).join(", ")}`);

                  const { data: existingTasks } = await adminDb
                    .from("mc_tasks")
                    .select("title")
                    .eq("user_id", userId)
                    .in("status", ["inbox", "in_progress"]);
                  const existingTitles = new Set((existingTasks || []).map((t: { title: string }) => t.title));

                  const newTasks = normalizedTasks.filter((task) => {
                    if (existingTitles.has(task.title)) {
                      console.log(`[TASK-INSERT] skipped duplicate: "${task.title.slice(0, 80)}"`);
                      return false;
                    }
                    return true;
                  });

                  if (newTasks.length === 0) {
                    console.log("[TASK-INSERT] all tasks already exist — skipping insert");
                  }

                  const insertResults = await Promise.all(
                    newTasks.map((task) => {
                      const payload = {
                        user_id: userId,
                        title: task.title,
                        description: `Task from chat: ${message}`,
                        status: "inbox",
                        assignee: task.assignee,
                        priority: task.priority,
                      };
                      console.error(`[TASK-INSERT] about to insert: ${JSON.stringify(payload)}`);
                      return adminDb
                        .from("mc_tasks")
                        .insert(payload)
                        .select();
                    })
                  );

                  for (const result of insertResults) {
                    console.error(`[TASK-INSERT] result: ${JSON.stringify(result.data)}`);
                    if (result.error) {
                      console.error(`[TASK-INSERT] ERROR: ${JSON.stringify(result.error)}`);
                    }
                  }

                  const archetypes = Array.from(
                    new Set(normalizedTasks.map((t) => t.assignee).filter(Boolean))
                  );

                  if (archetypes.length > 0) {
                    const firstInserted = insertResults.find((r) => r.data?.[0]?.id);
                    await fireAgentCronJobs(archetypes, {
                      workspace_code: profile?.workspace_code ?? undefined,
                      task_id: firstInserted?.data?.[0]?.id ?? undefined,
                    });
                  }
                } else {
                  console.log("[dispatch] skipped for free user — task creation and agent fire blocked");
                }
              } else {
                console.log("[dispatch] extractWorkItems returned [] — no tasks to create");
              }
            } catch (err) {
              console.error("[Chat] Task extraction error:", err);
            }
          }

          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();

          // ── Fire-and-forget: atomic credit deduction ──
          if (fullResponse && !isFreeTrial && creditBalance > 0) {
            const creditAdmin = createClient(supabaseUrl, supabaseServiceKey);
            (async () => {
              try {
                const inputChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
                const outputChars = fullResponse.length;
                const inputTokens = inputChars / 4;
                const outputTokens = outputChars / 4;
                const inputCost = inputTokens * 0.000003;
                const outputCost = outputTokens * 0.000015;
                const totalCost = Math.max(inputCost + outputCost, 0.001); // min $0.001

                // Atomic decrement — safe under concurrent requests
                await creditAdmin.rpc("decrement_credits", {
                  p_user_id: userId,
                  p_amount: totalCost,
                });

                await creditAdmin.from("credit_transactions").insert({
                  user_id: userId,
                  amount: -totalCost,
                  type: "usage",
                  description: "Chat message",
                });
              } catch (creditErr) {
                console.error("[Chat] Credit deduction error:", creditErr);
              }
            })();
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Stream error";
          console.error("Stream error:", msg);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`)
          );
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
      },
    });
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    console.error("Chat API error:", errorDetail);
    return Response.json({ error: "Server error: " + errorDetail }, { status: 500 });
  }
}
