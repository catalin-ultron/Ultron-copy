import type { Env, SlideCopy, AidaSlot, LibrarianOutput, FontPairing } from "../types.js";

// Font pairings indexed by tone keyword — from ui-ux-pro-max typography.csv
const FONT_PAIRINGS: Record<string, FontPairing> = {
  "technical authority": {
    heading: "Outfit",
    body: "Manrope",
    google_import: "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');",
  },
  "strategic confidence": {
    heading: "Outfit",
    body: "Work Sans",
    google_import: "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Work+Sans:wght@300;400;500;600;700&display=swap');",
  },
  "product precision": {
    heading: "Outfit",
    body: "Manrope",
    google_import: "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');",
  },
  "editorial clarity": {
    heading: "Outfit",
    body: "Work Sans",
    google_import: "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Work+Sans:wght@300;400;500;600;700&display=swap');",
  },
  default: {
    heading: "Outfit",
    body: "Manrope",
    google_import: "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');",
  },
};

// Color accents by layout — from ui-ux-pro-max colors.csv (B2B/SaaS/dark mode palettes)
const ACCENT_BY_TEMPLATE: Record<string, string> = {
  "hero-cinematic": "#FF8918",
  "hero-asymmetric": "#FF8918",
  "hero-editorial": "#FF8918",
  "bento-feature": "#DA4E24",
  "metric-proof": "#FF8918",
  "comparison-quote": "#DA4E24",
  "list-insight": "#FF8918",
  "cta-close": "#FF8918",
};

// Template compatibility by layout hint
const TEMPLATE_BY_LAYOUT: Record<string, { primary: string; fallback: string }> = {
  "hero-cinematic": { primary: "hero-cinematic", fallback: "hero-editorial" },
  "hero-asymmetric": { primary: "hero-asymmetric", fallback: "hero-cinematic" },
  "hero-editorial": { primary: "hero-editorial", fallback: "hero-cinematic" },
  "bento-feature": { primary: "bento-feature", fallback: "list-insight" },
  "metric-proof": { primary: "metric-proof", fallback: "bento-feature" },
  "comparison-quote": { primary: "comparison-quote", fallback: "metric-proof" },
  "list-insight": { primary: "list-insight", fallback: "bento-feature" },
  "cta-close": { primary: "cta-close", fallback: "hero-cinematic" },
};

// Icon suggestions by semantic content keywords
function suggestIcons(copy: SlideCopy): string[] {
  const text = [copy.headline, copy.subhead, copy.body, ...(copy.items || [])].join(" ").toLowerCase();
  const icons: string[] = [];

  if (text.match(/pipeline|funnel|flow|lead/)) icons.push("git-branch-plus", "filter");
  if (text.match(/revenue|money|dollar|cost|price/)) icons.push("trending-up", "dollar-sign");
  if (text.match(/data|metric|number|stat|analytic/)) icons.push("bar-chart-3", "activity");
  if (text.match(/team|people|user|customer|client/)) icons.push("users", "user-check");
  if (text.match(/time|speed|fast|slow|delay/)) icons.push("clock", "zap");
  if (text.match(/error|fail|bug|broken|fix/)) icons.push("alert-triangle", "x-circle");
  if (text.match(/success|win|grow|scale|launch/)) icons.push("rocket", "trending-up");
  if (text.match(/security|protect|safe|risk/)) icons.push("shield-check", "lock");
  if (text.match(/ai|machine|model|train|predict/)) icons.push("cpu", "sparkles");
  if (text.match(/connect|integrate|sync|api/)) icons.push("link-2", "plug-zap");

  // Default icons if nothing matched
  if (icons.length === 0) icons.push("arrow-right", "check-circle", "star");

  return Array.from(new Set(icons)).slice(0, 4);
}

export async function runLibrarian(
  _env: Env,
  copies: SlideCopy[],
  slots: AidaSlot[],
  tone: string
): Promise<LibrarianOutput[]> {
  const fontPairing = FONT_PAIRINGS[tone] ?? FONT_PAIRINGS.default;

  return copies.map((copy, i) => {
    const slot = slots[i] ?? slots[slots.length - 1];
    const layoutHint = slot.layout_hint;
    const templates = TEMPLATE_BY_LAYOUT[layoutHint] ?? { primary: layoutHint, fallback: "hero-cinematic" };

    return {
      slide_index: copy.index,
      recommended_template: templates.primary,
      fallback_template: templates.fallback,
      style_keywords: ["dark", "minimal", "editorial"],
      suggested_icons: suggestIcons(copy),
      color_accent: ACCENT_BY_TEMPLATE[templates.primary] ?? "#FF8918",
      font_pairing: fontPairing,
    };
  });
}
