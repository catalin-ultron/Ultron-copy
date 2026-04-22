import type { SlideSpec } from "../types.js";

export function renderCtaClose(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing } = spec;
  const accent = accent_color ?? "#FF8918";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const subhead = copy.subhead ?? "";
  const cta = copy.cta ?? "Get started";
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
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  padding: 96px 112px;
  gap: 0;
}
.slide::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 80% 60% at 20% 50%, oklch(0.25 0.09 50 / 0.25) 0%, transparent 60%);
  pointer-events: none;
}
.top-rule {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: ${accent};
}
.kicker {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.3);
  position: relative;
  z-index: 1;
  margin-bottom: 40px;
}
.headline {
  font-family: 'Outfit', sans-serif;
  font-size: 80px;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: #F5F5F5;
  max-width: 16ch;
  position: relative;
  z-index: 1;
  margin-bottom: 32px;
}
.subhead {
  font-family: 'Manrope', sans-serif;
  font-size: 20px;
  font-weight: 400;
  line-height: 1.6;
  color: rgba(255,255,255,0.5);
  max-width: 48ch;
  position: relative;
  z-index: 1;
  margin-bottom: 64px;
}
.cta-block {
  display: flex;
  align-items: center;
  gap: 32px;
  position: relative;
  z-index: 1;
}
.cta-button {
  font-family: 'Manrope', sans-serif;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #0A0A0A;
  background: ${accent};
  padding: 18px 48px;
  border-radius: 6px;
  display: inline-block;
  min-width: 240px;
  text-align: center;
}
.cta-secondary {
  font-family: 'Manrope', sans-serif;
  font-size: 15px;
  font-weight: 500;
  color: rgba(255,255,255,0.35);
  display: flex;
  align-items: center;
  gap: 8px;
}
.cta-secondary::after {
  content: '↗';
  font-size: 16px;
  color: rgba(255,255,255,0.25);
}
.bottom-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 80px;
  border-top: 1px solid rgba(255,255,255,0.04);
  display: flex;
  align-items: center;
  padding: 0 112px;
  justify-content: space-between;
}
.bottom-tag {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.18);
}
.slide-counter {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: rgba(255,255,255,0.18);
}
</style>
</head>
<body>
<div class="slide">
  <div class="top-rule"></div>
  ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
  <h2 class="headline">${headline}</h2>
  ${subhead ? `<p class="subhead">${subhead}</p>` : ""}
  <div class="cta-block">
    <span class="cta-button">${cta}</span>
    <span class="cta-secondary">Book a call</span>
  </div>
  <div class="bottom-bar">
    <div class="bottom-tag">nexitynetwork.org</div>
    <div class="slide-counter">${slideNum}</div>
  </div>
</div>
</body>
</html>`;
}
