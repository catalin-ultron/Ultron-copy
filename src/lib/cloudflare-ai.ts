/**
 * Cloudflare Workers AI Client
 *
 * Uses the REST API to call Gemma 4 26B for bulk text processing:
 *   - EXTRACT: Parse raw research data into structured dossiers
 *   - GENERATE: Create personalized outreach content from dossiers
 *   - SCORE: Evaluate lead quality from research data
 *
 * Gemma is the background grunt — cheap, fast, 256K context.
 * Claude (chat v2) stays the interactive brain for complex tasks.
 */

const CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "";
const CF_AI_TOKEN = process.env.CLOUDFLARE_AI_TOKEN || "";
const GEMMA_MODEL = "@cf/google/gemma-4-26b-a4b-it";

interface CfAiMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
}

interface CfAiTool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

interface CfAiChoice {
  message: {
    content: string | null;
    reasoning?: string | null;
    tool_calls?: Array<{
      function: { name: string; arguments: string };
    }>;
  };
  finish_reason: string;
}

interface CfAiResponse {
  result?: {
    // Legacy format
    response?: string;
    // OpenAI-compatible format (current)
    choices?: CfAiChoice[];
    usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
    tool_calls?: Array<{
      name: string;
      arguments: Record<string, unknown>;
    }>;
  };
  success: boolean;
  errors: Array<{ message: string }>;
}

export interface GemmaCallParams {
  messages: CfAiMessage[];
  tools?: CfAiTool[];
  max_tokens?: number;
  temperature?: number;
}

export interface GemmaResult {
  ok: boolean;
  response?: string;
  tool_calls?: Array<{
    name: string;
    arguments: Record<string, unknown>;
  }>;
  error?: string;
  input_tokens?: number;
  output_tokens?: number;
  latency_ms?: number;
}

/**
 * Call Gemma 4 26B via Cloudflare Workers AI REST API
 */
