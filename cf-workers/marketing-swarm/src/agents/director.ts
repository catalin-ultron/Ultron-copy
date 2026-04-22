import type {
  Env, CarouselRequest, DirectorBrief, RecipeId,
  FontId, SurfaceId, AccentId, FormatId, BgType, SlideType,
} from "../types.js";
import { RECIPES, adaptSequence } from "../knowledge/recipes.js";
import { SAFE_ACCENTS_BY_SURFACE } from "../knowledge/presets.js";
import { buildDirectorPrompt } from "../knowledge/skill-rules.js";

const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

export async function runDirector(env: Env, req: CarouselRequest): Promise<DirectorBrief> {
  const totalSlides = Math.min(Math.max(req.slides ?? 6, 4), 10);
  const format: FormatId = req.format ?? "instagram-square";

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

  // Fall back to sensible defaults if LLM fails or returns garbage
  const recipe: RecipeId = (decision?.recipe && RECIPES[decision.recipe]) ? decision.recipe : "teach";
  const font: FontId = (decision?.font ?? req.font_hint ?? "clean") as FontId;
  const surface: SurfaceId = (decision?.surface ?? req.surface_hint ?? "dark") as SurfaceId;
  let accent: AccentId = (decision?.accent ?? req.accent_hint ?? "orange") as AccentId;
  const validBgTypes: BgType[] = ["glow", "blobs", "grid", "lines", "noise", "bignumber", "paper"];
  const rawBg = decision?.bg_type as BgType | undefined;
  const bgType: BgType = (rawBg && validBgTypes.includes(rawBg)) ? rawBg : "glow";

  // Enforce surface/accent compatibility — if LLM picked a bad combo, snap to a safe one
  const safeAccents = SAFE_ACCENTS_BY_SURFACE[surface] ?? [];
  if (safeAccents.length > 0 && !safeAccents.includes(accent)) {
    accent = safeAccents[0];
  }

  // Build the slide sequence from recipe, adapted to requested length
  const sequence = adaptSequence(RECIPES[recipe], totalSlides);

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
  };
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
