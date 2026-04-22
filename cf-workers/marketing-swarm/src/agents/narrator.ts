import type { Env, DirectorBrief, SlideData, SlideType } from "../types.js";
import { RECIPES } from "../knowledge/recipes.js";
import { buildNarratorPrompt } from "../knowledge/skill-rules.js";

const MODEL_PRIMARY = "@cf/meta/llama-4-scout-17b-16e-instruct";
const MODEL_FALLBACK = "@cf/google/gemma-3-12b-it";

// ============================================================
// Icon validation — must mirror remotion-studio/icon-vocabulary.ts
// ============================================================
const LUCIDE_ICON_NAMES = new Set<string>([
  "TrendingUp","TrendingDown","BarChart3","LineChart","Rocket","Sparkles",
  "DollarSign","Wallet","CreditCard","PiggyBank","Banknote","Coins",
  "Brain","Bot","Cpu","Zap","Atom",
  "Clock","Hourglass","Timer","CalendarClock","AlarmClock",
  "Wrench","Hammer","Settings","Code2","Terminal","Cog",
  "MessageSquare","Mail","Phone","Users","MessagesSquare","Send",
  "CheckCircle2","XCircle","AlertTriangle","Info","ShieldCheck","Lock",
  "ArrowRight","ArrowUpRight","ChevronRight","MousePointer","Compass","MoveRight",
  "Play","Download","Upload","Share2","Copy","ExternalLink",
  "Smartphone","Monitor","Laptop","Tablet","Camera","Mic",
  "FileText","Image","Video","Music","BookOpen","Newspaper",
  "Heart","ThumbsUp","Star","Flame","Trophy","Eye",
]);

const BRAND_SLUGS = new Set<string>([
  "google","apple","microsoft","amazon","meta","openai","anthropic",
  "github","gitlab","vercel","cloudflare","stripe","figma","notion",
  "instagram","linkedin","twitter","x","youtube","tiktok","facebook","threads",
  "canva","adobe","framer","webflow","lovable","bolt","cursor",
  "claude","gemini","mistralai","perplexity",
  "slack","discord","zoom","asana","linear","airtable",
  "googledrive","dropbox","googlecloud","amazonwebservices","firebase",
  "shopify","paypal","visa","mastercard",
]);

// ============================================================
// Per-slide-type JSON shape hints. The Narrator gets one of these
// per slide so it knows exactly what fields to fill.
// ============================================================
const SHAPE_HINT: Record<SlideType, string> = {
  hook: `{ "type": "hook", "badge": "1-3 WORDS OR null", "text": "2-3 line headline, max 12 words", "highlight": "one word/phrase from text to accent, or null", "highlightStyle": "default" }`,
  body: `{ "type": "body", "badge": "1-3 WORDS OR null", "title": "3-6 word title, ALL CAPS-ish", "text": "1-3 sentence teaching, max 40 words", "highlight": "one phrase or null" }`,
  list: `{ "type": "list", "badge": null, "title": "3-6 word frame for the list", "items": ["item 1 (max 10 words)","item 2","item 3"] }`,
  checklist: `{ "type": "checklist", "badge": null, "title": "3-6 word frame", "items": ["action 1","action 2","action 3"] }`,
  stats: `{ "type": "stats", "badge": null, "title": "3-6 word title", "stats": [{"value":"47.2%","label":"LEADS QUALIFIED"}] } — USE 1-3 stats. If no real numbers available, OMIT this slide by returning {"type":"body",...} instead.`,
  number: `{ "type": "number", "badge": null, "bigNumber": "47%", "title": "short one-line headline", "text": "1 sentence context, max 20 words" } — ONLY if a real number exists. Otherwise return a body slide.`,
  quote: `{ "type": "quote", "text": "pull quote, 1-2 sentences max", "author": "name or null if invented", "role": "role or null" } — if no real testimonial, write a self-quote tied to the goal and set author to the user's handle.`,
  process: `{ "type": "process", "badge": null, "title": "3-6 word frame", "steps": [{"title":"step 1 name","text":"one line detail"}, {"title":"step 2","text":"..."}] } — USE 3-5 steps.`,
  comparison: `{ "type": "comparison", "title": "3-6 word frame", "leftLabel": "BEFORE", "leftItems": ["bad 1","bad 2","bad 3"], "rightLabel": "AFTER", "rightItems": ["good 1","good 2","good 3"] }`,
  cta: `{ "type": "cta", "badge": "1-2 WORDS", "text": "1-sentence call to action", "highlight": "one verb to accent", "handle": "@username or URL" }`,
};

