import type {
  Env, CarouselRequest, CarouselOutput, RenderedSlide, StylePreset, CarouselAsset,
  FormatRow,
} from "./types.js";
import { runDirector } from "./agents/director.js";
import { runNarrator } from "./agents/narrator.js";
import { runEnforcer } from "./agents/enforcer.js";
import { runHook, type HookRequest } from "./agents/hook.js";
import { runCaption, type CaptionRequest } from "./agents/caption.js";
import {
  packageArtifact,
  loadArtifact,
  loadArtifactSlide,
  loadArtifactPreview,
  type Artifact,
} from "./agents/artifact-packager.js";
import { renderSlide } from "./templates/index.js";
import {
  FONT_STYLES, SURFACES, ACCENTS, FORMAT_PRESETS, composePreset,
} from "./knowledge/presets.js";
import { RECIPES } from "./knowledge/recipes.js";
import { storeAsset, downloadUrl } from "./assets/store.js";
import { findFormats, getFormat, fetchFormatHtml, logFormatEvent, bumpFormatCounters } from "./knowledge/formats-repo.js";
import { fillFormatTemplate, templateHasSlots } from "./agents/slot-filler.js";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health is public; every other endpoint requires X-Ultron-Key.
    if (url.pathname === "/health") {
      return json({
        ok: true,
        service: "ultron-marketing-swarm",
        version: "3.1.0",
        recipes: Object.keys(RECIPES),
        fonts: Object.keys(FONT_STYLES),
        surfaces: Object.keys(SURFACES),
        accents: Object.keys(ACCENTS),
        formats: Object.keys(FORMAT_PRESETS),
        capabilities: ["/hook", "/caption", "/generate", "/formats", "/formats/:id", "/preview", "/assets"],
      });
    }

    // Public asset fetch by key (served with cache headers, no auth by design).
    if (url.pathname.startsWith("/assets/get/") && request.method === "GET") {
      return handleAssetGet(url.pathname.replace("/assets/get/", ""), env);
    }

    // Public HTML blob routes — consumed by iframes in the user's browser, so no
    // X-Ultron-Key header is available. Artifact IDs are random 16+ char hex,
    // effectively unguessable and equivalent to pre-signed URLs.
    const publicSlide = url.pathname.match(/^\/artifacts\/([A-Za-z0-9_]+)\/slide\/(\d+)\.html$/);
    if (publicSlide && request.method === "GET") {
      return handleGetArtifactSlide(publicSlide[1], Number(publicSlide[2]), env);
    }
    const publicPreview = url.pathname.match(/^\/artifacts\/([A-Za-z0-9_]+)\/preview\.html$/);
    if (publicPreview && request.method === "GET") {
      return handleGetArtifactPreview(publicPreview[1], env);
    }

    // All other routes require auth.
    const authErr = checkAuth(request, env);
    if (authErr) return authErr;

    if (url.pathname === "/hook" && request.method === "POST") {
      return handleHook(request, env);
    }

    if (url.pathname === "/caption" && request.method === "POST") {
      return handleCaption(request, env);
    }

    if (url.pathname === "/generate" && request.method === "POST") {
      return handleGenerate(request, env);
    }

    if (url.pathname === "/preview" && request.method === "POST") {
      return handlePreview(request, env);
    }

    if (url.pathname === "/formats" && request.method === "GET") {
      return handleListFormats(url, env);
    }

    const formatGet = url.pathname.match(/^\/formats\/([^/]+)$/);
    if (formatGet && request.method === "GET") {
      return handleGetFormat(formatGet[1], url, env);
    }

    const artifactGet = url.pathname.match(/^\/artifacts\/([A-Za-z0-9_]+)$/);
    if (artifactGet && request.method === "GET") {
      return handleGetArtifact(artifactGet[1], env);
    }

    if (url.pathname === "/assets/upload" && request.method === "POST") {
      return handleAssetUpload(request, env);
    }

    return json({ ok: false, error: "Not found" }, 404);
  },
};

function checkAuth(request: Request, env: Env): Response | null {
  // If no key is configured in the env, allow everything (dev mode).
  if (!env.ULTRON_API_KEY) return null;
  const provided = request.headers.get("X-Ultron-Key");
  if (!provided || provided !== env.ULTRON_API_KEY) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  return null;
}

async function handleHook(request: Request, env: Env): Promise<Response> {
  let body: HookRequest;
  try { body = await request.json() as HookRequest; }
  catch { return json({ ok: false, error: "Invalid JSON body" }, 400); }
  const out = await runHook(env, body);
  return json(out, out.ok ? 200 : 422);
}

async function handleCaption(request: Request, env: Env): Promise<Response> {
  let body: CaptionRequest;
  try { body = await request.json() as CaptionRequest; }
  catch { return json({ ok: false, error: "Invalid JSON body" }, 400); }
  const out = await runCaption(env, body);
  return json(out, out.ok ? 200 : 422);
}

