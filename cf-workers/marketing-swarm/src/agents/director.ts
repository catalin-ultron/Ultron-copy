import type {
  Env, CarouselRequest, DirectorBrief, RecipeId,
  FontId, SurfaceId, AccentId, FormatId, BgType, SlideType,
  JobToBeDone, FormatRow,
} from "../types.js";
import { RECIPES, adaptSequence } from "../knowledge/recipes.js";
import { SAFE_ACCENTS_BY_SURFACE } from "../knowledge/presets.js";
import { buildDirectorPrompt } from "../knowledge/skill-rules.js";
import { findFormats } from "../knowledge/formats-repo.js";

const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

export async function runDirector(env: Env, req: CarouselRequest): Promise<DirectorBrief> {
  const totalSlides = Math.min(Math.max(req.slides ?? 6, 4), 10);
  const format: FormatId = req.format ?? "instagram-square";

  // Stage A — consult the D1 formats library first. If a user-owned or public
  // format strongly matches the goal's job-to-be-done + recipe hint, prefer
  // its style preset and slide sequence over freeform LLM generation.
  const matchedFormat = await tryMatchFormat(env, req).catch(() => null);

  // Ask the LLM to pick recipe + preset axes + per-slide intent.
  const userMsg = `GOAL: ${req.goal}

RESEARCH: ${req.research ?? "(none provided)"}

Pick ONE recipe from: teach, story, data, contrarian, listicle.
Pick ONE font from: minimal, editorial, clean, mono, condensed.
Pick ONE surface from: dark, white, light, paper, gradient, pastel, neon, ember.
Pick ONE accent from: yellow, red, teal, coral, orange, violet, lime, blue, fuchsia, pink, amber.
Pick ONE bg_type from: glow, blobs, grid, lines, noise.

${req.surface_hint ? `USER PREFERS surface: ${req.surface_hint}` : ""}
${req.accent_hint ? `USER PREFERS accent: ${req.accent_hint}` : ""}
${req.font_hint ? `USER PREFERS font: ${req.font_hint}` : ""}
${req.recipe_hint ? `USER PREFERS recipe: ${req.recipe_hint}` : ""}

The carousel has ${totalSlides} slides. For EACH slide, write a one-sentence intent that tells the Narrator what this slide should communicate.

Output STRICT JSON:
{
  "recipe": "teach|story|data|contrarian|listicle",
  "font": "minimal|editorial|clean|mono|condensed",
  "surface": "dark|white|light|paper|gradient|pastel|neon|ember",
  "accent": "yellow|red|teal|...",
  "bg_type": "glow|blobs|grid|lines|noise",
  "slide_intents": ["intent for slide 1", "intent for slide 2", ...]
}`;

  let decision: {
    recipe: RecipeId;
    font: FontId;
    surface: SurfaceId;
    accent: AccentId;
    bg_type: BgType;
    slide_intents: string[];
  } | null = null;

  try {
    const resp = await (env.AI as unknown as {
      run: (model: string, opts: Record<string, unknown>) => Promise<{ response?: string } | string>;
    }).run(MODEL, {
      messages: [
        { role: "system", content: buildDirectorPrompt() },
        { role: "user", content: userMsg },
      ],
      response_format: { type: "json_object" },
      max_tokens: 800,
    });
    const text = typeof resp === "string" ? resp : (resp.response ?? "");
    decision = JSON.parse(text);
  } catch {
    decision = null;
  }

  // Fall back to sensible defaults if LLM fails or returns garbage.
  // If we matched a D1 format, its style_preset wins over the LLM guess
  // (but user hints in req.*_hint always beat the match).
  const fromMatch = matchedFormat?.preset ?? null;
  const recipe: RecipeId = req.recipe_hint
    ?? (fromMatch?.recipe ?? (decision?.recipe && RECIPES[decision.recipe] ? decision.recipe : "teach"));
  const font: FontId = (req.font_hint ?? fromMatch?.font ?? decision?.font ?? "clean") as FontId;
  const surface: SurfaceId = (req.surface_hint ?? fromMatch?.surface ?? decision?.surface ?? "dark") as SurfaceId;
  let accent: AccentId = (req.accent_hint ?? fromMatch?.accent ?? decision?.accent ?? "orange") as AccentId;
  const validBgTypes: BgType[] = ["glow", "blobs", "grid", "lines", "noise", "bignumber", "paper"];
  const rawBg = (fromMatch?.bgType ?? decision?.bg_type) as BgType | undefined;
  const bgType: BgType = (rawBg && validBgTypes.includes(rawBg)) ? rawBg : "glow";

  // Enforce surface/accent compatibility — if LLM picked a bad combo, snap to a safe one
  const safeAccents = SAFE_ACCENTS_BY_SURFACE[surface] ?? [];
  if (safeAccents.length > 0 && !safeAccents.includes(accent)) {
    accent = safeAccents[0];
  }

  // Build the slide sequence. If a matched format provided one, prefer it.
  // Otherwise adapt from the recipe's canonical sequence.
  const sequence: SlideType[] =
    matchedFormat?.sequence && matchedFormat.sequence.length >= totalSlides
      ? matchedFormat.sequence.slice(0, totalSlides)
      : adaptSequence(RECIPES[recipe], totalSlides);

  // Merge intents from LLM (if any) with fallback intents
  const intents = (decision?.slide_intents ?? []).slice(0, totalSlides);
  const defaultIntents = defaultIntentsForSequence(sequence, req.goal);
  const finalIntents: string[] = [];
  for (let i = 0; i < totalSlides; i++) {
    finalIntents.push((intents[i] && intents[i].trim()) ? intents[i] : defaultIntents[i]);
  }

  const slidePlan = sequence.map((type: SlideType, i: number) => ({
    index: i,
    type,
    intent: finalIntents[i],
  }));

  return {
    goal: req.goal,
    research: req.research ?? "",
    total_slides: totalSlides,
    recipe,
    style_preset_id: `${font}-${surface}-${accent}`,
    font_id: font,
    surface_id: surface,
    accent_id: accent,
    format_id: format,
    bg_type: bgType,
    slide_plan: slidePlan,
    matched_format: matchedFormat
      ? { id: matchedFormat.id, version: matchedFormat.version, score: matchedFormat.score }
      : null,
  };
}

