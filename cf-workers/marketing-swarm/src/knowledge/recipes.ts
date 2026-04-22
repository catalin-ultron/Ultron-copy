// ============================================================
// Carousel recipes — pacing tracks from frontend-carousel
// best-practices.md. Each recipe is a named narrative structure
// with a slide sequence. Director picks ONE per carousel.
// ============================================================

import type { Recipe, RecipeId, SlideType } from "../types.js";

export const RECIPES: Record<RecipeId, Recipe> = {
  teach: {
    id: "teach",
    name: "Teach",
    description: "Educational listicle: hook, core statement, steps/items, proof, quote, close. Use for 'how to', 'X things I learned', 'N rules'.",
    sequence: ["hook", "body", "list", "stats", "body", "number", "quote", "cta"],
    tone: "calm instructor, concrete, actionable",
  },
  story: {
    id: "story",
    name: "Story",
    description: "Narrative arc: hook, before state, turning point, after state, comparison, resolution. Use for case studies, personal turnarounds.",
    sequence: ["hook", "body", "number", "body", "comparison", "body", "cta"],
    tone: "personal, reflective, specific",
  },
  data: {
    id: "data",
    name: "Data",
    description: "Evidence-first: hook, hero stat, context, breakdown, story, big statement, close. Use when the headline IS a number.",
    sequence: ["hook", "stats", "body", "number", "list", "body", "cta"],
    tone: "analytical, precise, numbers-forward",
  },
  contrarian: {
    id: "contrarian",
    name: "Contrarian",
    description: "Challenges conventional wisdom: hook, bold claim, proof, comparison (their way vs yours), evidence, quote, callback. Use for 'everyone is wrong about X'.",
    sequence: ["hook", "body", "comparison", "list", "quote", "body", "cta"],
    tone: "confident, direct, pattern-breaking",
  },
  listicle: {
    id: "listicle",
    name: "Listicle",
    description: "Skill/tool/method stack: hook, overview, N feature slides (process or body), total summary, close. Use for 'N things', 'my stack', tool breakdowns.",
    sequence: ["hook", "body", "process", "checklist", "stats", "quote", "cta"],
    tone: "helpful expert, specific, no fluff",
  },
};

// ============================================================
// Trim/extend a recipe sequence to match requested slide count.
// Preserves hook (first) and cta (last), trims or pads middle.
// ============================================================
export function adaptSequence(recipe: Recipe, targetCount: number): SlideType[] {
  const seq = [...recipe.sequence];
  if (seq.length === targetCount) return seq;

  const hook = seq[0];
  const cta = seq[seq.length - 1];
  const middle = seq.slice(1, -1);
  const needed = targetCount - 2;

  if (needed <= 0) {
    return [hook, cta].slice(0, targetCount);
  }

  if (middle.length > needed) {
    // Trim from center — keep variety
    const keep: SlideType[] = [];
    const step = middle.length / needed;
    for (let i = 0; i < needed; i++) {
      keep.push(middle[Math.floor(i * step)]);
    }
    return [hook, ...keep, cta];
  }

  // Need to pad — cycle through middle, respecting adjacency
  const padded: SlideType[] = [...middle];
  const fillers: SlideType[] = ["body", "list", "number", "quote", "checklist"];
  let fi = 0;
  while (padded.length < needed) {
    const candidate = fillers[fi % fillers.length];
    const last = padded[padded.length - 1];
    if (candidate !== last) padded.push(candidate);
    fi++;
    if (fi > 30) break;
  }
  return [hook, ...padded.slice(0, needed), cta];
}

// ============================================================
// Adjacency check — no two same types back-to-back.
// Returns violations for use in Enforcer.
// ============================================================
export function checkAdjacency(sequence: SlideType[]): string[] {
  const violations: string[] = [];
  for (let i = 1; i < sequence.length; i++) {
    if (sequence[i] === sequence[i - 1]) {
      violations.push(`ADJACENCY: slides ${i} and ${i + 1} are both '${sequence[i]}' — never repeat the same slide type`);
    }
  }
  // 8+ slide decks need at least one stats or number slide
  if (sequence.length >= 8) {
    const hasData = sequence.some((s) => s === "stats" || s === "number");
    if (!hasData) violations.push(`DATA: 8+ slide carousels need at least one stats or number slide`);
  }
  return violations;
}
