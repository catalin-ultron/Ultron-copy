import type { SlideSpec } from "../types.js";

export function renderListInsight(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing } = spec;
  const accent = accent_color ?? "#FF8918";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const subhead = copy.subhead ?? "";
  const items = copy.items ?? [];
  const slideNum = String(copy.index + 1).padStart(2, "0");

  // 3-5 items ideal; max 5 per design-taste-frontend
  const listItems = items.slice(0, 5);
  while (listItems.length < 3) listItems.push("Key insight " + (listItems.length + 1));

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
  grid-template-columns: 5fr 7fr;
}
.header-col {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 80px 48px 80px 80px;
  gap: 24px;
  border-right: 1px solid rgba(255,255,255,0.06);
  position: relative;
}
.header-col::after {
  content: '';
  position: absolute;
  bottom: 80px;
  left: 80px;
  width: 48px;
  height: 3px;
  background: ${accent};
  border-radius: 2px;
}
.items-col {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 80px 80px 80px 64px;
  gap: 0;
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
  font-size: 56px;
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.02em;
  color: #F5F5F5;
}
.subhead {
  font-family: 'Manrope', sans-serif;
  font-size: 17px;
  font-weight: 400;
  line-height: 1.65;
  color: rgba(255,255,255,0.4);
  max-width: 28ch;
}
.list-item {
  display: grid;
  grid-template-columns: 72px 1fr;
  align-items: flex-start;
  gap: 0;
  padding: 28px 0;
  border-bottom: 1px solid rgba(255,255,255,0.05);
  position: relative;
}
.list-item:first-child {
  border-top: 1px solid rgba(255,255,255,0.05);
}
.item-ordinal {
  font-family: 'Outfit', sans-serif;
  font-size: 48px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.03em;
  color: ${accent};
  opacity: 0.9;
  padding-top: 4px;
}
.item-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.item-title {
  font-family: 'Manrope', sans-serif;
  font-size: 19px;
  font-weight: 600;
  line-height: 1.3;
  color: #F5F5F5;
}
.item-detail {
  font-family: 'Manrope', sans-serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.55;
  color: rgba(255,255,255,0.4);
}
.slide-counter {
  position: absolute;
  bottom: 48px;
  left: 80px;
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
  <div class="header-col">
    ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
    <h2 class="headline">${headline}</h2>
    ${subhead ? `<p class="subhead">${subhead}</p>` : ""}
  </div>
  <div class="items-col">
    ${listItems.map((item, i) => {
      const parts = item.split("|");
      const title = parts[0]?.trim() ?? item;
      const detail = parts[1]?.trim() ?? "";
      const num = String(i + 1).padStart(2, "0");
      return `
    <div class="list-item">
      <div class="item-ordinal">${num}</div>
      <div class="item-content">
        <div class="item-title">${title}</div>
        ${detail ? `<div class="item-detail">${detail}</div>` : ""}
      </div>
    </div>`;
    }).join("")}
  </div>
  <div class="slide-counter">${slideNum}</div>
</div>
</body>
</html>`;
}
