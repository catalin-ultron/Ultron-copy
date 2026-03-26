/**
 * Content Renderer — HTML template → screenshot pipeline.
 *
 * Generates high-quality visual content (deck slides, carousels, infographics)
 * by rendering styled HTML with Playwright and capturing screenshots.
 *
 * Uses Browserbase for managed browser sessions (production) or falls back
 * to a simple HTML→base64 approach if Browserbase is unavailable.
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SlideInput {
  slidePrompt: string;
  /** Optional pre-built HTML (if caller provides custom markup) */
  html?: string;
  /** Structured slide data — when present, bypasses slidePrompt parsing entirely */
  heading?: string;
  subtitle?: string;
  bullets?: string[];
  type?: "title" | "content" | "stats";
}

export interface RenderedSlide {
  index: number;
  /** Base64-encoded PNG image */
  image: string;
  label: string;
}

export interface RenderOptions {
  title: string;
  style?: string;
  slides: SlideInput[];
  /** Viewport width (default 1920 for decks, 1080 for carousels) */
  width?: number;
  /** Viewport height (default 1080 for decks, 1080 for carousels) */
  height?: number;
  format?: "deck" | "carousel" | "infographic";
}

// ─── HTML Template Engine ────────────────────────────────────────────────────

/**
 * Parse a slide prompt and generate styled HTML.
 * The prompt describes what the slide should contain; we convert it into
 * a well-structured HTML layout with CSS styling.
 */
export function buildSlideHtml(
  promptOrSlide: string | SlideInput,
  style: string,
  slideIndex: number,
  totalSlides: number,
  format: "deck" | "carousel" | "infographic"
): string {
  // Parse style string for colors and theme
  const isDark = /dark/i.test(style);
  const bgColor = isDark ? "#0a0a1a" : "#ffffff";
  const textColor = isDark ? "#ffffff" : "#1a1a2e";
  const subtextColor = isDark ? "#a0a0b8" : "#666680";
  const accentMatch = style.match(/#[0-9a-fA-F]{6}/);
  const accent = accentMatch ? accentMatch[0] : (isDark ? "#6366f1" : "#4f46e5");

  // Determine dimensions
  const width = format === "carousel" ? 1080 : format === "infographic" ? 1080 : 1920;
  const height = format === "carousel" ? 1080 : format === "infographic" ? 1920 : 1080;

  // If structured data is passed directly, skip parsing entirely
  const slide = typeof promptOrSlide === "string" ? null : promptOrSlide;
  const prompt = typeof promptOrSlide === "string" ? promptOrSlide : (promptOrSlide.slidePrompt || "");

  let heading: string;
  let bullets: string[];
  let subtitle: string;
  let isTitle: boolean;
  let hasStats: boolean;

  if (slide?.heading) {
    // Structured path — no parsing needed
    heading = slide.heading;
    bullets = slide.bullets || [];
    subtitle = slide.subtitle || "";
    isTitle = slide.type === "title" || slideIndex === 0;
    hasStats = slide.type === "stats" || bullets.some(b => /\d+[%+kKmMbB]/.test(b));
  } else {
    // Legacy freeform path — parse from prompt string
    heading = extractHeading(prompt) || `Slide ${slideIndex + 1}`;
    bullets = extractBullets(prompt);
    subtitle = extractSubtitle(prompt);
    isTitle = slideIndex === 0 || /title\s*slide/i.test(prompt);
    hasStats = /\d+[%+kKmMbB]|\bstat/i.test(prompt);
  }

  // Choose layout based on content analysis
  if (isTitle) {
    return titleSlideHtml(heading, subtitle, { bgColor, textColor, subtextColor, accent, width, height, totalSlides });
  }
  if (hasStats) {
    return statsSlideHtml(heading, bullets, { bgColor, textColor, subtextColor, accent, width, height });
  }
  return contentSlideHtml(heading, subtitle, bullets, { bgColor, textColor, subtextColor, accent, width, height, slideIndex, totalSlides });
}

interface SlideColors {
  bgColor: string;
  textColor: string;
  subtextColor: string;
  accent: string;
  width: number;
  height: number;
  totalSlides?: number;
  slideIndex?: number;
}

function titleSlideHtml(heading: string, subtitle: string, c: SlideColors): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;700;800&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: ${c.width}px; height: ${c.height}px;
    background: ${c.bgColor};
    font-family: 'Inter', system-ui, sans-serif;
    display: flex; align-items: center; justify-content: center;
    overflow: hidden; position: relative;
  }
  .bg-accent {
    position: absolute; top: -200px; right: -200px;
    width: 600px; height: 600px; border-radius: 50%;
    background: ${c.accent}15; filter: blur(80px);
  }
  .bg-accent-2 {
    position: absolute; bottom: -150px; left: -150px;
    width: 400px; height: 400px; border-radius: 50%;
    background: ${c.accent}10; filter: blur(60px);
  }
  .content {
    text-align: center; z-index: 1; max-width: 80%; padding: 60px;
  }
  .accent-line {
    width: 80px; height: 4px; background: ${c.accent};
    margin: 0 auto 40px; border-radius: 2px;
  }
  h1 {
    font-size: ${c.width > 1200 ? 72 : 48}px; font-weight: 800;
    color: ${c.textColor}; line-height: 1.1;
    letter-spacing: -0.02em; margin-bottom: 24px;
  }
  .subtitle {
    font-size: ${c.width > 1200 ? 28 : 20}px; font-weight: 300;
    color: ${c.subtextColor}; line-height: 1.5;
  }
  .slide-num {
    position: absolute; bottom: 40px; right: 60px;
    font-size: 14px; color: ${c.subtextColor}60;
    font-weight: 600;
  }
