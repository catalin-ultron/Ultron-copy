import type { SlideData, RenderedSlide, EnforcerResult } from "../types.js";
import { checkAdjacency } from "../knowledge/recipes.js";

const FILLER_WORDS = [
  "elevate", "seamless", "unleash", "revolutionary", "next-gen",
  "empower", "transform", "streamline", "leverage", "synergy",
  "game-changing", "cutting-edge", "dive in", "in today's", "ever-evolving",
];

const META_LABEL_RE = /\b(section|question|slide)\s+0?\d\b/i;

export function runEnforcer(
  slides: SlideData[],
  renderedHtml: string[],
): { per_slide: EnforcerResult[]; adjacency: string[] } {
  const perSlide: EnforcerResult[] = slides.map((s, i) =>
    checkOneSlide(s, renderedHtml[i] ?? ""),
  );
  const adjacency = checkAdjacency(slides.map((s) => s.type));
  return { per_slide: perSlide, adjacency };
}

function checkOneSlide(slide: SlideData, html: string): EnforcerResult {
  const violations: string[] = [];
  const warnings: string[] = [];

  // ---- HTML-level kill-on-sight ----
  // BAN: side-stripe borders > 1px
  if (/border-(?:left|right):\s*[2-9]\d*px/.test(html) || /border-(?:l|r)-[2-9]/.test(html)) {
    violations.push("BANNED: side-stripe border > 1px detected");
  }

  // BAN: gradient text (background-clip: text on a gradient)
  if (/background-clip:\s*text/i.test(html) && /linear-gradient|radial-gradient/i.test(html)) {
    violations.push("BANNED: gradient text detected");
  }

  // BAN: glow/spread shadow on the accent color (Figma tell)
  if (/text-shadow:[^;]*\d+px\s+\d+px/i.test(html) && /(rgba|#)/i.test(html)) {
    const shadows = html.match(/text-shadow:[^;]+/gi) ?? [];
    for (const sh of shadows) {
      // Heuristic: text-shadow with blur radius > 6px = glow
      const m = sh.match(/(\d+)px\s+(\d+)px\s+(\d+)px/);
      if (m && parseInt(m[3], 10) > 6) {
        violations.push("BANNED: accent glow (text-shadow blur > 6px)");
        break;
      }
    }
  }

  // BAN: pure black/white (impeccable)
  if (/#000000\b|#FFFFFF\b|#000(?![0-9A-F])|#FFF(?![0-9A-F])/i.test(html)) {
    warnings.push("WARNING: pure #000 or #FFF detected — prefer tinted values");
  }

  // BAN: Inter font
  if (/font-family:[^;]*['"]?Inter['"]?/i.test(html)) {
    violations.push("BANNED: Inter font detected (reflex_fonts_to_reject)");
  }

  // BAN: emoji in rendered HTML
  if (/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{27BF}]/u.test(html)) {
    violations.push("BANNED: emoji in output");
  }

  // ---- Copy-level checks ----
  const copyFields: string[] = [
    slide.title, slide.text, slide.badge, slide.handle,
    ...(slide.items ?? []),
    ...(slide.steps ?? []).flatMap((s) => [s.title, s.text ?? ""]),
    ...(slide.stats ?? []).flatMap((s) => [s.value, s.label]),
    ...(slide.leftItems ?? []), ...(slide.rightItems ?? []),
  ].filter(Boolean) as string[];

  const allCopy = copyFields.join(" ").toLowerCase();

  for (const w of FILLER_WORDS) {
    if (allCopy.includes(w)) {
      violations.push(`BANNED copy word: "${w}"`);
    }
  }

  // BAN: meta-labels in badges/kickers
  if (slide.badge && META_LABEL_RE.test(slide.badge)) {
    violations.push(`BANNED: meta-label badge "${slide.badge}"`);
  }

  // Content caps
  if (slide.title) {
    const words = slide.title.trim().split(/\s+/).length;
    if (words > 8) warnings.push(`Title has ${words} words (max 8 recommended)`);
  }
  if (slide.text) {
    const words = slide.text.trim().split(/\s+/).length;
    if (words > 40) warnings.push(`Text has ${words} words (max 40 hard cap)`);
  }
  if (slide.items && slide.items.length > 6) {
    warnings.push(`${slide.items.length} list items (max 6 recommended)`);
  }

  // Score
  const score = Math.max(0, 100 - violations.length * 20 - warnings.length * 5);
  const pass = violations.length === 0;

  return {
    slide_index: slide.index,
    pass,
    violations,
    warnings,
    score,
  };
}
