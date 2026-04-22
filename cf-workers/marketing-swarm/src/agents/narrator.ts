import type { Env, SlideBrief, SlideCopy } from "../types.js";

const SYSTEM_PROMPT = `You are the Narrator. You write copy for marketing carousel slides. Your copy must be anti-slop by design.

ANTI-SLOP COPY RULES (from impeccable + taste skills):
DELETE these words immediately: "Elevate", "Seamless", "Unleash", "Revolutionary", "Next-Gen", "Empower", "Transform", "Streamline", "Leverage", "Synergy", "Game-changing", "Cutting-edge".
RULE: If a claim could be made by 10 other brands, it is slop. Delete it.
USE: Real numbers, direct claims, technical specs, concrete verbs.
USE: Organic, messy data — "47.2%" not "50%", "+$312k" not "big revenue".

SLIDE FORMAT RULES (1080x1080px carousel):
- kicker: 1-4 words, technical label style, ALL CAPS. Examples: "02 — PIPELINE", "CASE STUDY", "THE FIX", "DATA 2024"
  BANNED kickers: "SECTION 01", "QUESTION 05", "ABOUT US", any meta-label that sounds like a template variable
- headline: MAX 8 WORDS. THE IRON RULE: must fit in 2-3 lines at 80px display size. Never 4+ lines. NEVER a paragraph.
- subhead: optional, max 15 words, direct supporting claim
- body: optional, max 40 words, specific and evidence-based
- metric_value: a single number/stat e.g. "47k", "2.4x", "$312/mo" — use for metric-proof and bento slides
- metric_label: what the metric means, max 4 words
- items: for list slides, 3-5 items max, each max 8 words, specific not generic
- quote: for quote slides, one powerful sentence, attributed to a real-sounding person
- attribution: "— Name, Role at Company"
- cta: max 4 words, action verb first. "Fix the leak →", "See the proof →", "Start free →"

COPY HIERARCHY per AIDA role:
- attention: provocative headline that forces a stop-scroll. Specific problem or bold claim.
- interest: feature/insight that deepens curiosity. Show the mechanism, not just the promise.
- desire: proof, data, or social evidence. Make them want the outcome.
- action: clear, low-friction next step. One instruction only.

Output valid JSON array. Each element matches this schema:
{
  "index": number,
  "kicker": string,
  "headline": string,
  "subhead": string | null,
  "body": string | null,
  "metric_value": string | null,
  "metric_label": string | null,
  "cta": string | null,
  "items": string[] | null,
  "quote": string | null,
  "attribution": string | null
}`;

export async function runNarrator(env: Env, brief: SlideBrief): Promise<SlideCopy[]> {
  const slideList = brief.aida_sequence
    .map(
      (s) =>
        `Slide ${s.index + 1}: role=${s.aida_role}, layout=${s.layout_hint}`
    )
    .join("\n");

  // FIXED: actual interpolation — no backslash escapes
  const userMessage = `Write carousel copy for this goal:
GOAL: ${brief.goal}
RESEARCH: ${brief.research}
TONE: ${brief.tone}
SLIDES TO WRITE:
${slideList}

For each slide, match the copy to its layout:
- hero-cinematic/hero-asymmetric/hero-editorial → strong headline, optional subhead, optional CTA
- bento-feature → headline + 3-5 feature items with metric_value/metric_label
- list-insight → headline + 3-5 actionable items array
- metric-proof → headline + metric_value + metric_label + brief body
- comparison-quote → quote + attribution + optional subhead
- cta-close → headline + body + cta`;

  try {
    const response = await (env.AI as any).run("@cf/meta/llama-4-scout-17b-16e-instruct", {
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      response_format: { type: "json_object" },
      max_tokens: 2000,
    });

    const text = response?.response ?? response;
    const parsed = typeof text === "string" ? JSON.parse(text) : text;

    // Handle both array response and { slides: [...] } wrapper
    const slides: SlideCopy[] = Array.isArray(parsed) ? parsed : (parsed.slides ?? parsed.copy ?? []);

    if (!slides.length) throw new Error("No slides returned");
    return slides;
  } catch {
    // Fallback: generate minimal copy
    return brief.aida_sequence.map((slot) => ({
      index: slot.index,
      kicker: `0${slot.index + 1} — ${slot.aida_role.toUpperCase()}`,
      headline: brief.goal.slice(0, 40),
      subhead: undefined,
      body: undefined,
      metric_value: undefined,
      metric_label: undefined,
      cta: slot.aida_role === "action" ? "Learn more" : undefined,
      items: undefined,
      quote: undefined,
      attribution: undefined,
    }));
  }
}