export async function runNarrator(env: Env, brief: DirectorBrief): Promise<SlideData[]> {
  const recipe = RECIPES[brief.recipe];
  // Trim research to keep prompt small enough for the model to respond within CPU budget
  const trimmedResearch = (brief.research ?? "").slice(0, 1200);
  const systemPrompt = buildNarratorPrompt(recipe.tone);

  const plan = brief.slide_plan.map((p) =>
    `  Slide ${p.index + 1}: type="${p.type}" — ${p.intent}`
  ).join("\n");

  const assetList = (brief.available_assets ?? []).map((a, i) =>
    `  [${a.id}] kind=${a.kind} — ${a.description}${a.usage_hint ? ` (usage: ${a.usage_hint})` : ""}`
  ).join("\n") || "  (no assets available — do NOT emit assetId)";

  const userMsg = `GOAL: ${brief.goal}

RESEARCH:
${trimmedResearch || "(none provided — do not invent facts, quotes, or numbers)"}

RECIPE: ${recipe.name} — ${recipe.description}

SLIDE PLAN (${brief.total_slides} slides total):
${plan}

AVAILABLE ASSETS (use by id — screenshot/logo/photo images you can embed in slides):
${assetList}

ICONS (optional — pick at most one per slide):
- LUCIDE names (iconName): TrendingUp, BarChart3, LineChart, Rocket, Sparkles, DollarSign, Wallet, CreditCard, Brain, Bot, Cpu, Zap, Clock, Hourglass, Timer, Wrench, Settings, Code2, Terminal, MessageSquare, Mail, Phone, Users, CheckCircle2, XCircle, AlertTriangle, ShieldCheck, Lock, ArrowRight, ArrowUpRight, Play, Download, Upload, Share2, Smartphone, Monitor, Laptop, FileText, Image, Video, BookOpen, Heart, Star, Flame, Trophy, Eye
- BRAND logos (brandIcon, lowercase): google, apple, microsoft, amazon, meta, openai, anthropic, github, vercel, cloudflare, stripe, figma, notion, instagram, linkedin, youtube, tiktok, canva, adobe, framer, webflow, lovable, cursor, claude, gemini, slack, discord, shopify, paypal
- iconPosition: "hero" (big icon above title), "badge" (small in badge), "inline" (next to text), "corner" (decorative)

ASSETS guide (only if available_assets is non-empty):
- Put \`"assetId": "<id>"\` on the ONE slide that most benefits from the image
- Add \`"assetDisplay"\`: "bezel" for app screenshots (device-frame style), "blur" for dramatic blurred-background hero, "fill" for edge-to-edge illustration, "inline" for small logo
- NEVER reference an asset id that isn't in the list above

---

Return ONLY this JSON shape (no prose, no code fences):

{
  "slides": [
    { "type": "hook", "text": "headline 2-3 lines, max 12 words", "highlight": "one key word", "iconName": "Zap", "iconPosition": "hero" },
    { "type": "body", "title": "TITLE MAX 6 WORDS", "text": "1-3 sentences max 40 words", "highlight": "one phrase", "assetId": "<asset-id-or-omit>", "assetDisplay": "bezel" },
    { "type": "list", "title": "TITLE", "items": ["item max 10 words", "item 2", "item 3"] },
    { "type": "checklist", "title": "TITLE", "items": ["action 1", "action 2", "action 3"] },
    { "type": "stats", "title": "TITLE", "stats": [{"value": "47%", "label": "LEADS QUALIFIED"}] },
    { "type": "number", "bigNumber": "47%", "title": "short title", "text": "1 sentence context" },
    { "type": "quote", "text": "pull quote, 1-2 sentences", "author": "name or null", "role": "role or null" },
    { "type": "process", "title": "TITLE", "steps": [{"title": "step 1 name", "text": "one line"}] },
    { "type": "comparison", "title": "TITLE", "leftLabel": "BEFORE", "leftItems": ["bad 1"], "rightLabel": "AFTER", "rightItems": ["good 1"] },
    { "type": "cta", "text": "one-sentence CTA", "highlight": "verb", "handle": "@handle", "brandIcon": "linkedin" }
  ]
}

Rules:
- The "slides" array MUST have exactly ${brief.total_slides} objects, in order, matching the plan types above.
- NEVER invent numbers, percentages, testimonials, or named people. If the research has no real number, use "type":"body" instead of "stats"/"number".
- NEVER use these words: Elevate, Seamless, Unleash, Revolutionary, Transform, Leverage, Streamline, Synergy, Game-changing, Next-Gen, Empower, Cutting-edge, Dive in.
- Headlines max 8 words. Body text max 40 words. List items max 10 words.
- Icons and assets are OPTIONAL — only include them when they clearly add value.
- Return ONLY the JSON. No markdown fences, no commentary.`;

  const parsed = await callNarrator(env, systemPrompt, userMsg);

  const slides: SlideData[] = brief.slide_plan.map((p, i) => {
    const raw = parsed?.slides?.[i];
    return coerceSlide(p.index, p.type, raw, brief);
  });

  // Post-narrator adjacency repair: if the same type appears twice in a row
  // after Narrator downgrades, nudge one slide to a sibling type with matching content.
  repairAdjacency(slides);

  return slides;
}