export async function callGemma(params: GemmaCallParams): Promise<GemmaResult> {
  if (!CF_ACCOUNT_ID || !CF_AI_TOKEN) {
    return { ok: false, error: "CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_AI_TOKEN not configured" };
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/${GEMMA_MODEL}`;
  const start = Date.now();

  const body: Record<string, unknown> = {
    messages: params.messages,
    max_tokens: params.max_tokens || 4096,
    temperature: params.temperature ?? 0.3,
  };

  if (params.tools?.length) {
    body.tools = params.tools;
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CF_AI_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as CfAiResponse;
    const latency = Date.now() - start;

    if (!data.success || !data.result) {
      const errMsg = data.errors?.[0]?.message || `CF AI returned ${res.status}`;
      return { ok: false, error: errMsg, latency_ms: latency };
    }

    // Parse response — support both legacy and OpenAI-compatible formats
    let responseText: string | undefined;
    let toolCalls: GemmaResult["tool_calls"];
    let inputTokens: number | undefined;
    let outputTokens: number | undefined;

    if (data.result.choices?.length) {
      // OpenAI-compatible format (current CF AI)
      const choice = data.result.choices[0];
      responseText = choice.message.content || undefined;

      if (choice.message.tool_calls?.length) {
        toolCalls = choice.message.tool_calls.map((tc) => ({
          name: tc.function.name,
          arguments: typeof tc.function.arguments === "string"
            ? JSON.parse(tc.function.arguments)
            : tc.function.arguments,
        }));
      }
    } else {
      // Legacy format
      responseText = data.result.response || undefined;
      toolCalls = data.result.tool_calls || undefined;
    }

    if (data.result.usage) {
      inputTokens = data.result.usage.prompt_tokens;
      outputTokens = data.result.usage.completion_tokens;
    }

    return {
      ok: true,
      response: responseText,
      tool_calls: toolCalls,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      latency_ms: latency,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      latency_ms: Date.now() - start,
    };
  }
}

// ─── Subagent Dispatcher ────────────────────────────────────────────────────
//
// Generic delegation entry point used by the chat-level `delegate_subagents`
// tool. User-facing name in the UI is just "Subagent" — no model names leak
// beyond this file.

export type SubagentSlot = "coder" | "fast" | "json" | "reasoning";

const SUBAGENT_MODELS: Record<SubagentSlot, string> = {
  coder:     "@cf/qwen/qwen2.5-coder-32b-instruct",
  fast:      "@cf/meta/llama-3.1-8b-instruct",
  json:      "@cf/google/gemma-3-12b-it",
  reasoning: "@cf/qwen/qwen3-30b-a3b-fp8",
};

export interface SubagentResult {
  ok: boolean;
  output?: string;
  error?: string;
  latency_ms?: number;
}

// Style directive prepended to every subagent task. Keeps output clean across
// all downstream contexts (L-tree render, Sonnet quoting the result, logs).
const SUBAGENT_STYLE_DIRECTIVE =
  "STYLE RULES (must follow):\n" +
  "- No emojis anywhere in the response.\n" +
  "- No markdown headings (#, ##, ###).\n" +
  "- No bold or italic markers (**, __, *, _).\n" +
  "- No backticks for code fencing unless the task explicitly asks for code.\n" +
  "- Use plain hyphen bullets (- item) for lists when needed.\n" +
  "- Be concise and direct. No preamble.\n\n" +
  "TASK:\n";

/**
 * Belt-and-braces emoji strip — mirrors the ranges MarkdownContent handles
 * client-side (pictographs, dingbats, transport, symbols, flags, etc.). The
 * style directive above catches 99% of cases; this cleans up the rare leak.
 * Uses surrogate-pair patterns so it compiles without the /u flag (the root
 * tsconfig doesn't target ES6+).
 */
function stripEmojisAndClean(s: string): string {
  return s
    // Pictographs / transport / symbols (U+1F000-U+1FFFF via surrogate pairs)
    .replace(/[\uD83C-\uD83E][\uDC00-\uDFFF]/g, "")
    // Misc symbols & dingbats (U+2600-U+27BF)
    .replace(/[☀-➿]/g, "")
    // Supplemental symbols (U+2B00-U+2BFF)
    .replace(/[⬀-⯿]/g, "")
    // Variation selectors (FE0F etc.) often trail emojis
    .replace(/[︀-️]/g, "")
    // Zero-width joiner sequences
    .replace(/‍/g, "")
    // Collapse double spaces left behind
    .replace(/ {2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

/**
 * Run a self-contained task on a CF Workers AI subagent slot.
 * The caller picks the slot; the model mapping stays internal.
 */
export async function callSubagent(opts: {
  slot: SubagentSlot;
  task: string;
  max_tokens?: number;
  temperature?: number;
}): Promise<SubagentResult> {
  if (!CF_ACCOUNT_ID || !CF_AI_TOKEN) {
    return { ok: false, error: "Subagent dispatcher not configured (missing CF credentials)." };
  }
  const model = SUBAGENT_MODELS[opts.slot];
  if (!model) return { ok: false, error: `Unknown subagent slot: ${opts.slot}` };

  const url = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/v1/chat/completions`;
  const start = Date.now();

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CF_AI_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: SUBAGENT_STYLE_DIRECTIVE + opts.task }],
        // Reasoning slot thinks before answering — burns tokens in
        // reasoning_content. Give it a bigger ceiling.
        max_tokens: opts.max_tokens ?? (opts.slot === "reasoning" ? 8192 : 4096),
        temperature: opts.temperature ?? 0.4,
      }),
    });

    const text = await res.text();
    const latency = Date.now() - start;
    if (!res.ok) {
      return { ok: false, error: `Subagent ${res.status}: ${text.slice(0, 300)}`, latency_ms: latency };
    }

    let data: Record<string, unknown>;
    try {
      data = JSON.parse(text);
    } catch {
      return { ok: false, error: "Subagent returned non-JSON response", latency_ms: latency };
    }

    const choices = data.choices as Array<{
      message?: { content?: string | null; reasoning_content?: string | null };
      finish_reason?: string;
    }> | undefined;
    const msg = choices?.[0]?.message;
    // Reasoning models emit their answer in reasoning_content; fall back if
    // content is empty (e.g. qwen3-30b-a3b-fp8 puts the body in reasoning_content
    // and content: null when finish_reason is "stop" or "length").
    const output = (typeof msg?.content === "string" && msg.content.length > 0)
      ? msg.content
      : (typeof msg?.reasoning_content === "string" && msg.reasoning_content.length > 0)
        ? msg.reasoning_content
        : "";
    if (!output) {
      return { ok: false, error: `Subagent returned no content (finish_reason=${choices?.[0]?.finish_reason || "?"})`, latency_ms: latency };
    }
    return { ok: true, output: stripEmojisAndClean(output), latency_ms: latency };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      latency_ms: Date.now() - start,
    };
  }
}