async function handleListFormats(url: URL, env: Env): Promise<Response> {
  const user_id = url.searchParams.get("user_id") ?? undefined;
  const jtbd = url.searchParams.get("jtbd") ?? undefined;
  const recipe = url.searchParams.get("recipe") ?? undefined;
  const tagsParam = url.searchParams.get("tags_any");
  const limit = Number(url.searchParams.get("limit") ?? "20");
  const tags_any = tagsParam ? tagsParam.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
  const rows = await findFormats(env, {
    owner_user_id: user_id,
    job_to_be_done: jtbd as never,
    recipe_id: recipe as never,
    tags_any,
    limit,
  });
  return json({ ok: true, formats: rows.map((r) => projectFormat(r)) });
}

async function handleGetFormat(id: string, url: URL, env: Env): Promise<Response> {
  const versionParam = url.searchParams.get("version");
  const version = versionParam ? Number(versionParam) : undefined;
  const row = await getFormat(env, id, version);
  if (!row) return json({ ok: false, error: "format not found" }, 404);
  return json({ ok: true, format: projectFormat(row, true) });
}

async function handleGetArtifact(id: string, env: Env): Promise<Response> {
  const art = await loadArtifact(env, id);
  if (!art) return json({ ok: false, error: "artifact not found" }, 404);
  return json({ ok: true, artifact: art });
}

async function handleGetArtifactSlide(id: string, idx: number, env: Env): Promise<Response> {
  const html = await loadArtifactSlide(env, id, idx);
  if (!html) return new Response("not found", { status: 404 });
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

async function handleGetArtifactPreview(id: string, env: Env): Promise<Response> {
  const html = await loadArtifactPreview(env, id);
  if (!html) return new Response("not found", { status: 404 });
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

function projectFormat(row: FormatRow, includeSchema = false) {
  let slides: unknown, style: unknown, tags: unknown, schema: unknown;
  try { slides = JSON.parse(row.slides); } catch { slides = []; }
  try { style = JSON.parse(row.style_preset); } catch { style = {}; }
  try { tags = JSON.parse(row.tags); } catch { tags = []; }
  if (includeSchema) {
    try { schema = JSON.parse(row.slots_schema || "{}"); } catch { schema = {}; }
  }
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    source: row.source,
    owner_user_id: row.owner_user_id,
    visibility: row.visibility,
    status: row.status,
    recipe_id: row.recipe_id,
    job_to_be_done: row.job_to_be_done,
    language: row.language,
    length_slides: row.length_slides,
    slide_types: slides,
    style_preset: style,
    tags,
    preview_url: row.preview_url,
    usage_count: row.usage_count,
    engagement_score: row.engagement_score,
    rating_avg: row.rating_avg,
    ...(includeSchema ? { slots_schema: schema } : {}),
  };
}

async function handleAssetUpload(request: Request, env: Env): Promise<Response> {
  try {
    const body = await request.json() as {
      user_id?: string;
      url?: string;
      description?: string;
      kind?: CarouselAsset["kind"];
      usage_hint?: string;
    };
    if (!body.url) return json({ ok: false, error: "Field 'url' is required" }, 400);
    if (!body.description) return json({ ok: false, error: "Field 'description' is required" }, 400);
    const dl = await downloadUrl(body.url);
    const asset = await storeAsset(env, {
      userId: body.user_id,
      bytes: dl.bytes,
      contentType: dl.contentType,
      description: body.description,
      kind: body.kind ?? "photo",
      usage_hint: body.usage_hint,
    });
    return json({ ok: true, asset });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json({ ok: false, error: msg }, 500);
  }
}

async function handleAssetGet(key: string, env: Env): Promise<Response> {
  if (!key) return new Response("missing key", { status: 400 });
  const obj = await env.CONTENT_FACTORY.get(key);
  if (!obj) return new Response("not found", { status: 404 });
  const contentType = obj.httpMetadata?.contentType || "application/octet-stream";
  return new Response(obj.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600",
    },
  });
}

