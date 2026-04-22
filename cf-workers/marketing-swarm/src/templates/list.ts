import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml, titleHtml, esc,
} from "./shared.js";

export function renderList(data: SlideData, preset: StylePreset, total: number): string {
  const items = (data.items ?? []).slice(0, 6);

  const itemsHtml = items.map((item, i) => `
    <li class="list-item">
      <span class="ordinal">${String(i + 1).padStart(2, "0")}</span>
      <span class="content">${esc(item)}</span>
    </li>
  `).join("");

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      ${titleHtml(data, preset)}
      <ol class="list">${itemsHtml}</ol>
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 32px;
      position: relative;
      z-index: 2;
    }
    .list-item {
      display: flex;
      align-items: flex-start;
      gap: 28px;
    }
    .ordinal {
      font-family: ${preset.fontFamily};
      font-size: 48px;
      font-weight: 800;
      color: ${preset.highlightColor};
      line-height: 1;
      min-width: 80px;
      flex-shrink: 0;
    }
    .content {
      font-size: 42px;
      font-weight: 600;
      color: ${preset.textColor};
      line-height: 1.2;
      letter-spacing: -0.01em;
      flex: 1;
      text-wrap: balance;
    }
  `;

  return htmlDoc(preset, css, inner);
}
