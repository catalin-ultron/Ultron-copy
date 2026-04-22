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
import { storeAsset, downloadUrl, resolveAssetUrl } from "./assets/store.js";
import { captureScreenshot } from "./assets/capture.js";
import { fetchBrandLogo } from "./assets/brand-logo.js";

type EnvWithSecrets = Env & {
  BROWSERBASE_API_KEY?: string;
  BROWSERBASE_PROJECT_ID?: string;
};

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

    // Stage 0: Resolve external assets (user uploads + screenshots + brand logos) into R2.
    // Every asset ends up as a CarouselAsset record so the narrator can place it.
    const resolvedAssets: CarouselAsset[] = [];

    // 0a: user-supplied assets (already in body.assets with URLs — download + re-store under our R2)
    for (const a of body.assets ?? []) {
      try {
        const dl = await downloadUrl(a.url);
        const stored = await storeAsset(env, {
          userId: body.user_id,
          bytes: dl.bytes,
          contentType: dl.contentType,
          description: a.description,
          kind: a.kind,
          usage_hint: a.usage_hint,
          width: a.width,
          height: a.height,
        });
        resolvedAssets.push(stored);
      } catch (e) {
        assetWarnings.push(`asset '${a.description}' failed: ${errMsg(e)}`);
      }
    }

    // 0b: screenshot_urls → capture via studio's /screenshot (falls back to Microlink)
    for (const s of body.screenshot_urls ?? []) {
      try {
        const shot = await captureScreenshot({
          studioEndpoint: env.STUDIO_ENDPOINT ?? "",
          studioAuth: env.STUDIO_AUTH,
          url: s.url,
          viewport: s.viewport,
        });
        const stored = await storeAsset(env, {
          userId: body.user_id,
          bytes: shot.bytes,
          contentType: shot.contentType,
          description: s.description,
          kind: "screenshot",
          usage_hint: s.usage_hint,
          width: shot.width,
          height: shot.height,
        });
        resolvedAssets.push(stored);
      } catch (e) {
        assetWarnings.push(`screenshot '${s.url}' failed: ${errMsg(e)}`);
      }
    }

    // 0c: brand_logos → Clearbit / Google fallback
    for (const b of body.brand_logos ?? []) {
      try {
        const logo = await fetchBrandLogo(b.brand);
        const stored = await storeAsset(env, {
          userId: body.user_id,
          bytes: logo.bytes,
          contentType: logo.contentType,
          description: b.description ?? `Logo: ${b.brand}`,
          kind: "logo",
          usage_hint: b.usage_hint,
        });
        resolvedAssets.push(stored);
      } catch (e) {
        assetWarnings.push(`brand logo '${b.brand}' failed: ${errMsg(e)}`);
      }
    }

    // Rewrite asset urls to absolute (worker origin + /assets/get/<key>) so
    // downstream (studio Chromium) can fetch them over HTTPS.
    const absoluteAssets: CarouselAsset[] = resolvedAssets.map((a) => ({
      ...a,
      url: a.r2_key ? resolveAssetUrl(workerOrigin, a.r2_key) : a.url,
    }));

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
