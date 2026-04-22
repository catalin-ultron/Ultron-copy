// ============================================================
// Shared template primitives used by all slide renderers
// ============================================================

import type { StylePreset, SlideData } from "../types.js";

/** HTML-escape user-supplied text (only the text content, not attribute values). */
export function esc(s: string | undefined | null): string {
  if (!s) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Inline a highlight span on ONE occurrence of the highlight phrase inside text. */
export function renderWithHighlight(
  text: string | undefined,
  highlight: string | undefined,
  highlightColor: string,
  style: "default" | "italic-box" = "default",
): string {
  const safe = esc(text);
  if (!highlight) return safe;
  const safeHl = esc(highlight);
  // Case-insensitive first match
  const re = new RegExp(`(${safeHl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i");
  if (style === "italic-box") {
    return safe.replace(
      re,
      `<span class="hl-box">$1</span>`,
    );
  }
  return safe.replace(re, `<span class="hl">$1</span>`);
}

export function highlightCss(preset: StylePreset): string {
  return `
    .hl { color: ${preset.highlightColor}; }
    .hl-box {
      font-family: 'Playfair Display', Georgia, serif;
      font-style: italic;
      font-weight: 700;
      background: ${preset.highlightColor};
      color: #FAFAFA;
      padding: 0 0.22em;
      border-radius: 6px;
      text-transform: none;
      letter-spacing: -0.01em;
      white-space: nowrap;
      -webkit-box-decoration-break: clone;
      box-decoration-break: clone;
    }
  `;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  const full = h.length === 3
    ? h.split("").map((c) => c + c).join("")
    : h;
  return {
    r: parseInt(full.substring(0, 2), 16),
    g: parseInt(full.substring(2, 4), 16),
    b: parseInt(full.substring(4, 6), 16),
  };
}

/** Background decoration CSS/HTML based on bgType. Kept subtle per anti-AI rules. */
export function bgDecorationHtml(preset: StylePreset): string {
  const rgb = hexToRgb(preset.accentColor);
  const rgbA = (a: number) => `rgba(${rgb.r},${rgb.g},${rgb.b},${a})`;

  switch (preset.bgType) {
    case "grid":
      return `<div class="bg-deco bg-grid"></div>`;
    case "lines":
      return `<div class="bg-deco bg-lines"></div>`;
    case "noise":
      return `<div class="bg-deco bg-noise"></div>`;
    case "paper":
      return `<div class="bg-deco bg-paper"></div>`;
    case "bignumber":
      return ``; // handled per-slide
    case "glow":
    case "blobs":
    case "none":
    default:
      return "";
  }
}

export function bgDecorationCss(preset: StylePreset): string {
  const rgb = hexToRgb(preset.accentColor);
  const rgbA = (a: number) => `rgba(${rgb.r},${rgb.g},${rgb.b},${a})`;
  return `
    .bg-deco {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 0;
    }
    .bg-grid {
      background-image:
        linear-gradient(to right, ${rgbA(0.04)} 1px, transparent 1px),
        linear-gradient(to bottom, ${rgbA(0.04)} 1px, transparent 1px);
      background-size: 48px 48px;
    }
    .bg-lines {
      background-image: repeating-linear-gradient(
        to bottom, transparent 0, transparent 119px, ${rgbA(0.05)} 119px, ${rgbA(0.05)} 120px
      );
    }
    .bg-noise {
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='512' height='512' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E");
      background-size: 256px 256px;
      opacity: 0.5;
    }
    .bg-paper {
      background-image: repeating-linear-gradient(
        to bottom, transparent 0, transparent 63px, ${rgbA(0.08)} 63px, ${rgbA(0.08)} 64px
      );
    }
  `;
}

export function slideCounterHtml(current: number, total: number, color: string): string {
  const dots = Array.from({ length: total }, (_, i) => {
    const active = i === current;
    const width = active ? 24 : 8;
    const opacity = active ? 1 : 0.3;
    return `<span class="dot" style="width:${width}px;opacity:${opacity};background:${color}"></span>`;
  }).join("");
  return `<div class="slide-counter">${dots}</div>`;
}

export function slideCounterCss(): string {
  return `
    .slide-counter {
      position: absolute;
      bottom: 60px;
      left: 0;
      right: 0;
      display: flex;
      justify-content: center;
      gap: 8px;
      z-index: 3;
    }
    .slide-counter .dot {
      display: inline-block;
      height: 8px;
      border-radius: 4px;
    }
  `;
}

export function badgeHtml(text: string | undefined, preset: StylePreset): string {
  if (!text) return "";
  return `<div class="badge">${esc(text)}</div>`;
}

export function badgeCss(preset: StylePreset): string {
  return `
    .badge {
      display: inline-block;
      align-self: flex-start;
      font-family: ${preset.fontFamily};
      font-size: 26px;
      font-weight: 800;
      padding: 10px 22px;
      border: 3px solid ${preset.accentColor};
      color: ${preset.accentColor};
      text-transform: uppercase;
      letter-spacing: 0.12em;
      margin-bottom: 40px;
      border-radius: 6px;
      position: relative;
      z-index: 2;
    }
  `;
}

export function titleHtml(data: SlideData, preset: StylePreset): string {
  if (!data.title) return "";
  const withHl = renderWithHighlight(data.title, data.highlight, preset.highlightColor, data.highlightStyle);
  return `<h2 class="slide-title">${withHl}</h2><div class="title-divider"></div>`;
}

export function titleCss(preset: StylePreset): string {
  return `
    .slide-title {
      font-family: ${preset.fontFamily};
      font-size: 44px;
      font-weight: 800;
      color: ${preset.accentColor};
      text-transform: uppercase;
      letter-spacing: 0.06em;
      line-height: 1.1;
      margin: 0 0 28px 0;
      position: relative;
      z-index: 2;
      text-wrap: balance;
    }
    .title-divider {
      width: 96px;
      height: 4px;
      background: ${preset.accentColor};
      opacity: 0.6;
      margin-bottom: 64px;
      position: relative;
      z-index: 2;
    }
  `;
}

/** Choose adaptive hook font size based on char count + line count + longest line. */
export function adaptiveHookSize(text: string): number {
  const chars = text.replace(/\n/g, "").length;
  const lines = text.split("\n").length;
  const maxLineLen = Math.max(...text.split("\n").map((l) => l.length));

  let byChars = 170;
  if (chars > 70) byChars = 104;
  else if (chars > 50) byChars = 120;
  else if (chars > 30) byChars = 140;
  else if (chars > 20) byChars = 156;

  let byLines = 170;
  if (lines > 4) byLines = 104;
  else if (lines > 3) byLines = 120;
  else if (lines > 2) byLines = 144;

  let byMax = 170;
  if (lines > 1) {
    if (maxLineLen > 14) byMax = 88;
    else if (maxLineLen > 12) byMax = 108;
    else if (maxLineLen > 10) byMax = 124;
    else if (maxLineLen > 8) byMax = 140;
  }
  return Math.min(byChars, byLines, byMax);
}

/** Choose adaptive body font size. */
export function adaptiveBodySize(text: string): number {
  const chars = text.replace(/\n/g, "").length;
  const lines = text.split("\n").length;
  let byChars = 88;
  if (chars > 160) byChars = 48;
  else if (chars > 120) byChars = 56;
  else if (chars > 80) byChars = 64;
  else if (chars > 40) byChars = 76;

  let byLines = 88;
  if (lines > 6) byLines = 48;
  else if (lines > 5) byLines = 54;
  else if (lines > 4) byLines = 62;
  else if (lines > 3) byLines = 72;

  return Math.min(byChars, byLines);
}

/** Base CSS (reset + html/body + fonts) for every slide. */
export function baseCss(preset: StylePreset): string {
  const bg = preset.bgGradient ?? preset.bg;
  return `
    ${preset.googleImport}
    @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,700&display=swap');
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${preset.format.w}px;
      height: ${preset.format.h}px;
      overflow: hidden;
      background: ${bg};
      font-family: ${preset.fontFamily};
      color: ${preset.textColor};
      -webkit-font-smoothing: antialiased;
      text-rendering: geometricPrecision;
    }
    .slide {
      position: relative;
      width: ${preset.format.w}px;
      height: ${preset.format.h}px;
      background: ${bg};
      padding: 80px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      overflow: hidden;
    }
  `;
}

/** Wrap inner HTML in a full HTML document with shared base styles. */
export function htmlDoc(preset: StylePreset, innerCss: string, innerHtml: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
${baseCss(preset)}
${bgDecorationCss(preset)}
${slideCounterCss()}
${badgeCss(preset)}
${titleCss(preset)}
${highlightCss(preset)}
${innerCss}
</style>
</head>
<body>
${innerHtml}
</body>
</html>`;
}