// ─── Pipeline-Specific Prompts ──────────────────────────────────────────────

/**
 * EXTRACT: Parse raw Apify research into a structured lead dossier
 */
export async function extractDossier(
  companyName: string,
  rawResearch: string
): Promise<GemmaResult> {
  return callGemma({
    messages: [
      {
        role: "system",
        content: `You are a business intelligence analyst. Extract a structured dossier from raw research data.

Output ONLY valid JSON with this exact schema:
{
  "company": "string",
  "website": "string",
  "industry": "string",
  "employee_count": "string (range like 50-200)",
  "revenue_estimate": "string",
  "tech_stack": ["string"],
  "social_presence": {
    "linkedin": "string (URL or null)",
    "twitter": "string (URL or null)",
    "facebook": "string (URL or null)"
  },
  "key_people": [{"name": "string", "title": "string", "linkedin": "string or null"}],
  "pain_signals": ["string - specific business challenges or needs identified"],
  "growth_signals": ["string - hiring, funding, expansion indicators"],
  "competitor_landscape": ["string"],
  "seo_metrics": {"domain_authority": "number or null", "monthly_traffic": "string or null"},
  "hooks": ["string - specific angles for outreach based on the data"],
  "tier": "A|B|C (A = high-value target, B = good fit, C = marginal)"
}

Be precise. Extract only what the data supports. Do not invent information.`,
      },
      {
        role: "user",
        content: `Extract dossier for: ${companyName}\n\nRaw research data:\n${rawResearch}`,
      },
    ],
    max_tokens: 4096,
    temperature: 0.1,
  });
}

/**
 * GENERATE: Create personalized outreach content from a dossier
 */
export async function generateOutreach(
  dossier: string,
  senderContext: string
): Promise<GemmaResult> {
  return callGemma({
    messages: [
      {
        role: "system",
        content: `You are an elite B2B copywriter. Generate personalized outreach content from the lead dossier.

Output ONLY valid JSON:
{
  "emails": [
    {
      "type": "cold_intro",
      "subject": "string",
      "body": "string (HTML)",
      "delay_days": 0
    },
    {
      "type": "follow_up_1",
      "subject": "string",
      "body": "string (HTML)",
      "delay_days": 3
    },
    {
      "type": "follow_up_2",
      "subject": "string",
      "body": "string (HTML)",
      "delay_days": 7
    }
  ],
  "linkedin_note": "string (under 300 chars)",
  "talking_points": ["string - key points for a call"],
  "objection_handlers": [
    {"objection": "string", "response": "string"}
  ]
}

Rules:
- Reference specific details from the dossier (tech stack, pain signals, growth signals)
- Keep emails concise (under 150 words each)
- Use the sender's context to position the value prop
- No generic templates — every line should feel researched
- Use {{first_name}} and {{company}} merge fields`,
      },
      {
        role: "user",
        content: `Sender context:\n${senderContext}\n\nLead dossier:\n${dossier}`,
      },
    ],
    max_tokens: 4096,
    temperature: 0.5,
  });
}

