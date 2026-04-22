import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml, titleHtml,
  renderWithHighlight, adaptiveBodySize, esc,
} from "./shared.js";

export function renderBody(data: SlideData, preset: StylePreset, total: number): string {
  const text = data.text ?? "";
  const size = adaptiveBodySize(text);

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      ${titleHtml(data, preset)}
      <div class="body-text">${renderWithHighlight(text, data.highlight, preset.highlightColor, data.highlightStyle)}</div>
      ${data.handle ? `<div class="handle">${esc(data.handle)}</div>` : ""}
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .body-text {
      font-family: ${preset.fontFamily};
      font-size: ${size}px;
      font-weight: 600;
      color: ${preset.textColor};
      line-height: 1.2;
      white-space: pre-line;
      letter-spacing: -0.01em;
      position: relative;
      z-index: 2;
      text-wrap: balance;
    }
    .handle {
      font-family: ${preset.fontFamily};
      font-size: 32px;
      font-weight: 500;
      color: ${preset.textSecondary};
      margin-top: 48px;
      letter-spacing: 0.02em;
      position: relative;
      z-index: 2;
    }
  `;

  return htmlDoc(preset, css, inner);
}
