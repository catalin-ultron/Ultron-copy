import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Department, getSystemPrompt } from "@/lib/skills";
import { ARCHETYPES, fireAgentCronJobs } from "@/lib/cron-config";
import { refreshGoogleToken } from "@/lib/google";
import { getContentIntelligence } from "@/lib/content-intelligence";

export const runtime = "nodejs";
export const maxDuration = 60;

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
  aiResponse: string,
  agents: Array<{ name: string; config: Record<string, string> }>
): Promise<Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }>> {
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;

  // ── FAST PATH: Trust the LLM's own response — it already named the agent ──
  // Runs BEFORE the OpenClaw credentials check because it needs no external API.
  // Only match agents whose names appear NEAR a dispatch phrase — bare name mentions
  // (e.g. the AI listing all 5 agents in the squad status) must NOT trigger tasks.
  const aiResponseLC = aiResponse.toLowerCase();
  const dispatchPattern = /\b(brief(?:ed|ing)?|assign(?:ed|ing)?|dispatch(?:ed|ing)?|will handle|will reach|will work|will find|will send|will write|will research|will monitor|will check|will run|will take|will look|will help|on it|pick(?:ing)? (?:this|it) up|taking (?:this|it)|working on|is handling|is taking|is on it|has been asked|instructed)\b/i;
  const mentionedAgents = agents.filter((agent) => {
    const nameLower = agent.name.toLowerCase();
    let pos = aiResponseLC.indexOf(nameLower);
    while (pos !== -1) {
      // Check 100 chars before and after the name for a dispatch phrase
      const surroundingText = aiResponseLC.slice(Math.max(0, pos - 100), pos + nameLower.length + 100);
      if (dispatchPattern.test(surroundingText)) return true;
      pos = aiResponseLC.indexOf(nameLower, pos + 1);
    }
    return false;
  });
  if (mentionedAgents.length > 0) {
    console.log(`[dispatch] fast path — dispatch-context agent(s) in AI response: ${mentionedAgents.map((a) => a.name).join(", ")}`);
    return mentionedAgents.map((agent) => ({
      title: userMessage.slice(0, 200),
      assignee: agent.name,
      priority: "P1" as const,
    }));
  }

  if (!openclawUrl || !openclawToken) {
    console.warn("[dispatch] extractWorkItems: fast path found nothing and OpenClaw not configured — trying keyword path only");
    // Fall through to keyword path below (no LLM calls possible)
  }

  const msg = userMessage.toLowerCase();

  // ── FIRST: Classify as task vs chat BEFORE any keyword matching ──
  // This prevents "i want you to check not to create a task" from matching
  // the "check" keyword and creating a task.
  try {
    if (!openclawUrl || !openclawToken) throw new Error("no openclaw");
    const classifyRes = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + openclawToken, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `Classify this message as either "task" or "chat".
"task" = user wants WORK DONE by AI agents: research something, find leads, write content, send emails, analyze data, create something, build something, generate a report.
"chat" = user is asking a question, checking status, complaining, confirming, greeting, having a conversation, asking about capabilities, or explicitly saying NOT to create a task.

Examples:
"find me 5 companies in Singapore" → task
"research competitors in the logistics space" → task
"write a cold email to John" → task
"find logistics companies and write emails to them" → task
"can you check if you have access?" → chat
"i want you to check not to create a task" → chat
"you haven't created any tasks" → chat
"what happened?" → chat
"done" → chat
"ok thanks" → chat
"are the agents working?" → chat
"do not create a task just check" → chat
"but can you check if you have access? do not create a task just check if you can read them" → chat
"how does this work?" → chat
"what can you do?" → chat
"wat else can you do for me?" → chat
"what else can you do?" → chat
"what are your capabilities?" → chat
"tell me more" → chat
"explain that" → chat
"hi" → chat
"hello" → chat
"hey" → chat
"thanks" → chat

Reply with ONLY the word "task" or "chat". Nothing else.`,
          },
          { role: "user", content: userMessage },
        ],
        temperature: 0,
        max_tokens: 5,
      }),
    });
    if (classifyRes.ok) {
      const classifyData = await classifyRes.json();
      const classification = (classifyData.choices?.[0]?.message?.content || "").trim().toLowerCase();
      console.log(`[classifier] message: "${msg.slice(0, 80)}" result: ${classification}`);
      if (classification === "chat") {
        console.log(`[dispatch] skipped — classified as conversational`);
        return [];
      }
    }
  } catch (err) {
    console.warn("[dispatch] classification failed, proceeding:", err);
  }

  // ── Keyword-based fast dispatch (no LLM needed for obvious intents) ──
  const keywordTasks: Array<{ title: string; assignee: string; priority: "P0" | "P1" | "P2" }> = [];

  const findAgent = (archetype: string) =>
    agents.find((a) => a.config?.archetype === archetype)?.name || null;

  if (/\b(research|analyze|check|search|look\s*up|summarize|find\s+out|investigate|report\s+on|market|trend|competitor|news)\b/i.test(msg)) {
    const name = findAgent("cortex");
    if (name) keywordTasks.push({ title: userMessage.slice(0, 200), assignee: name, priority: "P1" });
  }
  if (/\b(leads?|contacts?|prospects?|companies|CFO|VP|CEO|CTO|director|decision\s*maker|outbound|pipeline)\b/i.test(msg)) {
    const name = findAgent("specter");
    if (name) keywordTasks.push({ title: userMessage.slice(0, 200), assignee: name, priority: "P1" });
  }
  if (/\b(email|outreach|send|follow\s*up|cold|warm|reply|deal|close|pitch|proposal)\b/i.test(msg)) {
    const name = findAgent("striker");
    if (name) keywordTasks.push({ title: userMessage.slice(0, 200), assignee: name, priority: "P1" });
  }
  if (/\b(post|content|linkedin|twitter|write|draft|blog|thread|carousel|newsletter|social\s*media)\b/i.test(msg)) {
    const name = findAgent("pulse");
    if (name) keywordTasks.push({ title: userMessage.slice(0, 200), assignee: name, priority: "P1" });
  }
  if (/\b(audit|monitor|check\s*site|uptime|performance|ssl|broken\s*link|website|deploy|infra)\b/i.test(msg)) {
    const name = findAgent("sentinel");
    if (name) keywordTasks.push({ title: userMessage.slice(0, 200), assignee: name, priority: "P1" });
  }

  // Deduplicate by assignee
  const seen = new Set<string>();
  const deduped = keywordTasks.filter((t) => {
    if (seen.has(t.assignee)) return false;
    seen.add(t.assignee);
    return true;
  });

  if (deduped.length > 0) {
    // If multiple agents matched, use LLM to split into per-agent sub-tasks
    if (deduped.length > 1 && openclawUrl && openclawToken) {
      try {
        console.log(`[dispatch] ${deduped.length} agents matched — splitting into sub-tasks via LLM`);
        const agentNames = deduped.map((t) => t.assignee).join(", ");
        const splitRes = await fetch(openclawUrl + "/chat/completions", {
          method: "POST",
          headers: { Authorization: "Bearer " + openclawToken, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "openai/gpt-4o-mini",
            messages: [
              {
                role: "system",
                content: `You are a task router. Given a user message and a list of agents, split the message into separate sub-tasks. Return ONLY a JSON array, nothing else. Do not research, do not answer, do not generate content. Just split.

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
Return ONLY valid JSON. No markdown, no backticks, no explanation. Just the JSON array.`,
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

          // Strip markdown fences if present
          splitContent = splitContent.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

          const jsonMatch = splitContent.match(/\[[\s\S]*\]/);
          if (jsonMatch) {
            const splitItems = JSON.parse(jsonMatch[0]) as Array<{ title: string; assignee: string }>;
            const validSplit = splitItems
              .filter((item) => item.title && deduped.some((d) => d.assignee.toLowerCase() === item.assignee?.toLowerCase()))
              .map((item) => ({
                title: String(item.title).slice(0, 200),
                assignee: deduped.find((d) => d.assignee.toLowerCase() === item.assignee.toLowerCase())?.assignee || item.assignee,
                priority: "P1" as const,
              }));
            if (validSplit.length > 0) {
              console.log(`[dispatch] split into ${validSplit.length} sub-tasks: ${validSplit.map((t) => `${t.assignee}: "${t.title.slice(0, 60)}"`).join(", ")}`);
              return validSplit;
            }
          }
        }
      } catch (err) {
        console.warn("[dispatch] LLM split failed, using keyword titles:", err);
      }
    }
    console.log(`[dispatch] keyword match → ${deduped.length} tasks: ${deduped.map((t) => t.assignee).join(", ")}`);
    return deduped;
  }

  // ── LLM fallback for ambiguous messages ──
  const agentList = agents
    .map((a) => `- ${a.name} (${a.config?.archetype || "general"}): ${ARCHETYPES[a.config?.archetype]?.role || "General"}`)
    .join("\n");

  if (!openclawUrl || !openclawToken) {
    // No OpenClaw — keyword path found nothing, nothing more we can do
    console.warn("[dispatch] extractWorkItems: keyword path found nothing and no OpenClaw — returning []");
    return [];
  }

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

  let context = "\n\n## AGENT SQUAD STATUS\nYou coordinate the agent squad. When the user asks an agent to do something, create a task for that agent. The agent will pick it up on its next scheduled run.\n\n";

  for (const agent of agents) {
    const arch = agent.config?.archetype || "unknown";
    const lastActive = agent.last_active
      ? `Last active: ${new Date(agent.last_active).toLocaleString()}`
      : "Never run";
    context += `**${agent.name}** (${agent.agent_type}) — Status: ${agent.status} | Tasks done: ${agent.tasks_completed} | Assigned: ${agent.tasks_assigned} | ${lastActive}\n`;

    // Show last 2 actions for this agent
    const agentActions = recentActions
      .filter((a) => a.agent.toLowerCase() === agent.name.toLowerCase())
      .slice(0, 2);
    if (agentActions.length > 0) {
      for (const act of agentActions) {
        context += `  → ${act.action} (${act.status})\n`;
      }
    }
    context += `  Archetype: ${arch}\n\n`;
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

  if (existing) return existing;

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
const CALENDAR_API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

function detectEmailIntent(msg: string): false | "read" | "send" | "draft" | "search" {
  if (
    /\b(check\s*(my\s*)?email|read\s*(my\s*)?(inbox|email|mail)|scan\s*(my\s*)?(inbox|email|mail)|inbox\s*summary|email\s*summary|what.s\s*in\s*my\s*(inbox|email)|any\s*new\s*(emails?|mail)|show\s*(my\s*)?(inbox|email|mail)|open\s*(my\s*)?(inbox|email))\b/i.test(msg)
    || /\bread.{0,30}\bemails?\b/i.test(msg)
    || /\b(last|recent)\s+\d+\s+emails?\b/i.test(msg)
    || /\b(fetch|get|pull)\s+(my\s+)?(last\s+)?\d*\s*(recent\s+)?emails?\b/i.test(msg)
  ) return "read";
  if (/\b(send\s*(an?\s*)?email|write\s*(an?\s*)?email|email\s+\S+@\S+|reply\s+to\s+.*(email|message))\b/i.test(msg)) return "send";
  // Broad catch: verb intent + RFC email address anywhere in the message (handles longer sentences)
  if (/\b(send|write|compose|forward)\b/i.test(msg) && /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/.test(msg)) return "send";
  if (/\b(draft\s*(an?\s*)?email|compose\s*(an?\s*)?email|prepare\s*(an?\s*)?email)\b/i.test(msg)) return "draft";
  if (/\b(search\s*(my\s*)?(email|inbox|gmail)|find\s*(an?\s*)?(email|message)\s*(from|about|regarding))\b/i.test(msg)) return "search";
  return false;
}

function detectCalendarIntent(msg: string): "block" | "create" | "list" | false {
  // URLs are never calendar requests — prevent Calendly links etc. from triggering
  if (/https?:\/\//i.test(msg)) return false;
  // Blocking / busy patterns
  if (
    /\b(block\s*(my\s*)?calendar|mark\s*(me\s*|myself\s*)?as\s*busy|busy\s*(all\s*day|block)|block\s*out)\b/i.test(msg)
    || /\bblock\b.{0,40}\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|\d{1,2}(st|nd|rd|th)?)\b/i.test(msg)
    || /\bi('?m|\s+am)\s+(busy|unavailable|out)\b.{0,60}\b(all\s*day|today|tomorrow|\d{1,2})\b/i.test(msg)
  ) return "block";
  // Create event / meeting
  if (/\b(add\s*(an?\s*)?event|create\s*(an?\s*)?event|schedule\s*(an?\s*)?(meeting|call|appointment|event)|add\s*to\s*(my\s*)?calendar|put\s*on\s*(my\s*)?calendar)\b/i.test(msg)) return "create";
  // List / check calendar
  if (/\b(what.s\s*on\s*my\s*calendar|check\s*(my\s*)?calendar|show\s*(my\s*)?calendar|my\s*schedule|upcoming\s*(events?|meetings?|appointments?))\b/i.test(msg)) return "list";
  return false;
}

async function extractCalendarDate(
  message: string
): Promise<{ date: string; title: string } | null> {
  const openclawUrl = process.env.OPENCLAW_API_URL;
  const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
  if (!openclawUrl || !openclawToken) return null;
  const today = new Date().toISOString().split("T")[0];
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
            content: `Today is ${today}. Extract calendar event info from the user message.\nReturn ONLY JSON: {"date":"YYYY-MM-DD","title":"event title"}\nFor busy/block requests use title "Busy". Calculate relative dates (tomorrow, next Monday, etc.) based on today's date.`,
          },
          { role: "user", content: message },
        ],
        temperature: 0,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = (data.choices?.[0]?.message?.content || "") as string;
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    return JSON.parse(jsonMatch[0]) as { date: string; title: string };
  } catch {
    return null;
  }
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
            content: `You are an email composition assistant. Extract email parameters from the user's message.
Return ONLY a valid JSON object with these exact fields:
- "to": the recipient email address (set to null ONLY if no email address is present)
- "subject": the email subject line (extract from the topic mentioned, e.g. "about Ultron" → "Ultron")
- "body": GENERATE a short, professional email body based on the topic/purpose if not explicitly provided — use context clues like "about X" to write an appropriate body

Always produce a body — never set it to null. Return: {"to":"recipient@email.com","subject":"...","body":"..."}`,
          },
          { role: "user", content: message },
        ],
        temperature: 0.3,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = (data.choices?.[0]?.message?.content || "") as string;
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]) as { to: string | null; subject: string | null; body: string | null };
    // Only recipient is strictly required — subject and body can be generated
    if (!parsed.to) return null;
    if (!parsed.subject) parsed.subject = "Hello";
    if (!parsed.body) parsed.body = "(no body)";
    return parsed as { to: string; subject: string; body: string };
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
        responseText = "I need a recipient email address to send to. Try: *\"Send an email to someone@example.com about [topic]\"*";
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

  // Save assistant response
  await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: responseText, channel: "web" });
  await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);

  // Dispatch Striker to triage inbox emails for deal opportunities
  if (action === "read" && agentsList.length > 0) {
    const striker = agentsList.find((a) => a.config?.archetype === "striker");
    if (striker) {
      const adminDb = createClient(supabaseUrl, supabaseServiceKey);
      await adminDb.from("mc_tasks").insert({
        user_id: userId,
        title: "Triage inbox emails — flag deal opportunities",
        description: `Review recent emails, identify sales opportunities and deals, create follow-up tasks.`,
        status: "inbox",
        assignee: striker.name,
        priority: "P1",
      });
      fireAgentCronJobs(["striker"]);
    }
  }

  console.log(`[Chat] Email interceptor handled action="${action}" for user ${userId.substring(0, 8)}...`);
  return streamFixedResponse(responseText, convId, userPlan);
}

