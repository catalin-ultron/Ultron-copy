import type { SlideSpec } from "../types.js";

export function renderHeroCinematic(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing } = spec;
  const accent = accent_color ?? "#FF8918";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const subhead = copy.subhead ?? "";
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
  align-items: center;
  justify-content: center;
  padding: 96px;
}
.slide::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 70% 60% at 50% 40%, oklch(0.28 0.08 50 / 0.35) 0%, transparent 70%);
  pointer-events: none;
}
.slide::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='512' height='512' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E");
  background-size: 256px 256px;
  opacity: 0.4;
  pointer-events: none;
}
.content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 32px;
  max-width: 860px;
}
.kicker {
  font-family: 'Manrope', sans-serif;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.35);
  display: flex;
  align-items: center;
  gap: 12px;
}
.kicker::before,
.kicker::after {
  content: '';
  display: block;
  width: 32px;
  height: 1px;
  background: rgba(255,255,255,0.15);
}
.headline {
  font-family: 'Outfit', sans-serif;
  font-size: 84px;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: #F5F5F5;
  max-width: 860px;
}
.subhead {
  font-family: 'Manrope', sans-serif;
  font-size: 22px;
  font-weight: 400;
  line-height: 1.55;
  color: rgba(255,255,255,0.55);
  max-width: 640px;
}
.accent-line {
  width: 48px;
  height: 3px;
  background: ${accent};
  border-radius: 2px;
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
  z-index: 1;
}
.corner-mark {
  position: absolute;
  top: 48px;
  right: 64px;
  width: 32px;
  height: 32px;
  border-top: 1px solid rgba(255,255,255,0.1);
  border-right: 1px solid rgba(255,255,255,0.1);
  z-index: 1;
}
</style>
</head>
<body>
<div class="slide">
  <div class="corner-mark"></div>
  <div class="content">
    ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
    <div class="accent-line"></div>
    <h1 class="headline">${headline}</h1>
    ${subhead ? `<p class="subhead">${subhead}</p>` : ""}
  </div>
  <div class="slide-counter">${slideNum} / NEXITY</div>
</div>
</body>
</html>`;
}