</style></head><body>
  <div class="bg-accent"></div>
  <div class="bg-accent-2"></div>
  <div class="content">
    <div class="accent-line"></div>
    <h1>${escapeHtml(heading)}</h1>
    ${subtitle ? `<p class="subtitle">${escapeHtml(subtitle)}</p>` : ""}
  </div>
  ${c.totalSlides ? `<div class="slide-num">1 / ${c.totalSlides}</div>` : ""}
</body></html>`;
}

function statsSlideHtml(heading: string, bullets: string[], c: SlideColors): string {
  // Extract number-like items for stat cards
  const stats = bullets.slice(0, 4).map(b => {
    const numMatch = b.match(/(\d[\d,.]*[%+kKmMbB]*)/);
    const num = numMatch ? numMatch[1] : "";
    const label = b.replace(numMatch?.[0] || "", "").replace(/^[\s:—-]+|[\s:—-]+$/g, "").trim();
    return { num, label };
  });

  const statCards = stats.map(s => `
    <div class="stat-card">
      <div class="stat-num">${escapeHtml(s.num)}</div>
      <div class="stat-label">${escapeHtml(s.label)}</div>
    </div>`).join("");

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;700;800&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: ${c.width}px; height: ${c.height}px;
    background: ${c.bgColor};
    font-family: 'Inter', system-ui, sans-serif;
    display: flex; flex-direction: column;
    padding: 80px; overflow: hidden;
  }
  h2 {
    font-size: ${c.width > 1200 ? 48 : 32}px; font-weight: 700;
    color: ${c.textColor}; margin-bottom: 60px;
    letter-spacing: -0.01em;
  }
  h2::after {
    content: ''; display: block; width: 60px; height: 3px;
    background: ${c.accent}; margin-top: 20px; border-radius: 2px;
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(${Math.min(stats.length, 4)}, 1fr);
    gap: 40px; flex: 1; align-content: center;
  }
  .stat-card {
    background: ${c.bgColor === "#ffffff" ? "#f8f9fc" : "#12122a"};
    border-radius: 16px; padding: 40px;
    border: 1px solid ${c.accent}20;
  }
  .stat-num {
    font-size: ${c.width > 1200 ? 56 : 36}px; font-weight: 800;
    color: ${c.accent}; margin-bottom: 12px;
  }
  .stat-label {
    font-size: ${c.width > 1200 ? 18 : 14}px; font-weight: 400;
    color: ${c.subtextColor}; line-height: 1.4;
  }
</style></head><body>
  <h2>${escapeHtml(heading)}</h2>
  <div class="stats-grid">${statCards}</div>
</body></html>`;
}

