import type { SlideSpec } from "../types.js";

export function renderBentoFeature(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing, suggested_icons } = spec;
  const accent = accent_color ?? "#DA4E24";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const items = copy.items ?? [];
  const metric = copy.metric_value ?? "";
  const metricLabel = copy.metric_label ?? "";
  const slideNum = String(copy.index + 1).padStart(2, "0");

  // Bento needs exactly 4 items max — pad or trim
  const bentoItems = [...items].slice(0, 4);
  while (bentoItems.length < 4) bentoItems.push("Feature " + (bentoItems.length + 1));

  const icons = suggested_icons ?? ["arrow-right", "check-circle", "star", "zap"];

  // Lucide-compatible SVG paths for common icons
  const iconSvgs: Record<string, string> = {
    "arrow-right": `<polyline points="5 12 19 12"/><polyline points="12 5 19 12 12 19"/>`,
    "check-circle": `<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>`,
    "star": `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>`,
    "zap": `<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>`,
    "trending-up": `<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>`,
    "bar-chart-3": `<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>`,
    "users": `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
    "cpu": `<rect x="4" y="4" width="16" height="16" rx="2" ry="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>`,
    "shield-check": `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>`,
    "rocket": `<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>`,
    "git-branch-plus": `<line x1="6" y1="3" x2="6" y2="15"/><path d="M18 3v6"/><circle cx="18" cy="18" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 15a9 9 0 0 0 9 9"/><line x1="18" y1="6" x2="18" y2="9"/>`,
    "filter": `<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>`,
    "dollar-sign": `<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>`,
    "activity": `<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>`,
    "user-check": `<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>`,
    "clock": `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`,
    "alert-triangle": `<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>`,
    "x-circle": `<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>`,
    "link-2": `<path d="M15 7h3a5 5 0 0 1 5 5 5 5 0 0 1-5 5h-3m-6 0H6a5 5 0 0 1-5-5 5 5 0 0 1 5-5h3"/><line x1="8" y1="12" x2="16" y2="12"/>`,
    "plug-zap": `<path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4z"/><line x1="2" y1="22" x2="6" y2="18"/><path d="M7.5 13.5 10 11"/><path d="M10.5 16.5 13 14"/><path d="m18 3-4 4h6l-4 4"/>`,
    "sparkles": `<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/>`,
  };

  function getIconSvg(name: string): string {
    const path = iconSvgs[name] ?? iconSvgs["arrow-right"];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  }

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
  padding: 48px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.slide-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 4px;
  flex-shrink: 0;
}
.kicker {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${accent};
}
.headline {
  font-family: 'Outfit', sans-serif;
  font-size: 48px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: #F5F5F5;
  max-width: 14ch;
}
.slide-num {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: rgba(255,255,255,0.2);
  align-self: flex-end;
}
.bento-grid {
  flex: 1;
  display: grid;
  grid-template-columns: 2fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 12px;
  grid-auto-flow: dense;
  min-height: 0;
}
.card {
  background: #1A1A1A;
  border: 1px solid rgba(255,255,255,0.06);
  border-radius: 20px;
  padding: 32px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 16px;
  position: relative;
  overflow: hidden;
}
.card-icon {
  color: ${accent};
  flex-shrink: 0;
  margin-bottom: 4px;
}
.card-label {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.3);
}
.card-text {
  font-family: 'Manrope', sans-serif;
  font-size: 18px;
  font-weight: 500;
  line-height: 1.4;
  color: #F5F5F5;
}
.card-featured {
  grid-row: 1 / 3;
  justify-content: space-between;
}
.card-featured .card-metric {
  font-family: 'Outfit', sans-serif;
  font-size: 96px;
  font-weight: 800;
  color: ${accent};
  line-height: 1;
  letter-spacing: -0.03em;
}
.card-featured .card-metric-label {
  font-family: 'Manrope', sans-serif;
  font-size: 15px;
  font-weight: 400;
  color: rgba(255,255,255,0.4);
  margin-top: 8px;
}
.card-accent {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: ${accent};
  opacity: 0.6;
  border-radius: 20px 20px 0 0;
}
</style>
</head>
<body>
<div class="slide">
  <div class="slide-header">
    <div>
      ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
      <h2 class="headline">${headline}</h2>
    </div>
    <div class="slide-num">${slideNum}</div>
  </div>
  <div class="bento-grid">
    <!-- Featured card (spans 2 rows) -->
    <div class="card card-featured">
      <div class="card-accent"></div>
      <div>
        <div class="card-label">Key Result</div>
        <div class="card-metric">${metric || "47%"}</div>
        <div class="card-metric-label">${metricLabel || bentoItems[0]}</div>
      </div>
      <div>
        <div class="card-icon">${getIconSvg(icons[0] ?? "trending-up")}</div>
        <div class="card-text">${bentoItems[1] || bentoItems[0]}</div>
      </div>
    </div>
    <!-- Small cards -->
    <div class="card">
      <div class="card-icon">${getIconSvg(icons[1] ?? "check-circle")}</div>
      <div>
        <div class="card-label">Feature</div>
        <div class="card-text">${bentoItems[2] || bentoItems[0]}</div>
      </div>
    </div>
    <div class="card">
      <div class="card-icon">${getIconSvg(icons[2] ?? "zap")}</div>
      <div>
        <div class="card-label">Feature</div>
        <div class="card-text">${bentoItems[3] || bentoItems[1] || bentoItems[0]}</div>
      </div>
    </div>
  </div>
</div>
</body>
</html>`;
}