// -----------------------------------------------------------------------------
// tryMatchFormat — consult D1 `formats` and pick the best candidate.
// Returns null if no strong match (score < threshold) or on any error.
// -----------------------------------------------------------------------------
async function tryMatchFormat(
  env: Env,
  req: CarouselRequest,
): Promise<
  | {
      id: string;
      version: number;
      score: number;
      sequence: SlideType[];
      preset: {
        font: FontId;
        surface: SurfaceId;
        accent: AccentId;
        bgType: BgType;
        recipe: RecipeId;
      };
    }
  | null
> {
  const jtbd = inferJobToBeDone(req.goal);
  const tags = inferTags(req.goal);
  const candidates = await findFormats(env, {
    job_to_be_done: jtbd,
    recipe_id: req.recipe_hint,
    tags_any: tags,
    owner_user_id: req.user_id,
    language: "en",
    limit: 4,
  });
  if (!candidates || candidates.length === 0) return null;
  const top = candidates[0] as FormatRow;
  const score = 1.0; // findFormats already sorts by score; top is best
  try {
    const preset = JSON.parse(top.style_preset) as {
      font?: FontId;
      surface?: SurfaceId;
      accent?: AccentId;
      bgType?: BgType;
      format?: FormatId;
    };
    const sequence = JSON.parse(top.slides) as SlideType[];
    return {
      id: top.id,
      version: top.version,
      score,
      sequence,
      preset: {
        font: preset.font ?? "clean",
        surface: preset.surface ?? "dark",
        accent: preset.accent ?? "orange",
        bgType: (preset.bgType as BgType) ?? "glow",
        recipe: top.recipe_id,
      },
    };
  } catch {
    return null;
  }
}

// Tiny heuristic — replace with embeddings later.
function inferJobToBeDone(goal: string): JobToBeDone | undefined {
  const g = goal.toLowerCase();
  if (/\b(vs|versus|compare|comparison|bad\s*vs\s*good)\b/.test(g)) return "comparison";
  if (/\b(case study|replaced|how i|i built|saved \$)/.test(g)) return "case_study";
  if (/\b(\d+\s+(ways|reasons|rules|steps|tools|lessons|hacks|tips)|top\s*\d+)\b/.test(g)) return "listicle";
  if (/\b(how to|tutorial|guide|step by step)\b/.test(g)) return "tutorial";
  if (/\b(launch|announcing|announcement|releasing|now live|introducing)\b/.test(g)) return "announcement";
  if (/\b(what is|explained|breakdown|deep dive)\b/.test(g)) return "explainer";
  return undefined;
}

function inferTags(goal: string): string[] {
  const g = goal.toLowerCase();
  const tags: string[] = [];
  if (/\b(claude|anthropic|ai|llm|chatgpt|gemini)\b/.test(g)) tags.push("ai_tone");
  if (/\b(sales|revenue|pipeline|outbound|cold email)\b/.test(g)) tags.push("sales_tone");
  if (/\b(founder|saas|startup|bootstrap)\b/.test(g)) tags.push("founder_tone");
  if (/\b(dev|engineer|code|coding|software)\b/.test(g)) tags.push("dev_tone");
  if (/\b(design|ui|ux|brand|visual)\b/.test(g)) tags.push("design_tone");
  return tags;
}

function defaultIntentsForSequence(seq: SlideType[], goal: string): string[] {
  return seq.map((type, i) => {
    const isFirst = i === 0;
    const isLast = i === seq.length - 1;
    switch (type) {
      case "hook": return `Open with a bold promise or tension tied to "${goal}" in 2-3 lines max.`;
      case "body": return isLast ? `Close with a one-line statement that ties everything back to "${goal}".` : `Teach ONE specific idea inside "${goal}" with a concrete detail.`;
      case "list": return `3-5 specific items that unpack "${goal}" — each item max 10 words.`;
      case "checklist": return `3-5 checkboxable actions the reader can do today.`;
      case "stats": return `1-3 real numbers that prove the claim (skip if no real data available).`;
      case "number": return `One hero number with a single-line context — only if a real number exists.`;
      case "quote": return `A short quote (from the user's own words or attributed). Skip attribution if invented.`;
      case "process": return `3-5 sequential steps with a short title + one-line description each.`;
      case "comparison": return `Before vs After — 3 items per column.`;
      case "cta": return `One-sentence call-to-action and handle/URL.`;
    }
  });
}
