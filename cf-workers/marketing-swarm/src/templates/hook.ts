import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml,
  renderWithHighlight, adaptiveHookSize, esc,
} from "./shared.js";

export function renderHook(data: SlideData, preset: StylePreset, total: number): string {
  const text = data.text ?? data.title ?? "";
  const size = adaptiveHookSize(text);
  const lineHeight = data.highlightStyle === "italic-box" ? 1.15 : 1.02;

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      <div class="hook-headline">${renderWithHighlight(text, data.highlight, preset.highlightColor, data.highlightStyle)}</div>
      ${data.handle ? `<div class="handle">${esc(data.handle)}</div>` : ""}
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .hook-headline {
      font-family: ${preset.hookFontFamily ?? preset.fontFamily};
      font-size: ${size}px;
      font-weight: 800;
      color: ${preset.textColor};
      line-height: ${lineHeight};
      white-space: pre-line;
      letter-spacing: -0.03em;
      position: relative;
      z-index: 2;
      text-wrap: balance;
    }
    .handle {
      font-family: ${preset.fontFamily};
      font-size: 36px;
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