async function handleGenerate(request: Request, env: Env): Promise<Response> {
  let body: CarouselRequest;
  try {
    body = await request.json() as CarouselRequest;
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }
  if (!body.goal) return json({ ok: false, error: "Field 'goal' is required" }, 400);

  try {
    const assetWarnings: string[] = [];
    const workerOrigin = new URL(request.url).origin;

    // Stage 0: Resolve external assets via studio's /capture-assets endpoint.
    // Studio has Playwright Chromium + R2 client — it screenshots, fetches brand
    // logos, downloads direct URLs, and writes everything to R2 in one call.
    let absoluteAssets: CarouselAsset[] = [];
    if (env.STUDIO_ENDPOINT && (body.assets?.length || body.screenshot_urls?.length || body.brand_logos?.length)) {
      try {
        const captureResp = await fetch(`${env.STUDIO_ENDPOINT.replace(/\/+$/, "")}/capture-assets`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(env.STUDIO_AUTH ? { Authorization: env.STUDIO_AUTH } : {}),
          },
          body: JSON.stringify({
            user_id: body.user_id,
            worker_origin: workerOrigin,
            screenshots: body.screenshot_urls,
            brand_logos: body.brand_logos,
            direct_assets: body.assets?.map((a) => ({
              url: a.url,
              description: a.description,
              kind: a.kind,
              usage_hint: a.usage_hint,
            })),
          }),
        });
        if (captureResp.ok) {
          const captureJson = await captureResp.json() as {
            ok: boolean;
            assets: CarouselAsset[];
            warnings?: string[];
          };
          absoluteAssets = captureJson.assets ?? [];
          for (const w of captureJson.warnings ?? []) assetWarnings.push(w);
        } else {
          assetWarnings.push(`capture-assets HTTP ${captureResp.status}`);
        }
      } catch (e) {
        assetWarnings.push(`capture-assets failed: ${errMsg(e)}`);
      }
    }

    // Stage 1: Director — recipe + preset + slide plan (consults D1 formats lib).
    const brief = await runDirector(env, body);
    brief.available_assets = absoluteAssets;

    // If the director matched a format, log usage + bump counters (fire-and-forget).
    if (brief.matched_format) {
      const mf = brief.matched_format;
      logFormatEvent(env, {
        format_id: mf.id,
        format_version: mf.version,
        user_id: body.user_id ?? null,
        event_type: "generated",
        goal: body.goal,
        metadata: JSON.stringify({ score: mf.score, recipe: brief.recipe }),
      }).catch(() => {});
      bumpFormatCounters(env, mf.id, { usage: 1 }).catch(() => {});
    }

    // Compose the shared StylePreset for all slides
    const preset = composePreset(
      FONT_STYLES[brief.font_id],
      SURFACES[brief.surface_id],
      ACCENTS[brief.accent_id],
      FORMAT_PRESETS[brief.format_id],
      brief.bg_type,
    );

    // Stage 2: Narrator — fill SlideData per slide (asset-aware)
    const slides = await runNarrator(env, brief);

    // Stage 3: Render HTML per slide.
    // If a matched format has a slotted template ({{slot_name}} markers in its R2 HTML),
    // use the slot-filler for pixel-perfect template hydration. Otherwise fall back to the
    // TypeScript template renderers (which still apply the format's visual style + recipe).
    let htmlPerSlide: string[];
    let slotFilled = false;

    if (brief.matched_format?.id) {
      try {
        const fmtRow = await getFormat(env, brief.matched_format.id);
        if (fmtRow?.html_r2_key && fmtRow.slots_schema) {
          const templateHtml = await fetchFormatHtml(env, fmtRow);
          if (templateHtml && templateHasSlots(templateHtml)) {
            const slotted = await fillFormatTemplate(env, brief, templateHtml, fmtRow.slots_schema);
            if (slotted && slotted.length > 0) {
              // Pad or trim to match slide count
              htmlPerSlide = Array.from({ length: brief.total_slides }, (_, i) =>
                (slotted[i]?.html ?? slotted[slotted.length - 1]?.html ?? "")
              );
              slotFilled = true;
            }
          }
        }
      } catch (e) {
        // Slot-filling failed → fall back to TypeScript renderers silently
        console.error("[slot-filler] failed, falling back:", e);
      }
    }

    if (!slotFilled) {
      htmlPerSlide = slides.map((s) => renderSlide(s, preset, brief.total_slides));
    }

    // Stage 4: Enforcer — per-slide + adjacency
    const { per_slide, adjacency } = runEnforcer(slides, htmlPerSlide!);

    const renderedSlides: RenderedSlide[] = slides.map((s, i) => ({
      index: s.index,
      type: s.type,
      html: htmlPerSlide![i],
      pass: per_slide[i]?.pass ?? false,
      violations: per_slide[i]?.violations ?? [],
      warnings: per_slide[i]?.warnings ?? [],
      score: per_slide[i]?.score ?? 0,
    }));

    const allPass = per_slide.every((r) => r.pass) && adjacency.length === 0;

    const output: CarouselOutput = {
      ok: true,
      recipe: brief.recipe,
      style: {
        font: brief.font_id,
        surface: brief.surface_id,
        accent: brief.accent_id,
        format: brief.format_id,
        bgType: brief.bg_type,
      },
      slides: renderedSlides,
      adjacency_violations: adjacency,
      global_warnings: [...assetWarnings],
      assets: absoluteAssets,
    };

    // Stage 4b: Package an artifact (hook + caption + per-slide preview URLs +
    // combined preview.html in R2). This is what Ultron persists to brain_artifacts
    // and renders inline in the chat as a swipeable carousel.
    let artifact: Artifact | null = null;
    try {
      artifact = await packageArtifact({
        env,
        brief,
        preset,
        slides,
        rendered: renderedSlides,
        workerOrigin,
        studio: null, // filled after studio dispatch below
      });
      output.artifact = artifact;
    } catch (e) {
      output.global_warnings.push(`artifact packaging failed: ${errMsg(e)}`);
    }

    // Stage 5: Studio — hand structured slide data off to remotion-studio for PNG/MP4 render
    if (env.STUDIO_ENDPOINT && body.render) {
      try {
        const studioFormat = (body.render.format === "video" || body.render.format === "mp4") ? "video" : "carousel";
        const studioPayload = {
          format: studioFormat,
          width: preset.format.w,
          height: preset.format.h,
          slides: slides.map((s) => ({
            data: s,
            durationFrames: body.render?.durationFrames ?? 90,
          })),
          style: {
            font: brief.font_id,
            surface: brief.surface_id,
            accent: brief.accent_id,
            bgType: brief.bg_type,
          },
          goal: body.goal,
          fadeFrames: body.render.fadeFrames,
          include_pdf: body.render.include_pdf === true,
          assets: absoluteAssets.map((a) => ({
            id: a.id,
            url: a.url,
            kind: a.kind,
            width: a.width,
            height: a.height,
          })),
        };
        const studioResp = await fetch(`${env.STUDIO_ENDPOINT.replace(/\/+$/, "")}/render`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(env.STUDIO_AUTH ? { Authorization: env.STUDIO_AUTH } : {}),
          },
          body: JSON.stringify(studioPayload),
        });
        if (studioResp.ok) {
          const studioJson = await studioResp.json() as { jobId?: string; status_url?: string };
          if (studioJson.jobId) {
            const statusUrl = `${env.STUDIO_ENDPOINT.replace(/\/+$/, "")}/jobs/${studioJson.jobId}`;
            output.render = {
              job_id: studioJson.jobId,
              format: body.render.format,
              status_url: statusUrl,
            };
            // Update the stored artifact metadata with the studio job ref
            // so Ultron can poll for PNG completion.
            if (artifact) {
              artifact.studio = { job_id: studioJson.jobId, status_url: statusUrl };
              await env.CONTENT_FACTORY.put(
                `${artifact.r2_prefix}artifact.json`,
                JSON.stringify(artifact, null, 2),
                { httpMetadata: { contentType: "application/json; charset=utf-8" } },
              );
            }
          } else {
            output.global_warnings.push("studio returned no jobId");
          }
        } else {
          output.global_warnings.push(`studio HTTP ${studioResp.status}`);
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        output.global_warnings.push(`studio dispatch failed: ${msg}`);
      }
    }

    // Store to R2 for downstream (Puppeteer → PNG → publish pipeline)
    if (env.CONTENT_FACTORY) {
      const key = `carousels/${Date.now()}-${slugify(body.goal)}.json`;
      await env.CONTENT_FACTORY.put(key, JSON.stringify(output), {
        httpMetadata: { contentType: "application/json" },
      });
      output.global_warnings.push(`stored: ${key}`);
    }

    return json(output, allPass ? 200 : 207);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack?.split("\n").slice(0, 4).join(" | ") : "";
    console.error("generate failed:", msg, stack);
    return json({ ok: false, error: msg, stack }, 500);
  }
}

async function handlePreview(request: Request, env: Env): Promise<Response> {
  let body: {
    type?: string;
    font?: string;
    surface?: string;
    accent?: string;
    format?: string;
    bgType?: string;
    data?: Record<string, unknown>;
  };
  try {
    body = await request.json() as typeof body;
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const font = FONT_STYLES[(body.font as keyof typeof FONT_STYLES) ?? "clean"] ?? FONT_STYLES.clean;
  const surface = SURFACES[(body.surface as keyof typeof SURFACES) ?? "dark"] ?? SURFACES.dark;
  const accent = ACCENTS[(body.accent as keyof typeof ACCENTS) ?? "orange"] ?? ACCENTS.orange;
  const format = FORMAT_PRESETS[(body.format as keyof typeof FORMAT_PRESETS) ?? "instagram-square"] ?? FORMAT_PRESETS["instagram-square"];
  const preset: StylePreset = composePreset(
    font, surface, accent, format,
    (body.bgType as StylePreset["bgType"]) ?? "none",
  );

  const data = {
    index: 0,
    type: (body.type ?? "hook") as never,
    ...(body.data ?? {}),
  } as unknown as import("./types.js").SlideData;

  const html = renderSlide(data, preset, 6);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function slugify(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
