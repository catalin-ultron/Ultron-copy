import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml, titleHtml, esc,
} from "./shared.js";

export function renderChecklist(data: SlideData, preset: StylePreset, total: number): string {
  const items = (data.items ?? []).slice(0, 6);

  const itemsHtml = items.map((item) => `
    <li class="check-item">
      <span class="check-box">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="${preset.bg}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="4 13 9 18 20 7"/>
        </svg>
      </span>
      <span class="check-text">${esc(item)}</span>
    </li>
  `).join("");

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      ${titleHtml(data, preset)}
      <ul class="checklist">${itemsHtml}</ul>
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .checklist {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 28px;
      position: relative;
      z-index: 2;
    }
    .check-item {
      display: flex;
      align-items: center;
      gap: 28px;
    }
    .check-box {
      width: 52px;
      height: 52px;
      border-radius: 12px;
      background: ${preset.highlightColor};
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .check-text {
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
