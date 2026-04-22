import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml, titleHtml, esc,
} from "./shared.js";

export function renderStats(data: SlideData, preset: StylePreset, total: number): string {
  const stats = (data.stats ?? []).slice(0, 3);
  const vertical = stats.length > 2;
  const valueSize = vertical ? 140 : 170;

  const statsHtml = stats.map((s) => `
    <div class="stat-col">
      <div class="stat-value">${esc(s.value)}</div>
      <div class="stat-label">${esc(s.label)}</div>
    </div>
  `).join("");

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      ${titleHtml(data, preset)}
      <div class="stats-row ${vertical ? "vertical" : "horizontal"}">${statsHtml}</div>
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .stats-row {
      display: flex;
      gap: 48px;
      position: relative;
      z-index: 2;
    }
    .stats-row.vertical { flex-direction: column; }
    .stats-row.horizontal { flex-direction: row; }
    .stat-col {
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .stat-value {
      font-family: ${preset.fontFamily};
      font-size: ${valueSize}px;
      font-weight: 900;
      color: ${preset.highlightColor};
      line-height: 0.9;
      letter-spacing: -0.04em;
    }
    .stat-label {
      font-size: 32px;
      font-weight: 500;
      color: ${preset.textSecondary};
      margin-top: 12px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
  `;

  return htmlDoc(preset, css, inner);
}