/**
 * Post-narrator adjacency repair. If two identical types appear adjacent
 * (because Narrator downgraded stats/number/quote → body), convert one to
 * a different type the Quote/Number template can fill with existing text.
 */
function repairAdjacency(slides: SlideData[]): void {
  for (let i = 1; i < slides.length; i++) {
    if (slides[i].type !== slides[i - 1].type) continue;
    const prev = slides[i - 1].type;
    const curr = slides[i];

    if (prev === "body") {
      // Try conversions in order of visual impact
      if (curr.items && curr.items.length >= 2) {
        curr.type = "list";
      } else if (curr.stats && curr.stats.length >= 1) {
        curr.type = "stats";
      } else if (curr.bigNumber) {
        curr.type = "number";
      } else if (curr.text && curr.text.length < 120) {
        // Short body text → repurpose as a quote (no author = self-statement)
        curr.type = "quote";
      } else if (curr.text) {
        // Long body text → keep body but force a number slide with a derived digit-less marker
        // Last resort: change to checklist with items derived from text
        const derived = curr.text.split(/[.;]\s+/).filter((s) => s.length > 8 && s.length < 80);
        if (derived.length >= 2) {
          curr.type = "checklist";
          curr.items = derived.slice(0, 4).map((s) => s.trim());
          delete curr.text;
        }
      }
    } else if (prev === "list" && curr.type === "list") {
      curr.type = "checklist";
    } else if (prev === "checklist" && curr.type === "checklist") {
      curr.type = "list";
    } else if (prev === "quote" && curr.type === "quote") {
      curr.type = "body";
    }
  }
}

