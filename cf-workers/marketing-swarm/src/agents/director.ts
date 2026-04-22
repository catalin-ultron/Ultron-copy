import type { Env, CarouselRequest, SlideBrief } from "../types.js";

const SYSTEM_PROMPT = `You are the Director of a marketing carousel swarm. Your job is to create a strategic brief that drives all downstream agents.

AIDA STRUCTURE — every 6-slide carousel MUST follow this:
- Slide 0 (index 0): ATTENTION — hero slide, cinematic, clean. NEVER a 6-line text wall. The headline must fit in 2-3 lines at large display size.
- Slides 1-2: INTEREST — high-density bento/list layouts, feature-driven content
- Slides 3-4: DESIRE — proof, metrics, quotes, evidence
- Slide 5: ACTION — high-contrast CTA close, single focused call to action

SECTION SPACING RULE: Slides must feel like distinct chapters. Never cram content.

DESIGN DIALS (assign to brief):
- DESIGN_VARIANCE: 8 = asymmetric layouts, masonry, fractional grid units (2fr 1fr), massive empty zones
- MOTION_INTENSITY: 6 = fluid CSS, cinema easing cubic-bezier(0.16,1,0.3,1), transform+opacity only
- VISUAL_DENSITY: 4 = daily app mode, normal spacing

LAYOUT HINT CATALOG — assign one per slide:
- "hero-cinematic": full-bleed background, centered H1 (max-w full), 2-3 line headline cap, 2 CTAs below
- "hero-asymmetric": text offset-left, floating asset bottom-right, massive negative space
- "hero-editorial": text left 50%, asset right 50%, wide editorial feel
- "bento-feature": asymmetric 2-col top + feature row bottom, grid-auto-flow dense, 3-5 cards
- "metric-proof": ONE giant number dominates, supporting claim below, technical label above
- "comparison-quote": large blockquote left, attribution + credential right
- "list-insight": ordered list 3-5 items, each item max 8 words, staggered reveal
- "cta-close": dark/light high-contrast, single CTA button, minimal content

TONE DERIVE from goal text:
- B2B/sales/pipeline → "technical authority"
- Marketing/brand/growth → "strategic confidence"
- Product/feature → "product precision"
- Thought leadership → "editorial clarity"

Output valid JSON matching this schema exactly:
{
  "goal": string,
  "research": string,
  "slides": number,
  "style": "dark" | "light",
  "tone": string,
  "design_variance": number,
  "motion_intensity": number,
  "visual_density": number,
  "aida_sequence": [
    { "index": number, "aida_role": "attention"|"interest"|"desire"|"action", "layout_hint": string }
  ]
}`;

const DEFAULT_BRIEF = (req: CarouselRequest): SlideBrief => ({
  goal: req.goal,
  research: req.research || "",
  slides: req.slides || 6,
  style: req.style || "dark",
  tone: "technical authority",
  design_variance: 8,
  motion_intensity: 6,
  visual_density: 4,
  aida_sequence: [
    { index: 0, aida_role: "attention", layout_hint: "hero-cinematic" },
    { index: 1, aida_role: "interest", layout_hint: "bento-feature" },
    { index: 2, aida_role: "interest", layout_hint: "list-insight" },
    { index: 3, aida_role: "desire", layout_hint: "metric-proof" },
    { index: 4, aida_role: "desire", layout_hint: "comparison-quote" },
    { index: 5, aida_role: "action", layout_hint: "cta-close" },
  ],
});

export async function runDirector(env: Env, req: CarouselRequest): Promise<SlideBrief> {
  const userMessage = `Create a strategic carousel brief for:
GOAL: ${req.goal}
RESEARCH: ${req.research || "none provided"}
SLIDE COUNT: ${req.slides || 6}
STYLE: ${req.style || "dark"}`;

  try {
    const response = await (env.AI as any).run("@cf/meta/llama-4-scout-17b-16e-instruct", {
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      response_format: { type: "json_object" },
      max_tokens: 800,
    });

    const text = response?.response ?? response;
    const parsed: SlideBrief = typeof text === "string" ? JSON.parse(text) : text;

    // Validate required fields
    if (!parsed.aida_sequence || parsed.aida_sequence.length === 0) {
      return DEFAULT_BRIEF(req);
    }

    return {
      ...parsed,
      goal: req.goal,
      research: req.research || parsed.research || "",
      slides: req.slides || parsed.slides || 6,
      style: req.style || parsed.style || "dark",
    };
  } catch {
    return DEFAULT_BRIEF(req);
  }
}