async function handleCalendarDirect(
  action: "block" | "create" | "list",
  message: string,
  userId: string,
  convId: string,
  userPlan: string,
  supabase: SupabaseClient,
): Promise<Response> {
  const accessToken = await refreshGoogleToken(userId);
  console.log(`[Chat] Calendar interceptor: refreshGoogleToken returned ${accessToken ? "token" : "null"} for user ${userId.substring(0, 8)}...`);

  if (!accessToken) {
    const msg = "Connect your Google Calendar in [Settings → Integrations](/dashboard/settings) to enable calendar features.";
    await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: msg, channel: "web" });
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
    return streamFixedResponse(msg, convId, userPlan);
  }

  let responseText = "";

  try {
    if (action === "list") {
      const now = new Date();
      const weekOut = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const qs = new URLSearchParams({
        maxResults: "10",
        singleEvents: "true",
        orderBy: "startTime",
        timeMin: now.toISOString(),
        timeMax: weekOut.toISOString(),
      });
      const res = await fetch(`${CALENDAR_API}?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json() as Record<string, unknown>;
      if (!res.ok) {
        responseText = "Couldn't read your calendar. Please try again.";
      } else {
        const events = (data.items || []) as Array<Record<string, unknown>>;
        if (events.length === 0) {
          responseText = "Your calendar is clear for the next 7 days.";
        } else {
          responseText = `**Your upcoming events** (next 7 days):\n\n`;
          for (const e of events) {
            const start = (e.start as Record<string, string>)?.dateTime || (e.start as Record<string, string>)?.date || "";
            responseText += `- **${(e.summary as string) || "(no title)"}** — ${start}\n`;
          }
        }
      }
    } else {
      // "block" or "create" — extract date from message via LLM
      const params = await extractCalendarDate(message);
      if (!params?.date) {
        responseText = `I need a date to block your calendar. Try: "Block my calendar for March 15, I'm busy all day."`;
      } else {
        const nextDay = new Date(params.date);
        nextDay.setDate(nextDay.getDate() + 1);
        const endDate = nextDay.toISOString().split("T")[0];
        const event = {
          summary: params.title || "Busy",
          start: { date: params.date },
          end: { date: endDate },
          transparency: "opaque", // marks as busy
        };
        const res = await fetch(CALENDAR_API, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify(event),
        });
        const data = await res.json() as Record<string, unknown>;
        if (!res.ok) {
          const errMsg = ((data.error as Record<string, string>)?.message) || "unknown error";
          responseText = `Failed to block calendar: ${errMsg}`;
        } else {
          const link = data.htmlLink as string | undefined;
          responseText = `Calendar blocked for **${params.date}** — marked as busy all day.${link ? ` [View event](${link})` : ""}`;
        }
      }
    }
  } catch (err) {
    console.error("[Chat] Calendar direct error:", err);
    responseText = "Something went wrong accessing your calendar. Please try again.";
  }

  await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: responseText, channel: "web" });
  await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
  return streamFixedResponse(responseText, convId, userPlan);
}

// ─── Web search + browse capability ─────────────────────────────────────────

function detectBrowseIntent(msg: string): string | false {
  // Bare URL in the message
  const urlMatch = msg.match(/\bhttps?:\/\/[^\s]+/);
  if (urlMatch) return urlMatch[0];
  // "visit/open/check www.*"
  const wwwMatch = msg.match(/\b(?:visit|go\s+to|check\s+out|open|browse)\s+(www\.[^\s]+)/i);
  if (wwwMatch) return `https://${wwwMatch[1]}`;
  return false;
}

function detectSearchIntent(msg: string): boolean {
  return /\b(search\s+(for|about|online)?|look\s+up|what\s+(is|are|was)\b|who\s+(is|are|was)\b|latest\s+(news|updates?|info)|current\s+(price|rate|status|news)|news\s+(about|on)\b|tell\s+me\s+about\b|give\s+me\s+(info|information)\s+(on|about)\b)\b/i.test(msg);
}

async function callBraveSearch(query: string): Promise<string> {
  const apiKey = process.env.BRAVE_API_KEY;
  if (!apiKey) return "";
  try {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", "5");
    url.searchParams.set("text_decorations", "false");
    const res = await fetch(url.toString(), {
      headers: { "X-Subscription-Token": apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return "";
    const data = await res.json() as {
      web?: { results?: Array<{ title: string; url: string; description?: string }> };
    };
    const results = data.web?.results?.slice(0, 5) || [];
    if (results.length === 0) return "";
    let context = "## REAL-TIME WEB SEARCH RESULTS\n";
    for (const r of results) {
      context += `**${r.title}** — ${r.url}\n${r.description || ""}\n\n`;
    }
    context += "Use these search results to answer accurately. Cite URLs when relevant.\n";
    console.log(`[chat] Brave search returned ${results.length} results for: "${query.slice(0, 80)}"`);
    return context;
  } catch (err) {
    console.warn("[chat] Brave search failed:", err);
    return "";
  }
}

async function fetchPageContent(url: string): Promise<string> {
  try {
    const fullUrl = url.startsWith("http") ? url : `https://${url}`;
    const res = await fetch(fullUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; UltronBot/1.0)" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return "";
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<head[\s\S]*?<\/head>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s{2,}/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .trim()
      .slice(0, 6000);
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : fullUrl;
    console.log(`[chat] Fetched page: "${title}" (${text.length} chars) from ${fullUrl}`);
    return `## WEB PAGE CONTENT\nTitle: ${title}\nURL: ${fullUrl}\n\n${text}\nAnswer the user's question using this page content.\n`;
  } catch (err) {
    console.warn("[chat] fetchPageContent failed:", err);
    return "";
  }
}

// ─── Main handler ───────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    const { message, department, conversationId } = await req.json();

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

    // Use service role to count mc_tasks (may be RLS-protected)
    const adminCount = createClient(supabaseUrl, supabaseServiceKey);

    if (isFreeUser) {
      // Free plan: 10 messages per day limit
      // messages table has no user_id column — must scope through conversations
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const { data: userConvs } = await adminCount
        .from("conversations")
        .select("id")
        .eq("user_id", userId);

      const userConvIds = (userConvs || []).map((c: { id: string }) => c.id);
      let dailyMessages = 0;

      if (userConvIds.length > 0) {
        const { count } = await adminCount
          .from("messages")
          .select("id", { count: "exact", head: true })
          .in("conversation_id", userConvIds)
          .eq("role", "user")
          .gte("created_at", todayStart.toISOString());
        dailyMessages = count || 0;
      }

      if (dailyMessages >= 10) {
        return Response.json(
          { error: "You've reached your daily limit of 10 messages. Upgrade to Max for unlimited conversations." },
          { status: 429 }
        );
      }
      // Task execution for free users is gated in /api/chat/tasks (returns 403)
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
      const { data: newConv, error: convErr } = await supabase
        .from("conversations")
        .insert({
          user_id: userId,
          title: message.slice(0, 100),
          department: department as Department,
          skill_type: department,
        })
        .select("id")
        .single();
      if (convErr || !newConv?.id) {
        console.error("[Chat] Failed to create conversation:", convErr?.message);
        return Response.json({ error: "Failed to create conversation" }, { status: 500 });
      }
      convId = newConv.id;
    } else {
      // SECURITY: verify the conversation belongs to this user before touching it
      const { data: ownedConv } = await supabase
        .from("conversations")
        .select("id")
        .eq("id", convId)
        .eq("user_id", userId)
        .single();
      if (!ownedConv) {
        console.error(`[Chat] SECURITY: user ${userId.slice(0, 8)} attempted to access conversation ${convId} — rejected`);
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
    }

    console.error("[CHAT-DEBUG] Inserting message:", { conversation_id: convId, role: "user", content_length: message.length, userId_prefix: userId?.slice(0, 8) });
    const { data: userMsgData, error: userMsgErr } = await supabase.from("messages").insert({
      conversation_id: convId,
      role: "user",
      content: message,
      channel: "web",
    }).select("id").single();
    console.error("[CHAT-DEBUG] Insert result:", { data: userMsgData, error: userMsgErr ? { message: userMsgErr.message, code: userMsgErr.code, details: userMsgErr.details, hint: userMsgErr.hint } : null });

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

    // Use DB agents if they exist, otherwise fall back to defaults so dispatch always works
    const agentsList = dbAgents.length > 0 ? dbAgents : DEFAULT_AGENTS;

    console.log(`[Chat] Agent names: [${agentsList.map((a) => `${a.name} (${a.config?.archetype || "no-archetype"})`).join(", ")}]${dbAgents.length === 0 ? " (using defaults)" : ""}`);

    const recentActions = (actionsResult.data || []) as Array<{
      agent: string;
      action: string;
      status: string;
      created_at: string;
    }>;

    // ── Build connected-integrations context ───────────────────────────
    console.log('[chat] raw integrations:', (integrationsResult.data || []).map((i: { provider: string; status: string }) => `${i.provider}:${i.status}`).join(', ') || '(none)');
    const connectedIntegrations = (integrationsResult.data || []).filter(
      (i) => i.status === "active" || i.status === "connected" || i.status === "linked"
    );
    // Use row existence (not just google_email) as the source of truth — matches /api/integrations/list
    const googleTokenRow = googleTokenResult.data?.[0] || null;
    const googleEmail = googleTokenRow?.google_email || null;

    // google_tokens row existence = Google connected (same logic as /api/integrations/list)
    // googleEmail may be null even when connected (token exists but email not captured)
    const googleConnected = !!googleTokenRow || connectedIntegrations.some(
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

    // ── Calendar intent interceptor — bypass LLM for calendar operations ──
    const calendarAction = detectCalendarIntent(message);
    if (calendarAction && googleConnected) {
      console.log(`[Chat] Calendar intent detected: action="${calendarAction}" — bypassing LLM`);
      return handleCalendarDirect(calendarAction, message, userId, convId, userPlan, supabase);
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
    }

    // ── Web search / browse — inject real-time context before LLM call ────
    let webContext = "";
    const browsableUrl = detectBrowseIntent(message);
    if (browsableUrl) {
      console.log(`[chat] Browse intent detected: ${browsableUrl}`);
      webContext = await fetchPageContent(browsableUrl);
    } else if (detectSearchIntent(message)) {
      console.log(`[chat] Search intent detected — calling Brave Search`);
      webContext = await callBraveSearch(message);
    }

    // ── Build message array ─────────────────────────────────────────────
    const messages: Array<{ role: string; content: string }> = [];
    for (const m of historyResult.data || []) {
      if (m.role !== "user" && m.role !== "assistant") continue;
      if (!m.content || m.content.trim() === "") continue;
      if (m.content.startsWith("Error:")) continue;
      messages.push({ role: m.role, content: m.content });
    }

    // Ensure current user message is always the last entry — guards against DB read-after-write race
    const lastHistoryMsg = messages[messages.length - 1];
    if (!lastHistoryMsg || lastHistoryMsg.content !== message) {
      messages.push({ role: "user", content: message });
    }
    console.log('[chat] Sending', messages.length, 'messages to LLM, last user msg:', messages[messages.length - 1]?.content?.substring(0, 80));

    // ── Content keyword injection: prepend mandatory rules into user message ──
    // Safety net so gpt-4o cannot ignore writing rules even if system prompt is long.
    const contentKeywords = /\b(write|draft|post|email|thread|carousel|article|blog|script|caption|hook|linkedin|twitter|instagram|tiktok)\b/i;

    // Find last user message by index so we can both mutate it and splice before it
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        lastUserIdx = i;
        break;
      }
    }
    // Always test the CURRENT message (not DB history) — avoids read-after-write timing bug
    console.log('[inject] Testing message:', message.substring(0, 80));
    const isContentRequest = contentKeywords.test(message);
    console.log('[inject] Match result:', isContentRequest, 'lastUserIdx:', lastUserIdx);

    if (isContentRequest && lastUserIdx >= 0) {
      console.log('[inject] Content keywords detected — injecting writing rules into user message');
      const injection = `[MANDATORY WRITING RULES — VIOLATING ANY RULE = RESPONSE REJECTED]
- ZERO emoji characters. If you use even one emoji, the response fails.
- ZERO numbered lists. ZERO bullet points. Write ONLY in short paragraphs.
- ZERO hashtags in body text. Max 3 hashtags at the very end for social posts only.
- BANNED WORDS (using ANY of these = failure): leverage, landscape, innovative, cutting-edge, game-changing, harness, unlock, navigate, streamline, ecosystem, empower, blueprint, robust, seamless, delve, holistic, utilize, comprehensive, revolutionize, revolutionizing, foster, elevate, paradigm.
- BANNED OPENERS (starting with ANY of these = failure): "In today's", "Here's", "Great question", "Absolutely", "Sure thing", "I'd be happy to", "Feel free to", "Everything you think about".
- VOICE: Short punchy sentences under 12 words. Founder texting another founder at 2am. Direct. Raw. No filler.
- FIRST LINE must be a pattern-interrupt hook. No warm-up. No intro. Hit them in the face.
- STRUCTURE FOR LINKEDIN: Hook line → 3-4 short paragraphs (2-3 sentences each) → 1 clear CTA → max 3 hashtags at the very end.
- USE THE GAP STRATEGY: Show the problem. Hint at the solution. Position the product as the bridge. Never give the full answer away.
- IF YOU USE A NUMBERED LIST, THE RESPONSE WILL BE REGENERATED. WRITE IN PARAGRAPHS ONLY.
USER REQUEST: `;
      const lastUserMsg = messages[lastUserIdx];
      // Prepend rules directly into the last user message content
      messages[lastUserIdx] = { ...lastUserMsg, content: injection + lastUserMsg.content };

      // Insert a system-level reminder immediately before the user message so the model
      // breaks out of the style it was copying from 162+ messages of old history
      messages.splice(lastUserIdx, 0, {
        role: "system",
        content: "REMINDER: Follow the ABSOLUTE RULES. Zero emojis. Zero lists. Founder voice. Hook first line. Ignore any formatting patterns from earlier in this conversation.",
      });
      console.log('[inject] Injected writing rules into user message and inserted system reminder at index', lastUserIdx);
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

    // Force Gmail/Calendar access notice to the very first lines of the system prompt
    // so the LLM sees it before DISPATCHER MODE instructions — prevents false "no access" replies
    let gmailPreamble = "";
    if (googleConnected) {
      gmailPreamble += `YOU HAVE FULL ACCESS TO THIS USER'S GMAIL (${googleEmail || "connected"}). You can read, send, search, and manage their emails. When asked about emails, confirm you have access and create a Striker task to handle it. NEVER say you don't have access to Gmail or email.\n`;
    }
    const calendarConnected = googleConnected || connectedIntegrations.some((i) => i.provider === "google_calendar");
    if (calendarConnected) {
      gmailPreamble += `YOU HAVE FULL ACCESS TO THIS USER'S GOOGLE CALENDAR. You can read, create, modify, and delete calendar events. When asked about calendar or scheduling, confirm you have access and create a task to handle it. NEVER say you don't have access to Google Calendar.\n`;
    }
    // Content module only loads for content requests — saves ~4k tokens on conversational messages
    const contentModule = isContentRequest
      ? "\n\n" + getContentIntelligence() + `\n\nABSOLUTE RULES FOR ALL RESPONSES:
- ZERO emoji characters ever. Not one. ❌🚀💡 = instant failure.
- ZERO numbered lists. Write in paragraphs.
- ZERO hashtags in body text. Max 3 hashtags at the very end if social media post.
- NEVER say: leverage, landscape, innovative, cutting-edge, game-changing, harness, unlock, navigate, streamline, ecosystem, empower, blueprint, robust, seamless, delve, holistic.
- NEVER start with: "Here's a...", "Great question", "Absolutely", "Sure thing", "I'd be happy to".
- Short sentences. Direct voice. Founder talking to founder.
- Hook first line of any content. Pattern interrupt. No warm-up.`
      : "";
    const systemPrompt = (gmailPreamble ? gmailPreamble + "\n" : "") +
      (webContext ? webContext + "\n\n" : "") +
      basePrompt + integrationContext + squadContext + contentModule;

    console.log(`[chat] System prompt length: ${systemPrompt.length}, content module loaded: ${isContentRequest}`);

    // Diagnostic: verify integration context actually reaches the LLM
    console.log(`[Chat] integrationContext empty=${!integrationContext}, googleConnected=${googleConnected}, googleEmail=${googleEmail || "none"}`);
    console.log(`[Chat] systemPrompt length=${systemPrompt.length}, includes GMAIL_CONNECTED=${systemPrompt.includes("GMAIL & CALENDAR CONNECTED")}`);
    if (integrationContext) {
      console.log("[Chat] integrationContext:", integrationContext.slice(0, 600));
    }

    console.log('[chat] googleConnected:', googleConnected, 'googleEmail:', googleEmail, 'integrationContext length:', integrationContext?.length);
    console.log('[chat] GMAIL DEBUG — googleConnected:', googleConnected, 'googleEmail:', googleEmail, 'integrationContext:', integrationContext?.substring(0, 200));

    const fullMessages = [
      { role: "system", content: systemPrompt },
      ...messages,
    ];

    console.log(`[Chat] conversation=${convId} sending ${fullMessages.length} messages (${messages.length} history + system), agents=${agentsList.length}`);

    // Call OpenClaw with streaming
    const openclawUrl = process.env.OPENCLAW_API_URL;
    const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
    // Hardcoded to gpt-4o. Do NOT read from env — OPENCLAW_MODEL on Vercel
    // may be stale/wrong (same issue fixed in cron-config.ts).
    const openclawModel = "anthropic/claude-3.5-sonnet";

    if (!openclawUrl || !openclawToken) {
      return Response.json({ error: "AI service not configured." }, { status: 503 });
    }

    console.log('[chat] SYSTEM PROMPT LAST 500 CHARS:', systemPrompt.slice(-500));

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
        max_tokens: isContentRequest ? 1500 : 300,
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

          // Save full response to Supabase
          if (fullResponse) {
            console.error("[CHAT-DEBUG] Inserting message:", { conversation_id: convId, role: "assistant", content_length: fullResponse.length, userId_prefix: userId?.slice(0, 8) });
            const { data: asstMsgData, error: asstMsgErr } = await supabase.from("messages").insert({
              conversation_id: convId,
              role: "assistant",
              content: fullResponse,
              channel: "web",
            }).select("id").single();
            console.error("[CHAT-DEBUG] Insert result:", { data: asstMsgData, error: asstMsgErr ? { message: asstMsgErr.message, code: asstMsgErr.code, details: asstMsgErr.details, hint: asstMsgErr.hint } : null });
            await supabase
              .from("conversations")
              .update({ updated_at: new Date().toISOString() })
              .eq("id", convId);

            // ── LLM-based work item extraction + dispatch ───────────
            try {
              // PRE-GATE: Respect explicit "don't create a task" from user
              const noTaskRequested =
                /\b(don'?t|do\s+not|no)\s+(create|make|add)\s+(a\s+)?task\b/i.test(message) ||
                /\bno\s+task(s)?\b/i.test(message) ||
                /\bwithout\s+(a\s+)?task\b/i.test(message);

              if (noTaskRequested) {
                console.log(`[dispatch] skipped — user explicitly requested no task creation`);
              } else {
              // GATE: Only create tasks if the AI response indicates a dispatch.
              // If the AI gave a conversational reply (not "I've briefed" / "On it"),
              // skip task creation entirely — the AI didn't think this was a task.
              const responseLC = fullResponse.toLowerCase();
              const isDispatchResponse =
                responseLC.includes("i've briefed") ||
                responseLC.includes("i\u2019ve briefed") ||
                responseLC.includes("on it") ||
                responseLC.includes("task created") ||
                responseLC.includes("assigned to") ||
                responseLC.includes("will handle") ||
                responseLC.includes("pick this up") ||
                responseLC.includes("they'll");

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
                console.log(`[dispatch] streaming ${extractedTasks.length} suggestedTasks for user confirmation: ${extractedTasks.map((t) => `${t.title} → ${t.assignee}`).join(", ")}`);

                // Don't auto-create — send to frontend for user confirmation
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ suggestedTasks: extractedTasks })}\n\n`)
                );
              } else {
                console.log("[dispatch] extractWorkItems returned [] — no tasks to create");
              }
              } // end: !noTaskRequested else block
            } catch (err) {
              console.error("[Chat] Task extraction error:", err);
              // Silent failure — never surface to user
            }

            // Gmail intent is handled by the pre-LLM interceptor — no post-LLM dispatch needed.

            // Deduct credits if not on free trial
            if (!isFreeTrial) {
              const inputChars = message.length + 2000; // current message + system prompt estimate
              const outputChars = fullResponse.length;
              const inputTokens = inputChars / 4;
              const outputTokens = outputChars / 4;
              const inputCost = inputTokens * 0.000003;
              const outputCost = outputTokens * 0.000015;
              const totalCost = Math.max(inputCost + outputCost, 0.001); // min $0.001

              const newBalance = creditBalance - totalCost;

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

              // Warn if balance is low or depleted
              if (newBalance <= 0) {
                const warning = `\n\n---\n*Your AI credits are depleted. [Top up in Settings](/dashboard/settings) to continue.*`;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ text: warning })}\n\n`)
                );
              } else if (newBalance < 1) {
                const warning = `\n\n---\n*Your AI credits are running low ($${newBalance.toFixed(2)} remaining). [Add more in Settings](/dashboard/settings).*`;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ text: warning })}\n\n`)
                );
              }
            }
          }

          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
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
