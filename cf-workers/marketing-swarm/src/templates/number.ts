import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml, renderWithHighlight, esc,
} from "./shared.js";

export function renderNumber(data: SlideData, preset: StylePreset, total: number): string {
  const num = data.bigNumber ?? "";
  const size = num.length <= 2 ? 560 : num.length <= 4 ? 420 : 320;

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      <div class="number-block">
        <div class="hero-num">${esc(num)}</div>
        ${data.title ? `<div class="num-title">${renderWithHighlight(data.title, data.highlight, preset.highlightColor, data.highlightStyle)}</div>` : ""}
        ${data.text ? `<div class="num-text">${esc(data.text)}</div>` : ""}
      </div>
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .number-block {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      position: relative;
      z-index: 2;
    }
    .hero-num {
      font-family: ${preset.hookFontFamily ?? preset.fontFamily};
      font-size: ${size}px;
      font-weight: 900;
      color: ${preset.highlightColor};
      line-height: 0.9;
      letter-spacing: -0.05em;
      margin-bottom: 24px;
    }
    .num-title {
      font-family: ${preset.fontFamily};
      font-size: 64px;
      font-weight: 800;
      color: ${preset.textColor};
      line-height: 1.1;
      letter-spacing: -0.02em;
      text-wrap: balance;
      margin-bottom: 16px;
    }
    .num-text {
      font-family: ${preset.fontFamily};
      font-size: 42px;
      font-weight: 500;
      color: ${preset.textSecondary};
      line-height: 1.25;
      white-space: pre-line;
      text-wrap: balance;
    }
  `;

  return htmlDoc(preset, css, inner);
}