// ============================================================
// Coerce + sanitize LLM output into strict SlideData.
// Drops invented fields, enforces caps, fills fallbacks.
// ============================================================
function coerceSlide(
  index: number,
  type: SlideType,
  raw: Partial<SlideData> | undefined,
  brief: DirectorBrief,
): SlideData {
  const r = raw ?? {};
  const base: SlideData = { index, type };

  // Common
  if (r.badge && typeof r.badge === "string") base.badge = clampWords(r.badge, 4).toUpperCase();
  if (r.title && typeof r.title === "string") base.title = clampWords(r.title, 8);
  if (r.text && typeof r.text === "string") base.text = clampWords(r.text, 40);
  if (r.highlight && typeof r.highlight === "string") base.highlight = r.highlight.trim();
  if (r.highlightStyle === "italic-box" || r.highlightStyle === "default") base.highlightStyle = r.highlightStyle;
  if (r.handle && typeof r.handle === "string") base.handle = r.handle.trim();

  // Icons + assets (validated against vocabulary + available_assets in brief)
  if (r.iconName && typeof r.iconName === "string" && LUCIDE_ICON_NAMES.has(r.iconName)) {
    base.iconName = r.iconName;
  }
  if (r.brandIcon && typeof r.brandIcon === "string" && BRAND_SLUGS.has(r.brandIcon.toLowerCase())) {
    base.brandIcon = r.brandIcon.toLowerCase();
  }
  if (r.iconPosition === "hero" || r.iconPosition === "badge" || r.iconPosition === "inline" || r.iconPosition === "corner") {
    base.iconPosition = r.iconPosition;
  } else if (base.iconName || base.brandIcon) {
    // default to hero for hooks, inline for everything else
    base.iconPosition = type === "hook" ? "hero" : "inline";
  }
  if (r.assetId && typeof r.assetId === "string") {
    const available = new Set((brief.available_assets ?? []).map((a) => a.id));
    if (available.has(r.assetId)) {
      base.assetId = r.assetId;
      if (r.assetDisplay === "bezel" || r.assetDisplay === "blur" || r.assetDisplay === "fill" || r.assetDisplay === "inline") {
        base.assetDisplay = r.assetDisplay;
      }
      if (r.imageCaption && typeof r.imageCaption === "string") {
        base.imageCaption = clampWords(r.imageCaption, 8);
      }
    }
  }

  switch (type) {
    case "hook":
      if (!base.text) base.text = clampWords(brief.goal, 10);
      break;
    case "body":
      if (!base.text) base.text = clampWords(brief.goal, 16);
      if (!base.title) base.title = "The gist";
      break;
    case "list":
      base.items = coerceItems(r.items, 6, 12);
      if (!base.title) base.title = "Inside the build";
      if (base.items.length < 2) {
        // Generate from goal keywords so slide is never empty
        base.items = deriveItemsFromGoal(brief);
      }
      break;
    case "checklist":
      base.items = coerceItems(r.items, 6, 12);
      if (!base.title) base.title = "What you get";
      if (base.items.length < 2) {
        base.items = deriveItemsFromGoal(brief);
      }
      break;
    case "stats":
      base.stats = Array.isArray(r.stats)
        ? r.stats
            .filter((s: unknown): s is { value: string; label: string } =>
              !!s && typeof s === "object" && typeof (s as { value: unknown }).value === "string")
            .slice(0, 3)
            .map((s) => ({ value: (s.value || "").toString().slice(0, 8), label: (s.label || "").toString().slice(0, 40) }))
        : [];
      if (base.stats.length === 0) {
        // Repurpose as a number slide with a qualitative marker from brief (NOT invented data)
        base.type = "body";
        base.title = base.title || "The result";
        base.text = base.text || clampWords(brief.goal, 20);
        delete base.stats;
      }
      break;
    case "number":
      if (r.bigNumber && typeof r.bigNumber === "string") {
        base.bigNumber = r.bigNumber.toString().slice(0, 8);
        if (!base.title) base.title = "The proof";
      } else {
        // No real number → change to body so Director recipe isn't broken visually
        base.type = "body";
        base.title = base.title || "Why it matters";
        base.text = base.text || clampWords(brief.goal, 20);
      }
      break;
    case "quote":
      if (r.text && typeof r.text === "string") {
        base.text = clampWords(r.text, 30);
      } else {
        // Repurpose as a body big-statement
        base.type = "body";
        base.title = base.title || "The bottom line";
        base.text = base.text || clampWords(brief.goal, 20);
        break;
      }
      if (r.author && typeof r.author === "string" && !looksInvented(r.author)) {
        base.author = r.author.trim();
      }
      if (r.role && typeof r.role === "string" && base.author) {
        base.role = r.role.trim();
      }
      break;
    case "process":
      base.steps = Array.isArray(r.steps)
        ? r.steps
            .filter((s: unknown): s is { title: string; text?: string } =>
              !!s && typeof s === "object" && typeof (s as { title: unknown }).title === "string")
            .slice(0, 5)
            .map((s) => ({
              title: clampWords(s.title, 8),
              text: s.text ? clampWords(s.text, 16) : undefined,
            }))
        : [];
      if (!base.title) base.title = "How it runs";
      if ((base.steps?.length ?? 0) === 0) {
        // Swap to list layout with items derived from goal
        base.type = "list";
        base.items = deriveItemsFromGoal(brief);
        delete base.steps;
      }
      break;
    case "comparison":
      base.leftLabel = typeof r.leftLabel === "string" ? r.leftLabel.toUpperCase().slice(0, 16) : "BEFORE";
      base.rightLabel = typeof r.rightLabel === "string" ? r.rightLabel.toUpperCase().slice(0, 16) : "AFTER";
      base.leftItems = Array.isArray(r.leftItems)
        ? r.leftItems.filter((x: unknown): x is string => typeof x === "string").slice(0, 5).map((s) => clampWords(s, 10))
        : [];
      base.rightItems = Array.isArray(r.rightItems)
        ? r.rightItems.filter((x: unknown): x is string => typeof x === "string").slice(0, 5).map((s) => clampWords(s, 10))
        : [];
      if (!base.title) base.title = "Before vs After";
      if (!base.leftItems.length || !base.rightItems.length) {
        // Swap to list
        base.type = "list";
        base.items = deriveItemsFromGoal(brief);
        delete base.leftItems;
        delete base.rightItems;
        delete base.leftLabel;
        delete base.rightLabel;
      }
      break;
    case "cta":
      if (!base.text) base.text = "Save this. Send it to your team.";
      if (!base.handle) base.handle = "@nexitynetwork";
      break;
  }

  return base;
}

