import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Department, getSystemPrompt } from "@/lib/skills";
import { ARCHETYPES, fireAgentCronJobs } from "@/lib/cron-config";
import { refreshGoogleToken } from "@/lib/google";
import { canExecuteAgentWork } from "@/lib/plan-guard";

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
  } catch (err) {
    console.warn("[braveSearch] failed:", err);
    return [];
  }
}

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
  };
  const suffix = queryContext[canvasType] || "overview features details";

  // Extract entities using multiple strategies
  const entities = extractEntities(userMessage);

  if (entities.length === 0) {
    // Fallback: search the whole user message with canvas context
    const results = await braveSearch(`${userMessage} ${suffix}`, 8);
    if (results.length === 0) return "";
    return formatSearchResults("General research", results);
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

  if (sections.length === 0) return "";

  return `\n\nWEB RESEARCH RESULTS (searched before generating canvas — USE THIS DATA):\n${sections.join("\n")}

CRITICAL INSTRUCTIONS FOR USING SEARCH RESULTS:
- You MUST use the data from these search results as your primary source of truth.
- Extract specific numbers, pricing, features, and facts from the results above.
- If a search result mentions a specific price (e.g. "$20/mo"), USE that exact figure.
- If search results conflict, note the discrepancy and use the most recent/authoritative source.
- Do NOT fall back to your training data when search results provide the answer.
- For any data point not covered by search results, explicitly note it should be verified.`;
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

/**
 * Detect if a regular (non-canvas) chat message needs web search to answer well.
 * Returns true for questions about real companies, products, pricing, current events, etc.
 * Returns false for greetings, internal commands, and generic chat.
 */
function needsWebSearch(message: string): boolean {
  const msg = message.toLowerCase();

  // Skip: greetings, short messages, slash commands, agent dispatch language
  if (msg.length < 15) return false;
  if (msg.startsWith("/")) return false;
  if (/^(hi|hey|hello|thanks|ok|sure|yes|no|good|great)\b/i.test(msg)) return false;

  // Search: questions about companies, products, pricing, market data, current info
  if (/\b(pricing|price|cost|how much|plans?|tier|compare|vs\.?|versus|review|alternative|competitor)\b/i.test(msg)) return true;
  if (/\b(what is|who is|tell me about|research|look up|find out|latest|current|recent|news|update|trend)\b/i.test(msg)) return true;
  if (/\b(market|industry|benchmark|statistic|data|revenue|funding|valuation|ipo)\b/i.test(msg)) return true;

  // Search: contains what looks like a company/product name (capitalized proper noun)
  const hasProperNoun = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/.test(message);
  const hasQuestion = /\?/.test(msg) || /\b(what|how|why|when|where|which|who)\b/i.test(msg);
  if (hasProperNoun && hasQuestion) return true;

  return false;
}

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

  // ── Free plan guard — block agent dispatch on email read ─────────────
  const agentGuard = await canExecuteAgentWork(userId, supabase);
  if (!agentGuard.allowed && action === "read") {
    responseText += "\n\n*I can access email on the Max plan. Upgrade to unlock.*";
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
    const { message, department, conversationId, canvasType, attachedMemories, attachedLeads } = await req.json();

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
      const canvasSchemas: Record<string, string> = {
        comparison_table: '{"type":"comparison_table","data":{"entities":[{"name":"Option A","dimensions":[{"label":"Pricing","value":"Free tier + paid from ~$20/mo. Self-hosted option available.","score":75},{"label":"Features","value":"400+ workflow nodes, visual builder, code execution, self-hosted or cloud deployment, webhooks, REST API.","score":85},{"label":"Ease of Use","value":"Steeper learning curve for non-technical users. Powerful but requires setup. Strong community and docs.","score":60}]},{"name":"Option B","dimensions":[{"label":"Pricing","value":"Free tier (100 tasks/mo). Paid plans from ~$20/mo for 750 tasks. Enterprise pricing available.","score":70},{"label":"Features","value":"7,000+ app integrations, multi-step workflows, filters, formatters, webhooks, paths, scheduling.","score":90},{"label":"Ease of Use","value":"No-code interface, extensive templates, drag-and-drop builder. Easiest for non-technical users.","score":95}]}],"insights":["Option B leads in ecosystem breadth with 7,000+ integrations and no-code simplicity","Option A is best for developers who want self-hosting and code-level control","Pricing is comparable at entry level — verify current rates on their pricing pages"],"recommendations":["Start with Option B if your team is non-technical and needs fast time-to-value","Evaluate Option A if you need self-hosting for compliance reasons"]}}',
        kanban: '{"type":"kanban","data":{"columns":[{"title":"Lead","cards":[{"title":"Company A","subtitle":"$15K deal","tags":["SaaS","Enterprise"]}]},{"title":"Qualified","cards":[{"title":"Company B","subtitle":"$8K deal","tags":["SMB"]}]},{"title":"Proposal","cards":[]},{"title":"Closed","cards":[]}],"insights":["2 active deals in pipeline","No proposals pending — follow up needed"],"recommendations":["Move Company A to Proposal stage this week — they are your highest-value deal","Block 30 minutes today to draft the proposal for Company B"]}}',
        score_card: '{"type":"score_card","data":{"title":"Business Health Score","overallScore":78,"metrics":[{"label":"Revenue Growth","score":85,"detail":"15% MoM increase"},{"label":"Customer Retention","score":92,"detail":"8% churn rate"},{"label":"Lead Pipeline","score":65,"detail":"Below target by 20%"},{"label":"Team Velocity","score":70,"detail":"Sprint completion at 70%"}],"insights":["Revenue growth is strong","Lead pipeline needs attention — increase top-of-funnel activity"],"recommendations":["Double down on the channel driving your 15% MoM revenue growth","Launch a lead magnet campaign this quarter to fill the pipeline gap"]}}',
        content_calendar: '{"type":"content_calendar","data":{"week_start":"2026-03-23","days":[{"day":"Monday","date":"2026-03-23","items":[{"time":"09:00","title":"Industry Trends Thread","platform":"twitter","status":"scheduled","type":"thread"},{"time":"14:00","title":"Case Study Post","platform":"linkedin","status":"draft","type":"post"}]},{"day":"Tuesday","date":"2026-03-24","items":[{"time":"10:00","title":"Product Tips","platform":"twitter","status":"scheduled","type":"post"}]},{"day":"Wednesday","date":"2026-03-25","items":[{"time":"09:00","title":"Behind the Scenes","platform":"linkedin","status":"draft","type":"post"}]},{"day":"Thursday","date":"2026-03-26","items":[{"time":"11:00","title":"Customer Spotlight","platform":"twitter","status":"scheduled","type":"post"}]},{"day":"Friday","date":"2026-03-27","items":[{"time":"09:00","title":"Week in Review","platform":"linkedin","status":"draft","type":"post"}]}],"insights":["Balanced mix of LinkedIn and Twitter content","Consider adding Instagram for visual reach"],"recommendations":["Batch-create all 5 posts on Monday morning to free up your week","Repurpose your best-performing Twitter thread as a LinkedIn carousel"]}}',
        sequence: '{"type":"sequence","data":{"sequence_name":"Cold Outreach Sequence","steps":[{"step":1,"type":"email","subject":"Quick question about [pain point]","body":"Hi {first_name}, I noticed {company} is scaling fast...","delay_days":0,"notes":"Personalize with recent company news"},{"step":2,"type":"email","subject":"Re: Quick question","body":"Following up on my last note...","delay_days":3,"notes":"Add social proof"},{"step":3,"type":"email","subject":"Resource you might find useful","body":"I put together a quick analysis...","delay_days":5,"notes":"Attach value piece"}],"insights":["3-step sequence keeps it concise","Space emails 3-5 days apart for optimal open rates"],"recommendations":["Personalize Step 1 with a specific pain point from their LinkedIn activity","A/B test two subject lines on Step 2 to improve open rates"]}}',
        pricing_cards: '{"type":"pricing_cards","data":{"cards":[{"name":"Starter","price":"$29/mo","period":"month","features":["5 users","Basic analytics","Email support","1 integration"],"highlighted":false,"cta":"Start Free Trial"},{"name":"Pro","price":"$79/mo","period":"month","features":["25 users","Advanced analytics","Priority support","10 integrations","API access"],"highlighted":true,"cta":"Get Started"},{"name":"Enterprise","price":"Custom","period":"month","features":["Unlimited users","Custom analytics","Dedicated CSM","Unlimited integrations","SSO & SAML","SLA guarantee"],"highlighted":false,"cta":"Contact Sales"}],"insights":["Pro tier offers best value for growing teams","Enterprise includes compliance features for regulated industries"],"recommendations":["Lead with the Pro tier as your default recommendation for mid-market prospects","Add a monthly billing toggle to reduce friction on the Starter plan"]}}',
        chart: '{"type":"chart","data":{"type":"bar","title":"Monthly Revenue","data":[{"label":"Jan","value":42000},{"label":"Feb","value":48000},{"label":"Mar","value":55000},{"label":"Apr","value":51000},{"label":"May","value":63000},{"label":"Jun","value":71000}],"insights":["Revenue grew 69% from Jan to Jun","May-Jun spike suggests seasonal demand"],"recommendations":["Allocate extra ad spend in May to capitalize on seasonal demand","Investigate the April dip — check if churn or acquisition dropped"]}}',
        timeline: '{"type":"timeline","data":{"events":[{"date":"2026-03","title":"Planning Phase","description":"Define scope, assemble team, finalize requirements","color":"blue"},{"date":"2026-04","title":"Development Sprint","description":"Build core features and integrations","color":"emerald"},{"date":"2026-05","title":"Beta Launch","description":"Invite early adopters for feedback","color":"amber"},{"date":"2026-06","title":"Public Launch","description":"Full market release with marketing push","color":"emerald"}],"insights":["4-month timeline from planning to launch","Beta phase critical for gathering user feedback"],"recommendations":["Recruit 10-15 beta users from your existing waitlist by mid-April","Set a hard cutoff for feature scope by end of Planning Phase"]}}',
        funnel: '{"type":"funnel","data":{"stages":[{"label":"Website Visitors","value":10000,"conversion":100},{"label":"Sign Ups","value":1200,"conversion":12},{"label":"Activated","value":480,"conversion":40},{"label":"Paying Customers","value":144,"conversion":30}],"insights":["12% visitor-to-signup rate is above industry average","Activation rate of 40% — focus on onboarding improvements"],"recommendations":["Add an onboarding checklist to boost activation from 40% to 60%","Run a welcome email drip sequence targeting users who signed up but did not activate"]}}',
        matrix: '{"type":"matrix","data":{"title":"Feature Priority Matrix","x_axis":{"label":"Effort","low":"Low","high":"High"},"y_axis":{"label":"Impact","low":"Low","high":"High"},"quadrants":[{"position":"top-left","label":"Quick Wins","items":["Dark mode","Email templates","CSV export"]},{"position":"top-right","label":"Major Projects","items":["API v2","Mobile app"]},{"position":"bottom-left","label":"Fill-ins","items":["Tooltip improvements","Footer redesign"]},{"position":"bottom-right","label":"Avoid","items":["Custom font support"]}],"insights":["3 quick wins can ship this sprint","Mobile app is high-impact but needs dedicated resources"],"recommendations":["Ship dark mode and CSV export this sprint for quick user wins","Create a dedicated mobile app project brief before committing resources"]}}',
        checklist: '{"type":"checklist","data":{"title":"Launch Readiness Checklist","sections":[{"heading":"Marketing","items":[{"label":"Landing page live","status":"pass","note":"Deployed last week"},{"label":"Press kit prepared","status":"warn","note":"Missing screenshots"},{"label":"Email campaign scheduled","status":"fail","note":"Not started"}]},{"heading":"Engineering","items":[{"label":"Load testing complete","status":"pass","note":"Handles 10K concurrent"},{"label":"Monitoring alerts configured","status":"pass","note":"PagerDuty integrated"}]}],"insights":["Engineering is launch-ready","Marketing needs attention — email campaign is critical path"],"recommendations":["Assign the email campaign to a team member today — it is the launch blocker","Capture the missing screenshots this week so the press kit is ready"]}}',
        decision_tree: '{"type":"decision_tree","data":{"title":"Lead Qualification","root":{"question":"Budget > $10K?","yes":{"question":"Decision maker?","yes":{"question":"Timeline < 3 months?","yes":{"label":"Hot Lead — Priority follow-up"},"no":{"label":"Warm Lead — Nurture sequence"}},"no":{"label":"Champion — Ask for intro to DM"}},"no":{"label":"SMB Track — Self-serve offer"}},"insights":["Budget is the primary qualifier","Always identify the decision maker early"],"recommendations":["Add a budget question to your discovery call script to qualify faster","Create a self-serve demo for leads under $10K to reduce sales time"]}}',
        swot_grid: '{"type":"swot_grid","data":{"title":"SWOT Analysis","strengths":["Strong product-market fit","Low customer churn","Experienced engineering team"],"weaknesses":["Limited brand awareness","Small sales team","No mobile app yet"],"opportunities":["Expanding market demand","Competitor pricing increases","Partnership opportunities"],"threats":["New well-funded competitors","Regulatory changes","Economic downturn"],"insights":["Leverage product strength to offset brand awareness gap","Mobile app is both a weakness and an opportunity"],"recommendations":["Launch a customer advocacy program to turn low churn into brand awareness","Scope a mobile MVP focused on your top 3 use cases"]}}',
        radar_chart: '{"type":"radar_chart","data":{"title":"Competitive Assessment","entities":[{"name":"Your Product","color":"#DA4E24","axes":[{"label":"UX","value":85,"max":100},{"label":"Pricing","value":90,"max":100},{"label":"Features","value":75,"max":100},{"label":"Support","value":80,"max":100},{"label":"Integrations","value":70,"max":100}]},{"name":"Competitor A","color":"#60A5FA","axes":[{"label":"UX","value":70,"max":100},{"label":"Pricing","value":50,"max":100},{"label":"Features","value":85,"max":100},{"label":"Support","value":60,"max":100},{"label":"Integrations","value":90,"max":100}]},{"name":"Competitor B","color":"#A78BFA","axes":[{"label":"UX","value":60,"max":100},{"label":"Pricing","value":65,"max":100},{"label":"Features","value":70,"max":100},{"label":"Support","value":75,"max":100},{"label":"Integrations","value":55,"max":100}]}],"insights":["You lead on pricing and UX","Competitor A dominates integrations — consider partnerships","Your feature gap vs Competitor A is the biggest risk"],"recommendations":["Build 3-5 key integrations that your top customers are requesting","Double down on your UX advantage in marketing — it is your strongest differentiator"]}}',
        carousel: '{"type":"carousel","data":{"title":"[Topic] Guide","slides":[{"id":"slide-1","heading":"Title Slide","body":"Description","layout":"title","footnote":"Swipe →"},{"id":"slide-2","heading":"Point 1","body":"Detail","layout":"text"},{"id":"slide-3","heading":"Do vs Dont","layout":"do_dont","items":[{"label":"Good practice","type":"do"},{"label":"Bad practice","type":"dont"}]},{"id":"slide-4","heading":"Key Points","layout":"list","items":[{"label":"Point 1"},{"label":"Point 2"}]},{"id":"slide-5","heading":"CTA","body":"Call to action text","layout":"cta"}],"style":"dark","branding":{"name":"Brand","handle":"@handle"},"insights":["Carousels get 3x more engagement than static posts","Keep each slide to one core idea"],"recommendations":["Create this carousel for your LinkedIn audience this week","Test with a topic your ICP cares about most"]}}',
        metrics_dashboard: '{"type":"metrics_dashboard","data":{"title":"Dashboard Title","period":"Q1 2026","kpis":[{"label":"MRR","value":"€26,700","change":"+18% MoM","trend":"up","status":"good"},{"label":"Customers","value":"38","change":"+8","trend":"up","status":"good"}],"chart":{"type":"area","data":[{"name":"Jan","value":15000},{"name":"Feb","value":22000},{"name":"Mar","value":26700}]},"breakdown":[{"label":"Metric","value":"Status","percentage":65}],"insights":["MRR growing at 18% MoM","On track for target"],"recommendations":["Focus acquisition on your top-performing channel","Set up automated churn alerts for accounts below usage threshold"]}}',
        text_cards: '{"type":"text_cards","data":{"title":"Card Collection","cards":[{"id":"card-1","category":"Category","hook":"Main text","example":"Example usage","platform":"linkedin","color":"#6366F1"}],"insights":["Key observation about the content"],"recommendations":["Apply the top-performing hook format to your next LinkedIn post"]}}',
        data_table: '{"type":"data_table","data":{"title":"Table Title","columns":[{"key":"name","label":"Name","type":"text"},{"key":"value","label":"Value","type":"number"}],"rows":[{"name":"Row 1","value":100}],"totals":{"name":"Total","value":100},"insights":["Key data observation"],"recommendations":["Action item based on the numbers"]}}',
        structured_doc: '{"type":"structured_doc","data":{"title":"Document Title","subtitle":"Prepared by Ultron","sections":[{"heading":"Section 1","content":"Body text","items":["Item 1","Item 2"]}],"metadata":{"client":"Client Name","date":"March 2026"},"insights":["Key observation"],"recommendations":["Specific next step for the user"]}}',
        positioning_map: '{"type":"positioning_map","data":{"title":"Positioning Canvas","anchors":[{"dimension":"Target Audience","your_product":"Description","competitors":{"Competitor A":"Description"}}],"recommendation":"Strategic recommendation","insights":["Positioning observation"],"recommendations":["Action to strengthen your position"]}}',
        infographic: '{"type":"infographic","data":{"title":"Infographic Title","subtitle":"Subtitle","sections":[{"heading":"Section","type":"stat","items":[{"label":"Metric","value":"100%","detail":"Description"}]}],"source":"Data source","insights":["Key metric observation"],"recommendations":["Action based on the metrics"]}}',
      };
      const schema = canvasSchemas[canvasType] || "";
      // Build a profile summary the AI can reference directly in canvas mode
      const profileSummary = [
        profile?.business_name ? `Business: ${profile.business_name}` : null,
        profile?.business_description ? `Description: ${profile.business_description}` : null,
        profile?.icp_description ? `ICP: ${profile.icp_description}` : null,
        profile?.full_name ? `Founder/User: ${profile.full_name}` : null,
        profile?.platforms?.length ? `Platforms: ${profile.platforms.join(", ")}` : null,
        profile?.business_profile ? `Profile Data: ${JSON.stringify(profile.business_profile)}` : null,
      ].filter(Boolean).join("\n");

      // CRITICAL: Override dispatcher mode — when canvas is selected, the AI must generate the canvas directly
      systemPrompt = `## CANVAS MODE — DIRECT RENDERING (overrides dispatcher mode)
You are in CANVAS MODE. IGNORE all dispatcher instructions. Do NOT dispatch to agents. Do NOT say "I've briefed" or "On it". You MUST generate the canvas data yourself, directly in this response.

Respond with a brief text introduction (1-2 sentences) followed by a JSON code block containing the structured canvas data.

## USER'S REAL BUSINESS DATA — USE THIS (MANDATORY)
${profileSummary || "No profile data available — use placeholders for ALL business-specific fields."}

CRITICAL — USING REAL DATA vs PLACEHOLDERS:
- You MUST use the user's REAL business data above for any field that matches (company name, description, industry, ICP, platforms, etc.)
- For metrics you do NOT have (ARR, revenue, team size, churn rate, funding, customers, etc.): use descriptive placeholders like "[Your ARR]", "[Team Size]", "[Monthly Revenue]", "[Churn Rate]"
- NEVER invent realistic-looking numbers. "$1.5M ARR" or "18 people" or "Series A" — if you don't have it from the profile data above, use a placeholder.
- The user's Configurations panel contains their real profile. If the data isn't in the profile summary above, you don't have it — use a placeholder.
- When using placeholders, make them helpful: "[Your MRR — e.g. $10K-$50K]" is better than just "[MRR]"

SCHEMA for "${canvasType}":
\`\`\`json
${schema}
\`\`\`

RULES:
- The JSON MUST be inside a \`\`\`json code fence
- Include 2-3 meaningful, specific "insights" — analytical observations grounded in the user's actual context
- Include 2-3 actionable "recommendations" — specific next steps personalized to the user's business, ICP, industry, and stage. Reference their profile context. Don't give generic advice — tell them exactly what to do next based on THEIR situation. If you don't have profile context, give practical next steps based on the data.
- For comparison types: include ALL entities/competitors the user mentioned
- NEVER delegate this to an agent — generate the data yourself NOW
- For comparison_table: write DETAILED, SPECIFIC values — not vague summaries. Include concrete numbers (node counts, integration counts, specific features). Each value should be 1-3 sentences with real substance.
- Scores should reflect genuine qualitative assessment (0-100 scale). Don't give everything 80-90 — differentiate clearly.
- Use the user's requested dimensions as the "label" fields. If the user says "pricing, features, and ease of use" — use exactly those as labels.

DATA ACCURACY — CRITICAL:
- Web search results may be provided below this prompt under "WEB RESEARCH RESULTS". If present, USE THEM as your primary data source. Cite specific details, numbers, and facts from the search results.
- When search results are available, prioritize that data over your training knowledge. Include specific pricing, feature counts, and details found in the search results.
- NEVER fabricate specific pricing, dollar amounts, plan names, or statistics. If search results provide pricing, use those exact figures. If not available, say "Check [product].com/pricing for current rates".
- For structural/framework requests (SWOT, checklists, decision trees, timelines): generate real framework content with thoughtful analysis.
- DO NOT present opinions or subjective judgments as facts. Avoid "BEST" labels unless the user's own criteria clearly determine a winner. Instead describe tradeoffs.
- When you are genuinely knowledgeable about something (e.g. a product is known for ease of use), state it. But do not invent specifics you are unsure about.

BANNED PHRASES — NEVER USE:
- NEVER say "no search conducted", "no web search was performed", "I wasn't able to search", "based on my training data", "as of my knowledge cutoff", or any variation.
- NEVER apologize for not having real-time data. Just state what you know and note that pricing should be verified.
- NEVER say "I cannot browse the internet" or "I don't have web access".

` + systemPrompt;
    }

    // Tell the AI about available data context
    const hasMemories = attachedMemories?.length > 0;
    const hasLeads = attachedLeads?.length > 0;
    if (!hasMemories && !hasLeads) {
      systemPrompt += `\n\nCRITICAL — NO FAKE DATA: The user has NOT attached any leads or memories. You MUST NOT invent specific company names, people names, dollar amounts, revenue figures, percentages, or any fake metrics.

DATA YOU HAVE (use this): The user's business name, description, ICP, and platforms from the USER CONTEXT section above. USE these real details.
DATA YOU DON'T HAVE (use placeholders): Revenue, ARR, MRR, team size, customer count, funding stage, churn rate, growth rate, or any specific metrics. For these, ALWAYS use descriptive placeholders like "[Your ARR]", "[Team Size]", "[Monthly Revenue]".

Rules:
- For structural/framework requests (checklists, decision trees, templates, workflows): Generate the STRUCTURE with real framework content (e.g. real BANT criteria, real checklist categories) but leave metrics as descriptive placeholders.
- For data-dependent requests (kanban with deals, pipeline analysis, revenue reports): Generate the structure but use clearly generic placeholders like "[Company 1]", "[Lead Name]", "$[Amount]" and tell the user to attach their leads/memories for real data.
- For comparisons of real-world products/tools: Focus on qualitative analysis (positioning, strengths, target market, ecosystem). Do NOT fabricate specific pricing tiers or dollar amounts — pricing changes constantly. Say "check their pricing page" for specifics.
- NEVER write things like "Acme Corp - $15K potential" or "Monthly recurring revenue: $125K" — these look real but are completely fabricated and misleading.
- NEVER present "BEST" labels as facts. Describe tradeoffs instead.
- If the user asks for something that requires specific metrics (investor one-pager, financial projections), generate the structure and tell them to fill in their real numbers. Do NOT guess.`;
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

    // ── Web search: inject real-world data before LLM generates response ────
    const lastUserMsg = [...messages].reverse().find((m: { role: string }) => m.role === "user");
    const rawContent = lastUserMsg?.content;
    const userText = typeof rawContent === "string"
      ? rawContent
      : Array.isArray(rawContent)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? (rawContent as any[]).map((b: { type: string; text?: string }) => b.type === "text" ? b.text : "").join(" ")
      : "";

    if (canvasType && userText) {
      // Canvas mode: deep research for accurate data rendering
      const researchCtx = await canvasPreResearch(userText, canvasType);
      if (researchCtx) {
        systemPrompt += researchCtx;
        console.log(`[Chat] canvas pre-research injected (${researchCtx.length} chars)`);
      }
    } else if (!canvasType && userText && needsWebSearch(userText)) {
      // Regular chat: quick search when the message needs factual/current data
      const results = await braveSearch(userText, 5);
      if (results.length > 0) {
        const searchCtx = formatSearchResults("Web search", results);
        systemPrompt += `\n\nWEB SEARCH RESULTS (use these for accurate, current information):\n${searchCtx}\n\nUse these results to ground your response in real data. Do not fabricate information that contradicts these results.`;
        console.log(`[Chat] regular search injected (${searchCtx.length} chars)`);
      }
    }

    const fullMessages = [
      { role: "system", content: systemPrompt },
      ...messages,
    ];

    console.log(`[Chat] conversation=${convId} sending ${fullMessages.length} messages (${messages.length} history + system), agents=${agentsList.length}`);

    // Call OpenClaw with streaming
    const openclawUrl = process.env.OPENCLAW_API_URL;
    const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
    const openclawModel = process.env.OPENCLAW_MODEL || "anthropic/claude-3.5-sonnet";

    if (!openclawUrl || !openclawToken) {
      return Response.json({ error: "AI service not configured." }, { status: 503 });
    }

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
        max_tokens: isFreeUser ? 800 : (canvasType ? 4096 : 2048),
        // Canvas mode: temperature 0 forces the LLM to stick to search results
        // instead of hallucinating data. Regular chat uses default temperature.
        ...(canvasType ? { temperature: 0 } : {}),
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("OpenClaw error:", response.status, err);
      return Response.json(
        { error: "AI service error (" + response.status + "): " + err },
        { status: 502 }
      );
    }

    if (!response.body) {
      return Response.json({ error: "No response body" }, { status: 502 });
    }

    // Pipe OpenClaw SSE stream → transform to our format → send to frontend
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const reader = response.body.getReader();

    const stream = new ReadableStream({
      async start(controller) {
        let fullResponse = "";
        let buffer = "";
        let currentEventType = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              // Track SSE event types (e.g. "event: status")
              if (line.startsWith("event: ")) {
                currentEventType = line.slice(7).trim();
                console.log("[OpenClaw SSE] event type:", currentEventType);
                continue;
              }

              if (!line.startsWith("data: ")) continue;
              const data = line.slice(6).trim();
              if (data === "[DONE]") continue;

              // Log raw SSE data for debugging
              console.log("[OpenClaw SSE]", currentEventType || "message", "→", data.slice(0, 300));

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

                // Standard content tokens
                const text = parsed.choices?.[0]?.delta?.content;
                if (text) {
                  fullResponse += text;
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
                  );
                }

                // Tool calls → show as status updates
                const toolCalls = parsed.choices?.[0]?.delta?.tool_calls;
                if (toolCalls && Array.isArray(toolCalls)) {
                  for (const tc of toolCalls) {
                    const fnName = tc.function?.name;
                    if (fnName) {
                      console.log("[OpenClaw SSE] tool_call:", fnName);
                      controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify({ status: fnName })}\n\n`)
                      );
                    }
                  }
                }

                // Top-level status fields some APIs use
                if (parsed.status) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ status: parsed.status })}\n\n`)
                  );
                }
              } catch {
                // Log unparseable data for debugging
                console.log("[OpenClaw SSE] unparseable:", data.slice(0, 200));
              }
            }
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

          // ── Fire-and-forget: credit deduction only ──
          if (fullResponse && !isFreeTrial && creditBalance > 0) {
            (async () => {
              try {
                const inputChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
                const outputChars = fullResponse.length;
                const inputTokens = inputChars / 4;
                const outputTokens = outputChars / 4;
                const inputCost = inputTokens * 0.000003;
                const outputCost = outputTokens * 0.000015;
                const totalCost = Math.max(inputCost + outputCost, 0.001); // min $0.001

                const newBalance = Math.max(creditBalance - totalCost, 0);

                await supabase
                  .from("profiles")
                  .update({ credit_balance: newBalance })
                  .eq("id", userId);

                await supabase.from("credit_transactions").insert({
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