function contentSlideHtml(
  heading: string,
  subtitle: string,
  bullets: string[],
  c: SlideColors & { slideIndex?: number; totalSlides?: number }
): string {
  const bulletItems = bullets.slice(0, 6).map(b =>
    `<li>${escapeHtml(b)}</li>`
  ).join("\n");

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;700;800&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: ${c.width}px; height: ${c.height}px;
    background: ${c.bgColor};
    font-family: 'Inter', system-ui, sans-serif;
    display: flex; flex-direction: column;
    padding: 80px; overflow: hidden;
    position: relative;
  }
  .side-accent {
    position: absolute; top: 0; left: 0; width: 6px; height: 100%;
    background: linear-gradient(to bottom, ${c.accent}, ${c.accent}40);
  }
  h2 {
    font-size: ${c.width > 1200 ? 44 : 30}px; font-weight: 700;
    color: ${c.textColor}; margin-bottom: 16px;
    letter-spacing: -0.01em; padding-left: 20px;
  }
  .subtitle {
    font-size: ${c.width > 1200 ? 20 : 16}px; font-weight: 300;
    color: ${c.subtextColor}; margin-bottom: 48px; padding-left: 20px;
  }
  ul {
    list-style: none; flex: 1; display: flex;
    flex-direction: column; justify-content: center;
    gap: 24px; padding-left: 20px;
  }
  li {
    font-size: ${c.width > 1200 ? 24 : 18}px;
    color: ${c.textColor}; line-height: 1.5;
    padding-left: 32px; position: relative;
  }
  li::before {
    content: '';
    position: absolute; left: 0; top: 10px;
    width: 12px; height: 12px; border-radius: 50%;
    background: ${c.accent}30; border: 2px solid ${c.accent};
  }
  .slide-num {
    position: absolute; bottom: 40px; right: 60px;
    font-size: 14px; color: ${c.subtextColor}60; font-weight: 600;
  }
</style></head><body>
  <div class="side-accent"></div>
  <h2>${escapeHtml(heading)}</h2>
  ${subtitle ? `<p class="subtitle">${escapeHtml(subtitle)}</p>` : ""}
  ${bulletItems ? `<ul>${bulletItems}</ul>` : ""}
  ${c.totalSlides ? `<div class="slide-num">${(c.slideIndex || 0) + 1} / ${c.totalSlides}</div>` : ""}