function coerceItems(raw: unknown, max: number, wordsMax: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .slice(0, max)
    .map((s) => clampWords(s, wordsMax));
}

/**
 * Derive list items from the brief as a last resort — uses the research text's
 * numbered bullets or sentence splits. Never invents claims.
 */
function deriveItemsFromGoal(brief: DirectorBrief): string[] {
  const src = [brief.research, brief.goal].filter(Boolean).join("\n");
  // Prefer numbered bullets "(1) ..." / "1. ..."
  const numbered = Array.from(src.matchAll(/(?:\(?\d+\)?[.)]\s*)([^.\n(]{6,80})/g))
    .map((m) => m[1].trim());
  if (numbered.length >= 2) return numbered.slice(0, 5).map((s) => clampWords(s, 12));
  // Fall back to sentence split
  const sentences = src.split(/[.!?]\s+/).map((s) => s.trim()).filter((s) => s.length > 10 && s.length < 120);
  return sentences.slice(0, 4).map((s) => clampWords(s, 12));
}

async function callNarrator(
  env: Env,
  systemPrompt: string,
  userMsg: string,
): Promise<{ slides?: Array<Partial<SlideData>> } | null> {
  // Single attempt with primary model. Fallback on parse error is done later via deterministic coerce.
  return callModelForJson(env, MODEL_PRIMARY, systemPrompt, userMsg);
}

async function callModelForJson(
  env: Env,
  model: string,
  systemPrompt: string,
  userMsg: string,
): Promise<{ slides?: Array<Partial<SlideData>> } | null> {
  try {
    const opts: Record<string, unknown> = {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMsg },
      ],
      max_tokens: 4096,
    };
    if (model.includes("llama")) {
      opts.response_format = { type: "json_object" };
    }
    const resp = await (env.AI as unknown as {
      run: (m: string, o: Record<string, unknown>) => Promise<unknown>;
    }).run(model, opts);

    // CF Workers AI responses can be:
    //   - string
    //   - { response: string }
    //   - { response: { slides: [...] } }  (when response_format json_object parses server-side)
    //   - { choices: [{ message: { content: string } }] }  (OpenAI-style on some models)
    let rawText = "";
    let directObject: unknown = null;
    if (typeof resp === "string") {
      rawText = resp;
    } else if (resp && typeof resp === "object") {
      const r = resp as Record<string, unknown>;
      if (typeof r.response === "string") {
        rawText = r.response;
      } else if (r.response && typeof r.response === "object") {
        directObject = r.response;
      } else if (Array.isArray(r.choices)) {
        const content = (r.choices[0] as { message?: { content?: string } } | undefined)?.message?.content;
        if (typeof content === "string") rawText = content;
      }
    }

    if (directObject) {
      const obj = directObject as { slides?: Array<Partial<SlideData>> };
      return obj.slides ? obj : { slides: Array.isArray(directObject) ? (directObject as Array<Partial<SlideData>>) : [] };
    }

    return extractJson(rawText);
  } catch {
    return null;
  }
}

/** Extract and parse a JSON object from an LLM response — handles code fences, extra prose. */
function extractJson(text: string): { slides?: Array<Partial<SlideData>> } | null {
  if (!text) return null;
  let t = text.trim();

  // Strip ```json ... ``` or ``` ... ``` fences
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();

  // First try direct parse
  try { return JSON.parse(t); } catch { /* fall through */ }

  // Find first { ... } block
  const firstBrace = t.indexOf("{");
  const lastBrace = t.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try { return JSON.parse(t.slice(firstBrace, lastBrace + 1)); } catch { /* fall through */ }
  }

  // Find first [ ... ] block and wrap as { slides: [...] }
  const firstBracket = t.indexOf("[");
  const lastBracket = t.lastIndexOf("]");
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    try {
      const arr = JSON.parse(t.slice(firstBracket, lastBracket + 1));
      if (Array.isArray(arr)) return { slides: arr };
    } catch { /* fall through */ }
  }

  return null;
}

function clampWords(s: string, maxWords: number): string {
  const words = s.trim().split(/\s+/);
  if (words.length <= maxWords) return s.trim();
  return words.slice(0, maxWords).join(" ");
}

function looksInvented(author: string): boolean {
  // Crude heuristic: single common first names we've seen LLM invent
  const generic = /^(Rachel|Sarah|Mike|John|Jane|Alex|Chris|Founder)$/i;
  return generic.test(author.trim());
}