/**
 * SCORE: Evaluate lead quality based on research + ICP criteria
 */
export async function scoreLead(
  rawResearch: string,
  icpCriteria: string
): Promise<GemmaResult> {
  return callGemma({
    messages: [
      {
        role: "system",
        content: `You are a lead scoring engine. Score this lead against the ICP (Ideal Customer Profile) criteria.

Output ONLY valid JSON:
{
  "score": 0-100,
  "tier": "A|B|C|D",
  "fit_breakdown": {
    "industry_fit": 0-25,
    "size_fit": 0-25,
    "tech_fit": 0-25,
    "intent_signals": 0-25
  },
  "reasons": ["string - why this score"],
  "disqualifiers": ["string - reasons to skip, if any"],
  "recommended_approach": "string - best outreach channel and angle"
}

Scoring guide:
- A (80-100): Perfect ICP match, strong intent signals
- B (60-79): Good fit, some signals
- C (40-59): Partial fit, worth nurturing
- D (0-39): Poor fit, skip`,
      },
      {
        role: "user",
        content: `ICP Criteria:\n${icpCriteria}\n\nResearch Data:\n${rawResearch}`,
      },
    ],
    max_tokens: 1024,
    temperature: 0.1,
  });
}

/**
 * Generic Gemma call for content generation (social posts, blog intros, etc.)
 */
export async function generateContent(
  prompt: string,
  systemPrompt?: string
): Promise<GemmaResult> {
  return callGemma({
    messages: [
      {
        role: "system",
        content: systemPrompt || "You are a professional content writer. Follow the user's instructions precisely.",
      },
      { role: "user", content: prompt },
    ],
    max_tokens: 2048,
    temperature: 0.7,
  });
}

// ─── Delegated Gemma Tasks ─────────────────────────────────────────────────

/**
 * REPURPOSE: Take source content and generate multi-platform variants
 */
export async function repurposeContent(
  sourceContent: string,
  sourceType: string,
  platforms: string[],
  voiceTone?: string
): Promise<GemmaResult> {
  const platformList = platforms.join(", ");
  return callGemma({
    messages: [
      {
        role: "system",
        content: `You are an expert content repurposing strategist. Transform source content into platform-specific variants.

Output ONLY valid JSON:
{
  "variants": [
    {
      "platform": "twitter",
      "content": "string (tweet text, under 280 chars)",
      "hashtags": ["string"],
      "thread": ["string (optional, for thread posts)"]
    },
    {
      "platform": "linkedin",
      "content": "string (LinkedIn post, 100-300 words, professional tone)",
      "hashtags": ["string"]
    },
    {
      "platform": "newsletter",
      "content": "string (newsletter intro/section, 150-250 words)",
      "subject_line": "string"
    },
    {
      "platform": "instagram",
      "content": "string (caption, under 2200 chars)",
      "hashtags": ["string"]
    }
  ],
  "key_angles": ["string - main angles/hooks extracted from the source"],
  "suggested_cta": "string - recommended call-to-action"
}

Rules:
- Only generate variants for the requested platforms
- Each variant must be natively optimized for its platform (not just reformatted)
- Preserve the core message but adapt framing, length, and style
- Twitter: punchy, conversational, hook-first
- LinkedIn: professional, insight-led, story-driven
- Newsletter: informative, value-first, scannable
- Instagram: visual-friendly caption, emoji-ok, hashtag-heavy
${voiceTone ? `- Match this voice/tone: ${voiceTone}` : ""}`,
      },
      {
        role: "user",
        content: `Source type: ${sourceType}\nTarget platforms: ${platformList}\n\nSource content:\n${sourceContent}`,
      },
    ],
    max_tokens: 4096,
    temperature: 0.6,
  });
}

