// ============================================================
// artifact-packager — turns a rendered carousel (slides[] + preset)
// into a shippable artifact: hook + caption + per-slide preview urls +
// combined preview HTML in R2. Returned to Ultron for inline display
// and persistence to brain_artifacts.
// ============================================================

import type { Env, RenderedSlide, SlideData, DirectorBrief, StylePreset } from "../types.js";

const ARTIFACT_PREFIX = "carousels";

export interface ArtifactSlide {
  index: number;
  type: string;
  /** Public-signed URL served by swarm: /artifacts/:id/slide/:idx.html */
  html_preview_url: string;
  /** Set by studio when PNG render completes; null until then. */
  png_url: string | null;
  /** Short snippet of the slide's text content, for Brain list preview. */
  excerpt: string;
}

export interface Artifact {
  id: string;
  kind: "carousel";
  title: string;
  hook: string;
  caption: string;
  format_id: string | null;
  format_version: number | null;
  slide_count: number;
  aspect_ratio: string; // "1:1" | "4:5" | "9:16" | etc
  width: number;
  height: number;
  slides: ArtifactSlide[];
  thumbnail_url: string | null;  // filled once studio renders
  preview_url: string;           // combined preview HTML (all slides vertically stacked)
  r2_prefix: string;             // "carousels/<id>/"
  created_at: number;
  /** Studio job reference for async PNG/MP4 rendering. */
  studio?: { job_id: string; status_url: string } | null;
}

function shortId(): string {
  // 16 hex chars + timebase prefix for sort-by-time
  const t = Date.now().toString(36);
  const r = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `crs_${t}_${r}`;
}

function excerptFromSlide(s: SlideData): string {
  const chunks: string[] = [];
  if (s.title) chunks.push(s.title);
  if (s.text) chunks.push(s.text);
  if (s.bigNumber) chunks.push(s.bigNumber);
  if (s.items && s.items.length) chunks.push(s.items.join(" • "));
  const raw = chunks.join(" — ").replace(/\s+/g, " ").trim();
  return raw.length > 140 ? raw.slice(0, 137) + "…" : raw;
}

function aspectRatio(w: number, h: number): string {
  const g = (a: number, b: number): number => (b === 0 ? a : g(b, a % b));
  const d = g(w, h);
  return `${w / d}:${h / d}`;
}

