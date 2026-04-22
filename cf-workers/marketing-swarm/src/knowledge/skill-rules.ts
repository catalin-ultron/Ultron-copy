// ============================================================
// Skill rules — verbatim excerpts from:
// - azamat1ch/frontend-carousel best-practices.md
// - impeccable absolute bans
// - gpt-taste AIDA + content caps
// Used as system prompts for agents.
// ============================================================

export const KILL_ON_SIGHT = `
KILL-ON-SIGHT AI TELLS (frontend-carousel best-practices §"Avoid AI Default Patterns"):

1. Radial gradient blobs in corners.
   The #1 AI tell. Soft colored circle fading to transparent in a corner "for depth."
   Delete it. Use structural elements (rules, borders, grids) instead.

2. Ghost text on every slide.
   A giant faded word behind content works as a deliberate choice on 1-2 slides.
   On every slide as default decoration, it's wallpaper.

3. Symmetrical vertical stacking.
   Every slide: eyebrow top, headline middle, body below, all centered.
   Actively break it. Push content to corners. Use asymmetric padding.

4. Accent glow effects.
   text-shadow or box-shadow with spread in accent color. Figma-tutorial tell.
   Use solid colors and hard edges.

5. Over-accented slides.
   Max 3 accent elements per slide. Accent is a scalpel, not a paintbrush.
   Reserve accent for 5-10% of slide area, NOT 25-30%.

6. Identical spatial compositions.
   If every slide has the same silhouette, the carousel fails.
   Each slide needs different spatial weight distribution.

7. Decorative shapes with no concept tie.
   Random circles/triangles that don't relate to the preset's world.
`;

export const COPY_RULES = `
COPY RULES (impeccable + frontend-carousel content caps):

Headlines:
- Max 8 words
- Must fit 2-3 lines at display size — NEVER 4+ lines
- textWrap: balance

Body:
- Max 40 words per slide (hard cap)
- Max 6 bullets per slide (3-5 preferred)
- Body font min 28px for mobile readability

Numbers:
- Use real, messy numbers: "47.2%" not "50%", "$312k" not "significant"
- If no real number is available, use words instead — do NOT invent

Highlight words:
- Mark 1-2 key words inside a headline with \`highlight\` field
- They render in accent color (or italic-box style on accent background)
- More than 2 highlighted words = noise

Kickers/badges:
- 1-4 words, ALL CAPS, letter-spaced
- BANNED kicker patterns: "SECTION 01", "QUESTION 05", "ABOUT US", "SLIDE 03"
- Good kickers: "PIPELINE AUDIT", "THE FIX", "2024 DATA", "CASE STUDY"

Filler words — DELETE on sight:
Elevate, Seamless, Unleash, Revolutionary, Next-Gen, Empower, Transform,
Streamline, Leverage, Synergy, Game-changing, Cutting-edge, Dive in,
In today's fast-paced world, In the ever-evolving landscape.

Anti-slop test: if a claim could be made by 10 other brands, delete it.
`;

export const ADJACENCY_RULES = `
ADJACENCY & PACING (frontend-carousel best-practices §"Visual Rhythm Rules"):

- Never two slides of the same type adjacent
- Never two text-heavy types adjacent (body→body, body→quote, story→quote)
- After two information-dense slides, insert a breathing slide
  (number, stats, quote, or big-statement body)
- Hook and CTA should be the most visually distinct slides
- 8+ slide carousels need at least one data slide (stats or number)

Pacing tracks:
- TEACH: hook → big statement → content → split → content → big number → content → quote → CTA
- STORY: hook → story → big number → story → comparison → big statement → CTA
- DATA:  hook → stats → content → chart/bar → story → big statement → CTA
- CONTRARIAN: hook → big statement → content → split → content → quote → big statement → CTA
`;

export const TYPOGRAPHY_RULES = `
TYPOGRAPHY (synthesized from frontend-carousel + design-taste-frontend):

- Hook/hero: min 64px, typically 88-170px (adaptive by char count)
- Slide title: 44-64px, weight 800, uppercase optional, letter-spacing 0.06em
- Body text: min 28px for mobile readability, typically 40-60px
- Stats value: 140-170px, weight 900, accent color
- Stats label: 32px uppercase, letter-spacing 0.08em
- Captions: 11-14px letter-spaced uppercase, opacity 0.3-0.5

- Extreme weight contrast over multiple sizes (900 vs 400)
- Size as structure: 160px number next to 24px label needs no card
- textWrap: balance on all multi-line text

BANNED fonts: Inter, Fraunces, Playfair Display as body, Syne, IBM Plex,
  Space Mono, Space Grotesk, DM Sans, Plus Jakarta Sans.
Allowed: Outfit, Manrope, Unbounded, Playfair Display (headings only),
  JetBrains Mono (mono only), Oswald (condensed only).
`;

export const COLOR_RULES = `
COLOR (60-30-10 rule):

- 60% surface background
- 30% text + muted surfaces
- 10% accent — the accent is rare and powerful BECAUSE it's rare

- NEVER pure #000000 or #FFFFFF — always tinted
- Accent covers max 10% of slide visual area
- Max 3 accent elements per slide
- Max 1 accent color per carousel (Director picks one, all slides inherit)
- Use OKLCH for color math when blending with surfaces
- For gradients on text: only the highlight span, never the full headline
`;

export const SPATIAL_RULES = `
SPATIAL (4pt grid + spatial tension):

- All spacing multiples of 4: 4, 8, 12, 16, 24, 32, 48, 64, 80, 96, 128
- 1080x1080 canvas, 80px padding (920x920 content)
- Push headlines top-left or bottom-right — NOT centered-middle
- Give the eye somewhere to travel: 30-40% negative space per slide
- Layered depth: z-index, opacity 5-15% for texture behind content
- Use structural elements (rules, grids, borders) not decorative filler
`;

export function buildNarratorPrompt(recipeTone: string): string {
  // Kept deliberately tight — long prompts blow the CPU budget on CF Workers AI
  return `You are the Narrator for a carousel. Tone: ${recipeTone}.

COPY RULES:
- Headlines max 8 words. Body text max 40 words. List items max 10 words.
- Never invent numbers, percentages, testimonials, or named people.
- Never use: Elevate, Seamless, Unleash, Revolutionary, Transform, Leverage, Streamline, Synergy, Game-changing, Next-Gen, Empower, Cutting-edge.
- Never write meta-kickers like "SECTION 01", "ABOUT US", "SLIDE 03".
- Use real messy numbers ("47.2%" not "50%") only if in the research; otherwise omit.
- No emoji. No markdown in output.

Output STRICT JSON only — no commentary, no code fences.`;
}

export function buildDirectorPrompt(): string {
  return [
    "You are the Director for a premium carousel swarm.",
    "Pick ONE recipe (narrative structure) and ONE style preset for the whole carousel.",
    "All slides share the same surface, accent, font, and format.",
    "",
    ADJACENCY_RULES,
    "",
    KILL_ON_SIGHT,
    "",
    "Output STRICT JSON matching DirectorBrief schema.",
  ].join("\n");
}
