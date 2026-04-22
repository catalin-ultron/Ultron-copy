import type {
  Env, CarouselRequest, CarouselOutput, RenderedSlide, StylePreset, CarouselAsset,
} from "./types.js";
import { runDirector } from "./agents/director.js";
import { runNarrator } from "./agents/narrator.js";
import { runEnforcer } from "./agents/enforcer.js";
import { renderSlide } from "./templates/index.js";
import {
  FONT_STYLES, SURFACES, ACCENTS, FORMAT_PRESETS, composePreset,
} from "./knowledge/presets.js";
import { RECIPES } from "./knowledge/recipes.js";
import { storeAsset, downloadUrl } from "./assets/store.js";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return json({
        ok: true,
        service: "ultron-marketing-swarm",
        version: "3.0.0",
        recipes: Object.keys(RECIPES),
        fonts: Object.keys(FONT_STYLES),
        surfaces: Object.keys(SURFACES),
        accents: Object.keys(ACCENTS),
        formats: Object.keys(FORMAT_PRESETS),
      });
    }

    if (url.pathname === "/generate" && request.method === "POST") {
      return handleGenerate(request, env);
    }

    if (url.pathname === "/preview" && request.method === "POST") {
      return handlePreview(request, env);
    }

    if (url.pathname === "/assets/upload" && request.method === "POST") {
      return handleAssetUpload(request, env);
    }

    if (url.pathname.startsWith("/assets/get/") && request.method === "GET") {
      return handleAssetGet(url.pathname.replace("/assets/get/", ""), env);
    }

    return json({ ok: false, error: "Not found" }, 404);
  },
};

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

    // Stage 1: Director — recipe + preset + slide plan
    const brief = await runDirector(env, body);
    brief.available_assets = absoluteAssets;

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

    // Stage 3: Render HTML per slide
    const htmlPerSlide = slides.map((s) => renderSlide(s, preset, brief.total_slides));

    // Stage 4: Enforcer — per-slide + adjacency
    const { per_slide, adjacency } = runEnforcer(slides, htmlPerSlide);

    const renderedSlides: RenderedSlide[] = slides.map((s, i) => ({
      index: s.index,
      type: s.type,
      html: htmlPerSlide[i],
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
            output.render = {
              job_id: studioJson.jobId,
              format: body.render.format,
              status_url: `${env.STUDIO_ENDPOINT.replace(/\/+$/, "")}/jobs/${studioJson.jobId}`,
            };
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
