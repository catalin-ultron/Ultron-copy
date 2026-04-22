import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml,
  renderWithHighlight, esc,
} from "./shared.js";

export function renderCta(data: SlideData, preset: StylePreset, total: number): string {
  // Reprise layout: mirrors hook spatial composition but with CTA content
  const text = data.text ?? data.title ?? "Get started";

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      <div class="cta-wrap">
        <div class="cta-heading">${renderWithHighlight(text, data.highlight, preset.highlightColor, data.highlightStyle)}</div>
        ${data.handle ? `<div class="cta-handle">${esc(data.handle)}</div>` : ""}
      </div>
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .cta-wrap {
      display: flex;
      flex-direction: column;
      gap: 32px;
      position: relative;
      z-index: 2;
    }
    .cta-heading {
      font-family: ${preset.hookFontFamily ?? preset.fontFamily};
      font-size: 96px;
      font-weight: 800;
      color: ${preset.textColor};
      line-height: 1.02;
      letter-spacing: -0.03em;
      text-wrap: balance;
      white-space: pre-line;
    }
    .cta-handle {
      font-family: ${preset.fontFamily};
      font-size: 44px;
      font-weight: 700;
      color: ${preset.highlightColor};
      letter-spacing: 0.02em;
    }
  `;

  return htmlDoc(preset, css, inner);
}
