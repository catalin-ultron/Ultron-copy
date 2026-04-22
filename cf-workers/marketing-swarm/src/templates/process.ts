import type { SlideData, StylePreset } from "../types.js";
import {
  htmlDoc, bgDecorationHtml, slideCounterHtml, badgeHtml, titleHtml, esc,
} from "./shared.js";

export function renderProcess(data: SlideData, preset: StylePreset, total: number): string {
  const steps = (data.steps ?? []).slice(0, 5);

  const stepsHtml = steps.map((s, i) => `
    <div class="step">
      <div class="step-gutter">
        <div class="step-num">${i + 1}</div>
        ${i < steps.length - 1 ? `<div class="step-line"></div>` : ""}
      </div>
      <div class="step-body">
        <div class="step-title">${esc(s.title)}</div>
        ${s.text ? `<div class="step-text">${esc(s.text)}</div>` : ""}
      </div>
    </div>
  `).join("");

  const inner = `
    <div class="slide">
      ${bgDecorationHtml(preset)}
      ${badgeHtml(data.badge, preset)}
      ${titleHtml(data, preset)}
      <div class="process-list">${stepsHtml}</div>
      ${slideCounterHtml(data.index, total, preset.accentColor)}
    </div>
  `;

  const css = `
    .process-list {
      display: flex;
      flex-direction: column;
      gap: 28px;
      position: relative;
      z-index: 2;
    }
    .step {
      display: flex;
      align-items: flex-start;
      gap: 24px;
    }
    .step-gutter {
      display: flex;
      flex-direction: column;
      align-items: center;
      flex-shrink: 0;
    }
    .step-num {
      width: 64px;
      height: 64px;
      border-radius: 32px;
      background: ${preset.highlightColor};
      display: flex;
      align-items: center;
      justify-content: center;
      color: ${preset.bg};
      font-family: ${preset.fontFamily};
      font-weight: 900;
      font-size: 32px;
    }
    .step-line {
      width: 4px;
      height: 48px;
      background: ${preset.accentColor};
      opacity: 0.3;
      margin-top: 8px;
    }
    .step-body {
      flex: 1;
      padding-top: 4px;
    }
    .step-title {
      font-family: ${preset.fontFamily};
      font-size: 34px;
      font-weight: 700;
      color: ${preset.accentColor};
      letter-spacing: 0.02em;
      margin-bottom: 8px;
    }
    .step-text {
      font-size: 26px;
      font-weight: 500;
      color: ${preset.textSecondary};
      line-height: 1.3;
    }
  `;

  return htmlDoc(preset, css, inner);
}
