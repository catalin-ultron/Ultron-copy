import type { SlideSpec } from "../types.js";

export function renderHeroEditorial(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing } = spec;
  const accent = accent_color ?? "#FF8918";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const subhead = copy.subhead ?? "";
  const body = copy.body ?? "";
  const slideNum = String(copy.index + 1).padStart(2, "0");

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
  display: grid;
  grid-template-columns: 1fr 1fr;
}
.panel-left {
  position: relative;
  background: #141414;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 64px;
  border-right: 1px solid rgba(255,255,255,0.06);
}
.panel-right {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 64px;
  gap: 28px;
}
.issue-tag {
  position: absolute;
  top: 48px;
  left: 64px;
  font-family: 'Manrope', sans-serif;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.25);
}
.big-number {
  font-family: 'Outfit', sans-serif;
  font-size: 240px;
  font-weight: 800;
  line-height: 1;
  color: rgba(255,255,255,0.04);
  letter-spacing: -0.04em;
  position: absolute;
  bottom: -20px;
  left: 48px;
  pointer-events: none;
  user-select: none;
}
.panel-label {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.3);
  position: relative;
  z-index: 1;
  margin-bottom: 16px;
}
.panel-tagline {
  font-family: 'Outfit', sans-serif;
  font-size: 28px;
  font-weight: 600;
  line-height: 1.25;
  color: rgba(255,255,255,0.6);
  position: relative;
  z-index: 1;
  max-width: 18ch;
}
.accent-bar {
  width: 3px;
  height: 48px;
  background: ${accent};
  border-radius: 2px;
  margin-bottom: 4px;
}
.kicker {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${accent};
}
.headline {
  font-family: 'Outfit', sans-serif;
  font-size: 64px;
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.02em;
  color: #F5F5F5;
}
.subhead {
  font-family: 'Manrope', sans-serif;
  font-size: 19px;
  font-weight: 400;
  line-height: 1.6;
  color: rgba(255,255,255,0.5);
  max-width: 42ch;
}
.body-text {
  font-family: 'Manrope', sans-serif;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.7;
  color: rgba(255,255,255,0.35);
  max-width: 42ch;
}
.divider {
  width: 32px;
  height: 1px;
  background: rgba(255,255,255,0.12);
}
.slide-counter {
  position: absolute;
  bottom: 48px;
  right: 64px;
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
  <div class="panel-left">
    <div class="issue-tag">EDITORIAL</div>
    <div class="big-number">${slideNum}</div>
    <div class="panel-label">Overview</div>
    <div class="panel-tagline">${subhead || headline}</div>
  </div>
  <div class="panel-right">
    <div class="accent-bar"></div>
    ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
    <h1 class="headline">${headline}</h1>
    <div class="divider"></div>
    ${subhead ? `<p class="subhead">${subhead}</p>` : ""}
    ${body ? `<p class="body-text">${body}</p>` : ""}
  </div>
  <div class="slide-counter">${slideNum}</div>
</div>
</body>
</html>`;
}
