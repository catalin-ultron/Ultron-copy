import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, titleHtml, esc,
} from "./shared.js";

export function renderComparison(data: SlideData, preset: StylePreset, total: number): string {
  const leftItems = data.leftItems ?? [];
  const rightItems = data.rightItems ?? [];
  const maxLen = Math.max(0, ...[...leftItems, ...rightItems].map((s) => s.length));
  let itemSize = 40;
  const maxItems = Math.max(leftItems.length, rightItems.length);
  if (maxItems >= 5 || maxLen > 48) itemSize = 28;
  else if (maxItems >= 4 || maxLen > 36) itemSize = 34;
  else if (maxLen > 26) itemSize = 38;

  const redColor = "#EF4444";
  const greenColor = "#22C55E";

  const col = (label: string, items: string[], color: string) => `
    <div class="col" style="border-color:${color}">
      <div class="col-label" style="color:${color}">${esc(label)}</div>
      ${items.map((it) => `<div class="col-item">&middot; ${esc(it)}</div>`).join("")}
    </div>
  `;

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${titleHtml(data, preset)}
      <div class="cmp">
        ${col(data.leftLabel ?? "Before", leftItems, redColor)}
        ${col(data.rightLabel ?? "After", rightItems, greenColor)}
      </div>
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .cmp {
      display: flex;
      gap: 32px;
      position: relative;
      z-index: 2;
      flex: 1;
      align-items: stretch;
    }
    .col {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding: 36px;
      border: 3px solid;
      border-radius: 16px;
    }
    .col-label {
      font-family: ${preset.fontFamily};
      font-size: 36px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 16px;
    }
    .col-item {
      font-size: ${itemSize}px;
      font-weight: 500;
      color: ${preset.textColor};
      line-height: 1.25;
    }
  `;

  return htmlDoc(preset, css, inner);
}