function composePreviewHtml(slides: RenderedSlide[], preset: StylePreset, title: string): string {
  const slideBlocks = slides
    .map(
      (s) => `<div class="slide-wrap">
  <div class="slide-inner">${s.html}</div>
  <div class="slide-label">Slide ${s.index + 1} — ${s.type}</div>
</div>`
    )
    .join("\n");
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=1120">
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; padding: 40px 20px; background: #0b0b0b; display: flex; flex-direction: column; align-items: center; gap: 28px; font-family: system-ui, sans-serif; }
  .slide-wrap { display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .slide-inner { width: ${preset.format.w}px; height: ${preset.format.h}px; overflow: hidden; border-radius: 24px; box-shadow: 0 20px 60px rgba(0,0,0,0.5); }
  .slide-label { color: #888; font-size: 13px; font-family: ui-monospace, Menlo, monospace; }
  h1.title { color: #fff; font-weight: 800; font-size: 22px; margin: 12px 0 4px; }
</style>
</head><body>
<h1 class="title">${escapeHtml(title)}</h1>
${slideBlocks}
</body></html>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Use Workers AI to summarise the slides into hook + caption + title. */
async function synthesizeHookAndCaption(
  env: Env,
  goal: string,
  slides: SlideData[],
): Promise<{ hook: string; caption: string; title: string }> {
  const condensed = slides
    .map((s) => {
      const parts: string[] = [`[${s.type}]`];
      if (s.title) parts.push(s.title);
      if (s.text) parts.push(s.text);
      if (s.items?.length) parts.push(s.items.slice(0, 4).join("; "));
      if (s.bigNumber) parts.push(`big=${s.bigNumber}`);
      return parts.filter(Boolean).join(" • ");
    })
    .join("\n");

  const prompt = `You are writing the SOCIAL post that goes with a carousel.

GOAL: ${goal}

SLIDES (condensed):
${condensed}

Return STRICT JSON with THREE fields:
{
  "title":   "short title (max 60 chars, no emojis)",
  "hook":    "1-sentence attention-grabbing opener for the first line of the post (max 120 chars, no emojis, no hashtags)",
  "caption": "3-5 line caption to be posted with the carousel. Plain prose, no emojis, end with 2-4 short #hashtags on their own line."
}

No markdown, no preamble, no commentary.`;

  try {
    const resp = await (env.AI as unknown as {
      run: (model: string, opts: Record<string, unknown>) => Promise<{ response?: string } | string>;
    }).run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      max_tokens: 400,
      temperature: 0.5,
    });
    const text = typeof resp === "string" ? resp : (resp.response ?? "");
    const parsed = JSON.parse(text) as { title?: string; hook?: string; caption?: string };
    return {
      title: (parsed.title || goal).slice(0, 80),
      hook: (parsed.hook || goal).slice(0, 140),
      caption: (parsed.caption || goal).slice(0, 2000),
    };
  } catch {
    return { title: goal.slice(0, 80), hook: goal.slice(0, 140), caption: goal };
  }
}

export interface PackageArgs {
  env: Env;
  brief: DirectorBrief;
  preset: StylePreset;
  slides: SlideData[];
  rendered: RenderedSlide[];
  workerOrigin: string;
  studio?: { job_id: string; status_url: string } | null;
}

export async function packageArtifact(args: PackageArgs): Promise<Artifact> {
  const { env, brief, preset, slides, rendered, workerOrigin, studio } = args;
  const id = shortId();
  const prefix = `${ARTIFACT_PREFIX}/${id}/`;

  // 1) Write each rendered slide's HTML into R2 so Ultron can iframe it for previews.
  //    (PNG previews arrive asynchronously via studio, once the job finishes.)
  await Promise.all(
    rendered.map((s) =>
      env.CONTENT_FACTORY.put(`${prefix}slide_${s.index}.html`, s.html, {
        httpMetadata: { contentType: "text/html; charset=utf-8" },
      }),
    ),
  );

  // 2) Write the combined preview HTML (used for "open in canvas" / sharing).
  const { title, hook, caption } = await synthesizeHookAndCaption(env, brief.goal, slides);
  const combined = composePreviewHtml(rendered, preset, title);
  await env.CONTENT_FACTORY.put(`${prefix}preview.html`, combined, {
    httpMetadata: { contentType: "text/html; charset=utf-8" },
  });

  // 3) Build the artifact object Ultron will consume.
  const base = workerOrigin.replace(/\/+$/, "");
  const artifactSlides: ArtifactSlide[] = rendered.map((s, i) => ({
    index: s.index,
    type: s.type,
    html_preview_url: `${base}/artifacts/${id}/slide/${s.index}.html`,
    png_url: null,
    excerpt: excerptFromSlide(slides[i] ?? ({} as SlideData)),
  }));

  const artifact: Artifact = {
    id,
    kind: "carousel",
    title,
    hook,
    caption,
    format_id: brief.matched_format?.id ?? null,
    format_version: brief.matched_format?.version ?? null,
    slide_count: rendered.length,
    aspect_ratio: aspectRatio(preset.format.w, preset.format.h),
    width: preset.format.w,
    height: preset.format.h,
    slides: artifactSlides,
    thumbnail_url: null,
    preview_url: `${base}/artifacts/${id}/preview.html`,
    r2_prefix: prefix,
    created_at: Date.now(),
    studio: studio ?? null,
  };

  // 4) Persist the artifact metadata JSON alongside the slides so /artifacts/:id can return it.
  await env.CONTENT_FACTORY.put(`${prefix}artifact.json`, JSON.stringify(artifact, null, 2), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  return artifact;
}

/** Fetch an artifact metadata JSON from R2 (powers GET /artifacts/:id). */
export async function loadArtifact(env: Env, id: string): Promise<Artifact | null> {
  const obj = await env.CONTENT_FACTORY.get(`${ARTIFACT_PREFIX}/${id}/artifact.json`);
  if (!obj) return null;
  try {
    return JSON.parse(await obj.text()) as Artifact;
  } catch {
    return null;
  }
}

/** Fetch a single slide's HTML blob (powers GET /artifacts/:id/slide/:idx.html). */
export async function loadArtifactSlide(env: Env, id: string, idx: number): Promise<string | null> {
  const obj = await env.CONTENT_FACTORY.get(`${ARTIFACT_PREFIX}/${id}/slide_${idx}.html`);
  if (!obj) return null;
  return await obj.text();
}

/** Fetch the combined preview HTML (powers GET /artifacts/:id/preview.html). */
export async function loadArtifactPreview(env: Env, id: string): Promise<string | null> {
  const obj = await env.CONTENT_FACTORY.get(`${ARTIFACT_PREFIX}/${id}/preview.html`);
  if (!obj) return null;
  return await obj.text();
}
