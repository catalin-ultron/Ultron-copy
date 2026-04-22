import type { SlideSpec } from "../types.js";

export function renderComparisonQuote(spec: SlideSpec): string {
  const { copy, accent_color, font_pairing } = spec;
  const accent = accent_color ?? "#DA4E24";
  const googleImport = font_pairing?.google_import ?? "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');";

  const kicker = copy.kicker ?? "";
  const headline = copy.headline ?? "";
  const quote = copy.quote ?? copy.subhead ?? copy.body ?? "";
  const attribution = copy.attribution ?? "";
  const items = copy.items ?? [];
  const slideNum = String(copy.index + 1).padStart(2, "0");

  // credential items for right panel
  const credentials = items.slice(0, 3);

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
.panel-left {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 80px 64px 80px 80px;
  gap: 40px;
  border-right: 1px solid rgba(255,255,255,0.06);
}
.panel-right {
  background: #111111;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 64px 56px;
  gap: 32px;
  position: relative;
}
.panel-right::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: ${accent};
  opacity: 0.7;
}
.kicker {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${accent};
}
.quote-mark {
  font-family: 'Outfit', sans-serif;
  font-size: 120px;
  font-weight: 800;
  line-height: 0.7;
  color: rgba(255,255,255,0.06);
  user-select: none;
  display: block;
  margin-bottom: -24px;
}
.quote-text {
  font-family: 'Outfit', sans-serif;
  font-size: 30px;
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: -0.01em;
  color: #F5F5F5;
  max-width: 28ch;
}
.attribution-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.attribution-name {
  font-family: 'Manrope', sans-serif;
  font-size: 14px;
  font-weight: 600;
  color: #F5F5F5;
}
.attribution-role {
  font-family: 'Manrope', sans-serif;
  font-size: 13px;
  font-weight: 400;
  color: rgba(255,255,255,0.4);
}
.right-label {
  font-family: 'Manrope', sans-serif;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.25);
  margin-bottom: 8px;
}
.right-headline {
  font-family: 'Outfit', sans-serif;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.01em;
  color: #F5F5F5;
}
.credential-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-top: 8px;
}
.credential-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 20px;
  border-top: 1px solid rgba(255,255,255,0.06);
}
.credential-value {
  font-family: 'Outfit', sans-serif;
  font-size: 36px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.02em;
  color: ${accent};
}
.credential-label {
  font-family: 'Manrope', sans-serif;
  font-size: 13px;
  font-weight: 400;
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
  <div class="panel-left">
    ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
    <div>
      <span class="quote-mark">"</span>
      <blockquote class="quote-text">${quote || headline}</blockquote>
    </div>
    ${attribution ? `
    <div class="attribution-block">
      <div class="attribution-name">${attribution.split(",")[0] ?? attribution}</div>
      <div class="attribution-role">${attribution.split(",").slice(1).join(",").trim() || "Client"}</div>
    </div>` : ""}
  </div>
  <div class="panel-right">
    <div>
      <div class="right-label">Results</div>
      <div class="right-headline">${headline}</div>
    </div>
    ${credentials.length > 0 ? `
    <div class="credential-list">
      ${credentials.map(item => {
        const parts = item.split("|");
        const val = parts[0]?.trim() ?? item;
        const lbl = parts[1]?.trim() ?? "";
        return `
        <div class="credential-item">
          <div class="credential-value">${val}</div>
          ${lbl ? `<div class="credential-label">${lbl}</div>` : ""}
        </div>`;
      }).join("")}
    </div>` : ""}
  </div>
  <div class="slide-counter">${slideNum}</div>
</div>
</body>
</html>`;
}