</body></html>`;
}

// ─── Text Extraction Helpers ─────────────────────────────────────────────────

function extractHeading(prompt: string): string {
  // Look for quoted heading text first
  const quoted = prompt.match(/["']([^"']{3,80})["']/);
  if (quoted) return quoted[1];

  // Look for "heading/title: ..." pattern
  const headingMatch = prompt.match(/(?:heading|title|header)[:\s]+["']?([^"'\n.]{3,80})["']?/i);
  if (headingMatch) return headingMatch[1].trim();

  // Use first sentence as heading (up to 80 chars)
  const first = prompt.split(/[.\n]/)[0]?.trim() || "";
  if (first.length > 80) return first.slice(0, 77) + "...";
  return first;
}

function extractSubtitle(prompt: string): string {
  const match = prompt.match(/(?:subtitle|subheading|tagline)[:\s]+["']?([^"'\n]{3,150})["']?/i);
  return match ? match[1].trim() : "";
}

function extractBullets(prompt: string): string[] {
  const bullets: string[] = [];

  // Look for explicit bullet patterns: "- item", "• item", "* item", "1. item"
  // Matches at start of line OR after ". " (inline bullets from single-line slidePrompts)
  const bulletMatches = prompt.match(/(?:^|\n|(?<=\.\s))\s*(?:[-•*]|\d+[.)]) *(.+)/gm);
  if (bulletMatches?.length) {
    for (const b of bulletMatches) {
      // Clean the matched text: remove bullet prefix and any trailing period-started bullets
      let text = b.replace(/^\s*(?:[-•*]|\d+[.)]) */, "").trim();
      // If this captured multiple inline bullets, split them
      const inlineParts = text.split(/\.\s+[-•*]\s*/);
      if (inlineParts.length > 1) {
        for (const part of inlineParts) {
          const clean = part.replace(/\.+$/, "").trim();
          if (clean.length > 2) bullets.push(clean);
        }
      } else {
        text = text.replace(/\.+$/, "").trim();
        if (text.length > 2) bullets.push(text);
      }
    }
    if (bullets.length > 0) return bullets.slice(0, 6);
  }

  // Look for inline bullets separated by ". - " (common single-line format)
  const inlineBulletParts = prompt.split(/\.\s*-\s+/);
  if (inlineBulletParts.length >= 3) {
    // First part is the heading, rest are bullets
    for (let i = 1; i < inlineBulletParts.length; i++) {
      const text = inlineBulletParts[i].replace(/\.+$/, "").trim();
      if (text.length > 2) bullets.push(text);
    }
    if (bullets.length > 0) return bullets.slice(0, 6);
  }

  // Look for comma-separated lists after keywords like "include", "featuring", "with"
  const listMatch = prompt.match(/(?:include|including|featuring|with|cover|covering|points?|items?)[:\s]+(.+)/i);
  if (listMatch) {
    const items = listMatch[1].split(/[,;]/).map(s => s.trim()).filter(s => s.length > 2);
    if (items.length >= 2) return items.slice(0, 6);
  }

  // Fall back to sentences after the first one
  const sentences = prompt.split(/[.\n]/).map(s => s.trim()).filter(s => s.length > 10);
  return sentences.slice(1, 5);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ─── Renderer ────────────────────────────────────────────────────────────────

/**
 * Render slides to PNG images using Browserbase + Playwright.
 * Falls back to returning HTML if browser is unavailable.
 */
export async function renderSlides(options: RenderOptions): Promise<RenderedSlide[]> {
  const format = options.format || "deck";
  const style = options.style || "dark theme, modern, clean, professional";
  const width = options.width || (format === "carousel" ? 1080 : format === "infographic" ? 1080 : 1920);
  const height = options.height || (format === "carousel" ? 1080 : format === "infographic" ? 1920 : 1080);

  // Build HTML for each slide — pass full slide object for structured data path
  const htmlSlides = options.slides.map((slide, i) => {
    if (slide.html) return slide.html;
    return buildSlideHtml(
      slide.heading ? slide : slide.slidePrompt,
      style, i, options.slides.length, format
    );
  });

  // Try rendering with Browserbase + Playwright
  try {
    return await renderWithBrowser(htmlSlides, width, height);
  } catch (err) {
    console.warn("[content-renderer] Browser rendering failed, falling back to HTML encode:", err);
    // Fallback: return HTML as base64 (frontend can render in iframe)
    return htmlSlides.map((html, i) => ({
      index: i,
      image: Buffer.from(html).toString("base64"),
      label: `Slide ${i + 1}`,
    }));
  }
}

async function renderWithBrowser(
  htmlSlides: string[],
  width: number,
  height: number
): Promise<RenderedSlide[]> {
  const { createSession, closeSession } = await import("@/lib/browserbase");
  const { chromium } = await import(/* webpackIgnore: true */ "playwright-core");

  const session = await createSession("content-renderer");
  const connectUrl = (session as unknown as { connectUrl: string }).connectUrl;
  if (!connectUrl) throw new Error("No connectUrl from Browserbase session");

  const browser = await chromium.connectOverCDP(connectUrl);
  const results: RenderedSlide[] = [];

  try {
    const context = browser.contexts()[0] || await browser.newContext();

    for (let i = 0; i < htmlSlides.length; i++) {
      const page = await context.newPage();
      await page.setViewportSize({ width, height });
      await page.setContent(htmlSlides[i], { waitUntil: "networkidle" });
      // Wait for fonts to load
      await page.waitForTimeout(1500);
      const buffer = await page.screenshot({ type: "png" });
      const base64 = buffer.toString("base64");
      results.push({
        index: i,
        image: `data:image/png;base64,${base64}`,
        label: `Slide ${i + 1}`,
      });
      await page.close();
    }
  } finally {
    await browser.close().catch(() => {});
    await closeSession(session.id).catch(() => {});
  }

  return results;
}
