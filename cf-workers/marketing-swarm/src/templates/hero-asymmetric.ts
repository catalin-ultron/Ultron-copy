import type { SlideSpec } from "../types.js";

export function renderHeroAsymmetric(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing } = spec;
  const accent = accent_color ?? "#FF8918";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const subhead = copy.subhead ?? "";
  const body = copy.body ?? "";
  const cta = copy.cta ?? "";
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
  grid-template-columns: 3fr 2fr;
}
.left {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 96px 64px 96px 96px;
  gap: 32px;
  z-index: 1;
}
.right {
  position: relative;
  overflow: hidden;
}
.right::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, #1A1A1A 0%, #0E0E0E 100%);
}
.geo-circle {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 480px;
  height: 480px;
  border-radius: 50%;
  border: 1px solid rgba(255,255,255,0.05);
}
.geo-circle-inner {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 320px;
  height: 320px;
  border-radius: 50%;
  border: 1px solid rgba(255,255,255,0.04);
}
.geo-accent-arc {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-30deg);
  width: 400px;
  height: 400px;
  border-radius: 50%;
  border: 2px solid transparent;
  border-top-color: ${accent};
  opacity: 0.6;
}
.geo-dot {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${accent};
  box-shadow: 0 0 0 16px oklch(from ${accent} l c h / 0.08);
}
.divider-line {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 1px;
  background: rgba(255,255,255,0.06);
}
.kicker {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${accent};
}
.headline {
  font-family: 'Outfit', sans-serif;
  font-size: 76px;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: #F5F5F5;
}
.subhead {
  font-family: 'Manrope', sans-serif;
  font-size: 20px;
  font-weight: 400;
  line-height: 1.6;
  color: rgba(255,255,255,0.5);
  max-width: 55ch;
}
.body-text {
  font-family: 'Manrope', sans-serif;
  font-size: 17px;
  font-weight: 400;
  line-height: 1.65;
  color: rgba(255,255,255,0.4);
  max-width: 55ch;
}
.cta-row {
  display: flex;
  align-items: center;
  gap: 24px;
  margin-top: 8px;
}
.cta-primary {
  font-family: 'Manrope', sans-serif;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #0A0A0A;
  background: ${accent};
  padding: 14px 32px;
  border-radius: 4px;
  display: inline-block;
}
.cta-ghost {
  font-family: 'Manrope', sans-serif;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: rgba(255,255,255,0.45);
  display: flex;
  align-items: center;
  gap: 8px;
}
.cta-ghost::after {
  content: '→';
  font-size: 16px;
}
.slide-counter {
  position: absolute;
  bottom: 48px;
  left: 96px;
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: rgba(255,255,255,0.2);
  z-index: 2;
}
</style>
</head>
<body>
<div class="slide">
  <div class="left">
    ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
    <h1 class="headline">${headline}</h1>
    ${subhead ? `<p class="subhead">${subhead}</p>` : ""}
    ${body ? `<p class="body-text">${body}</p>` : ""}
    ${cta ? `<div class="cta-row"><span class="cta-primary">${cta}</span><span class="cta-ghost">See how</span></div>` : ""}
  </div>
  <div class="right">
    <div class="divider-line"></div>
    <div class="geo-circle"></div>
    <div class="geo-circle-inner"></div>
    <div class="geo-accent-arc"></div>
    <div class="geo-dot"></div>
  </div>
  <div class="slide-counter">${slideNum}</div>
</div>
</body>
</html>`;
}
