import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, renderWithHighlight, esc,
} from "./shared.js";

export function renderQuote(data: SlideData, preset: StylePreset, total: number): string {
  const text = data.text ?? "";

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      <div class="quote-mark">&ldquo;</div>
      <blockquote class="quote-text">${renderWithHighlight(text, data.highlight, preset.highlightColor, data.highlightStyle)}</blockquote>
      ${data.author ? `
      <div class="attribution">
        <span class="author">&mdash; ${esc(data.author)}</span>
        ${data.role ? `<span class="role">${esc(data.role)}</span>` : ""}
      </div>
      ` : ""}
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .quote-mark {
      font-family: ${preset.fontFamily};
      font-size: 200px;
      font-weight: 900;
      color: ${preset.highlightColor};
      line-height: 0.7;
      margin-bottom: 24px;
      position: relative;
      z-index: 2;
    }
    .quote-text {
      font-size: 58px;
      font-weight: 600;
      color: ${preset.textColor};
      line-height: 1.2;
      letter-spacing: -0.01em;
      white-space: pre-line;
      position: relative;
      z-index: 2;
      text-wrap: balance;
      margin: 0;
    }
    .attribution {
      margin-top: 48px;
      font-family: ${preset.fontFamily};
      font-size: 28px;
      position: relative;
      z-index: 2;
    }
    .author {
      font-weight: 700;
      color: ${preset.accentColor};
      letter-spacing: 0.04em;
    }
    .role {
      color: ${preset.textSecondary};
      font-weight: 400;
      margin-left: 12px;
    }
  `;

  return htmlDoc(preset, css, inner);
}
