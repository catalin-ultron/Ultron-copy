import type { Env, CarouselRequest, CarouselOutput, RenderedSlide } from "./types.js";
import { runDirector } from "./agents/director.js";
import { runNarrator } from "./agents/narrator.js";
import { runLibrarian } from "./agents/librarian.js";
import { runArchitect } from "./agents/architect.js";
import { runEnforcer } from "./agents/enforcer.js";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health check
    if (url.pathname === "/health") {
      return json({ ok: true, service: "ultron-marketing-swarm", version: "2.0.0" });
    }

    // Generate carousel
    if (url.pathname === "/generate" && request.method === "POST") {
      return handleGenerate(request, env);
    }

    // Preview single template (dev util)
    if (url.pathname === "/preview" && request.method === "POST") {
      return handlePreview(request, env);
    }

    return json({ ok: false, error: "Not found" }, 404);
  },
};

async function handleGenerate(request: Request, env: Env): Promise<Response> {
  let body: CarouselRequest;
  try {
    body = await request.json() as CarouselRequest;
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  if (!body.goal || typeof body.goal !== "string") {
    return json({ ok: false, error: "Field 'goal' is required" }, 400);
  }

  const req: CarouselRequest = {
    goal: body.goal,
    research: body.research ?? "",
    slides: Math.min(Math.max(body.slides ?? 6, 3), 8),
    style: body.style ?? "dark",
  };

  try {
    // Stage 1: Director — produce AIDA-structured brief
    const brief = await runDirector(env, req);

    // Stage 2: Narrator — write copy for each slide
    const copies = await runNarrator(env, brief);

    // Stage 3: Librarian — recommend templates, fonts, icons (deterministic)
    const libOutputs = await runLibrarian(env, copies, brief.aida_sequence, brief.tone);

    // Stage 4: Architect — select final template + render HTML
    const specs = await runArchitect(env, brief, copies, libOutputs);

    // Stage 5: Enforcer — quality gate
    const enforcerResults = runEnforcer(specs);

    // Build output
    const slides: RenderedSlide[] = specs.map((spec, i) => {
      const check = enforcerResults[i];
      return {
        index: spec.index,
        html: spec.html ?? "",
        template_id: spec.template_id,
        pass: check?.pass ?? false,
        violations: check?.violations ?? [],
        score: check?.score ?? 0,
      };
    });

    const allPass = enforcerResults.every((r) => r.pass);
    const totalViolations = enforcerResults.flatMap((r) => r.violations);

    const output: CarouselOutput = {
      ok: true,
      slides,
      violations: totalViolations,
    };

    // Optionally store to R2
    if (env.CONTENT_FACTORY && req.goal) {
      const key = `carousels/${Date.now()}-${slugify(req.goal)}.json`;
      await env.CONTENT_FACTORY.put(key, JSON.stringify(output), {
        httpMetadata: { contentType: "application/json" },
      });
    }

    return json(output, allPass ? 200 : 207);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return json({ ok: false, error: msg }, 500);
  }
}

async function handlePreview(request: Request, env: Env): Promise<Response> {
  let body: { template_id?: string; copy?: Record<string, unknown>; accent_color?: string };
  try {
    body = await request.json() as typeof body;
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const { renderTemplate } = await import("./templates/index.js");

  const spec = {
    index: 0,
    template_id: body.template_id ?? "hero-cinematic",
    copy: {
      index: 0,
      kicker: (body.copy?.kicker as string) ?? "PREVIEW",
      headline: (body.copy?.headline as string) ?? "Your headline here",
      subhead: (body.copy?.subhead as string) ?? "Supporting context goes here.",
      body: (body.copy?.body as string) ?? "",
      items: (body.copy?.items as string[]) ?? [],
    },
    style_variant: "dark" as const,
    accent_color: body.accent_color ?? "#FF8918",
    font_pairing: {
      heading: "Outfit",
      body: "Manrope",
      google_import: "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700&display=swap');",
    },
    suggested_icons: ["arrow-right", "check-circle", "zap", "star"],
  };

  const html = renderTemplate(spec);
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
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
