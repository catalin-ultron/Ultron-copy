import type { SlideSpec } from "../types.js";

export function renderMetricProof(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing } = spec;
  const accent = accent_color ?? "#FF8918";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const subhead = copy.subhead ?? "";
  const metricValue = copy.metric_value ?? "47k";
  const metricLabel = copy.metric_label ?? "results delivered";
  const items = copy.items ?? [];
  const slideNum = String(copy.index + 1).padStart(2, "0");

  // Up to 3 supporting metrics
  const supportingItems = items.slice(0, 3);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
${googleImport}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 1080px;
  height: 1080px;
  overflow: hidden;
  background: #0A0A0A;
  font-family: 'Manrope', sans-serif;
}
.slide {
  position: relative;
  width: 1080px;
  height: 1080px;
  background: #0A0A0A;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 96px;
  gap: 0;
}
.slide::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 60% 50% at 50% 50%, oklch(0.3 0.1 50 / 0.2) 0%, transparent 65%);
  pointer-events: none;
}
.kicker {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.3);
  margin-bottom: 48px;
  position: relative;
  z-index: 1;
}
.metric-block {
  text-align: center;
  position: relative;
  z-index: 1;
  margin-bottom: 16px;
}
.metric-value {
  font-family: 'Outfit', sans-serif;
  font-size: 160px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.04em;
  color: ${accent};
  display: block;
}
.metric-label {
  font-family: 'Manrope', sans-serif;
  font-size: 20px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: rgba(255,255,255,0.4);
  text-transform: lowercase;
  margin-top: 12px;
}
.divider {
  width: 64px;
  height: 1px;
  background: rgba(255,255,255,0.1);
  margin: 40px auto;
  position: relative;
  z-index: 1;
}
.headline {
  font-family: 'Outfit', sans-serif;
  font-size: 36px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.01em;
  color: #F5F5F5;
  text-align: center;
  max-width: 20ch;
  position: relative;
  z-index: 1;
  margin-bottom: ${subhead ? "20px" : "40px"};
}
.subhead {
  font-family: 'Manrope', sans-serif;
  font-size: 18px;
  font-weight: 400;
  line-height: 1.6;
  color: rgba(255,255,255,0.45);
  text-align: center;
  max-width: 52ch;
  position: relative;
  z-index: 1;
  margin-bottom: 48px;
}
.supporting-metrics {
  display: flex;
  align-items: flex-start;
  gap: 64px;
  position: relative;
  z-index: 1;
}
.sup-metric {
  text-align: center;
}
.sup-value {
  font-family: 'Outfit', sans-serif;
  font-size: 40px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.02em;
  color: #F5F5F5;
}
.sup-label {
  font-family: 'Manrope', sans-serif;
  font-size: 13px;
  font-weight: 400;
  color: rgba(255,255,255,0.35);
  margin-top: 8px;
}
.sup-divider {
  width: 1px;
  height: 48px;
  background: rgba(255,255,255,0.08);
  align-self: center;
}
.slide-counter {
  position: absolute;
  bottom: 48px;
  left: 64px;
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: rgba(255,255,255,0.2);
}
</style>
</head>
<body>
<div class="slide">
  ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
  <div class="metric-block">
    <span class="metric-value">${metricValue}</span>
    <div class="metric-label">${metricLabel}</div>
  </div>
  <div class="divider"></div>
  <h2 class="headline">${headline}</h2>
  ${subhead ? `<p class="subhead">${subhead}</p>` : ""}
  ${supportingItems.length > 0 ? `
  <div class="supporting-metrics">
    ${supportingItems.map((item, i) => {
      const parts = item.split("|");
      const val = parts[0]?.trim() ?? item;
      const lbl = parts[1]?.trim() ?? "";
      return `
      ${i > 0 ? '<div class="sup-divider"></div>' : ""}
      <div class="sup-metric">
        <div class="sup-value">${val}</div>
        ${lbl ? `<div class="sup-label">${lbl}</div>` : ""}
      </div>`;
    }).join("")}
  </div>` : ""}
  <div class="slide-counter">${slideNum}</div>
</div>
</body>
</html>`;
}