/**
 * DRAFT EMAIL REPLY: Read a reply + thread context + lead dossier, draft a response
 */
export async function draftEmailReply(
  incomingEmail: string,
  threadContext: string,
  leadDossier: string,
  senderContext: string
): Promise<GemmaResult> {
  return callGemma({
    messages: [
      {
        role: "system",
        content: `You are an elite B2B sales communicator. Draft a reply to an incoming email based on conversation thread, lead intelligence, and sender context.

Output ONLY valid JSON:
{
  "reply": {
    "subject": "string (Re: original subject or new if needed)",
    "body": "string (plain text email body)",
    "body_html": "string (HTML version)"
  },
  "analysis": {
    "sentiment": "positive|neutral|negative|objection",
    "intent": "string (what the lead wants or is asking)",
    "buying_signals": ["string"],
    "objections": ["string"],
    "urgency": "high|medium|low"
  },
  "suggested_actions": ["string - recommended next steps after sending"],
  "alternative_approaches": [
    {
      "tone": "string (e.g. 'more aggressive', 'softer', 'technical')",
      "body": "string (alternative reply)"
    }
  ]
}

Rules:
- Match the lead's communication style and formality level
- Address their specific questions/concerns directly
- Reference relevant dossier intel naturally (don't dump facts)
- Keep replies concise — under 150 words for the main body
- If they raised an objection, handle it with empathy + evidence
- Include 1-2 alternative approaches with different tones`,
      },
      {
        role: "user",
        content: `Sender context (our company):\n${senderContext}\n\nLead dossier:\n${leadDossier}\n\nThread context (previous emails):\n${threadContext}\n\nIncoming email to reply to:\n${incomingEmail}`,
      },
    ],
    max_tokens: 3072,
    temperature: 0.5,
  });
}

/**
 * MEETING PREP: Generate a pre-call brief from lead dossier + CRM activity
 */
export async function generateMeetingBrief(
  meetingTitle: string,
  attendees: string,
  leadDossier: string,
  crmActivity: string,
  senderContext: string
): Promise<GemmaResult> {
  return callGemma({
    messages: [
      {
        role: "system",
        content: `You are a strategic sales briefing analyst. Generate a comprehensive pre-call brief for an upcoming meeting.

Output ONLY valid JSON:
{
  "brief": {
    "meeting_title": "string",
    "executive_summary": "string (2-3 sentences — who they are, why we're meeting, what's at stake)",
    "company_snapshot": {
      "name": "string",
      "industry": "string",
      "size": "string",
      "key_facts": ["string"]
    },
    "attendee_profiles": [
      {
        "name": "string",
        "title": "string",
        "background": "string (key details)",
        "communication_style": "string (inferred from interactions)"
      }
    ],
    "relationship_history": {
      "first_contact": "string (date or description)",
      "touchpoints": ["string - key interactions"],
      "current_stage": "string",
      "deal_value": "string or null"
    },
    "talking_points": [
      {
        "topic": "string",
        "why_it_matters": "string",
        "suggested_framing": "string"
      }
    ],
    "questions_to_ask": ["string"],
    "landmines": ["string - topics to avoid or handle carefully"],
    "desired_outcomes": ["string - what we want from this meeting"],
    "next_steps_to_propose": ["string"]
  }
}

Rules:
- Be specific — generic advice is worthless
- Reference actual data from the dossier and CRM activity
- If data is sparse, say so rather than inventing details
- Prioritize actionable intelligence over background fluff
- Keep the brief scannable — busy person reads it 5 min before the call`,
      },
      {
        role: "user",
        content: `Meeting: ${meetingTitle}\nAttendees: ${attendees}\n\nOur company context:\n${senderContext}\n\nLead/Company dossier:\n${leadDossier}\n\nCRM activity history:\n${crmActivity}`,
      },
    ],
    max_tokens: 4096,
    temperature: 0.3,
  });
}
