/**
 * Marketing Swarm client — thin HTTP wrapper around the
 * `ultron-marketing-swarm` Cloudflare Worker.
 *
 * The swarm owns all carousel/hook/caption/formats generation.
 * Ultron never touches the swarm's D1 or R2 directly; it only calls
 * these endpoints with the user's Supabase UUID, and persists the
 * returned artifact metadata to its own `brain_artifacts` table.
 *
 * Env vars (set in Vercel/Railway/CI):
 *   MARKETING_SWARM_URL  — e.g. https://ultron-marketing-swarm.<subdomain>.workers.dev
 *   MARKETING_SWARM_KEY  — shared secret, must match worker's ULTRON_API_KEY
 */

const SWARM_URL = (process.env.MARKETING_SWARM_URL || "").replace(/\/+$/, "");
const SWARM_KEY = process.env.MARKETING_SWARM_KEY || "";

function headers(extra: Record<string, string> = {}): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json", ...extra };
  if (SWARM_KEY) h["X-Ultron-Key"] = SWARM_KEY;
  return h;
}

function ensureConfigured(): { ok: true } | { ok: false; error: string } {
  if (!SWARM_URL) return { ok: false, error: "MARKETING_SWARM_URL is not configured" };
  return { ok: true };
}

// ============================================================
// Shapes returned by the worker (mirror the worker's TypeScript).
// Keep these loose — worker is the source of truth.
// ============================================================

export interface SwarmArtifactSlide {
  index: number;
  type: string;
  html_preview_url: string;
  png_url: string | null;
  excerpt: string;
}

export interface SwarmArtifact {
  id: string;
  kind: "carousel";
  title: string;
  hook: string;
  caption: string;
  format_id: string | null;
  format_version: number | null;
  slide_count: number;
  aspect_ratio: string;
  width: number;
  height: number;
  slides: SwarmArtifactSlide[];
  thumbnail_url: string | null;
  preview_url: string;
  r2_prefix: string;
  created_at: number;
  studio?: { job_id: string; status_url: string } | null;
}

export interface SwarmFormat {
  id: string;
  name: string;
  version: number;
  source: "builtin" | "user" | "community";
  visibility: "public" | "private";
  status: string;
  recipe_id: string;
  job_to_be_done: string;
  language: string;
  length_slides: number;
  slide_types: string[];
  style_preset: Record<string, unknown>;
  tags: string[];
  preview_url: string | null;
  usage_count: number;
  engagement_score: number;
  rating_avg: number;
  slots_schema?: Record<string, unknown>;
}

// ============================================================
// /hook
// ============================================================

export interface SwarmCompanyProfile {
  name?: string;
  industry?: string;
  target_audience?: string;
  value_proposition?: string;
  tone_of_voice?: string;
}

export interface GenerateHookInput {
  goal: string;
  category?: string;
  tags?: string[];
  variables?: Record<string, string>;
  userId?: string;
  companyProfile?: SwarmCompanyProfile;
}

export interface GenerateHookOutput {
  ok: boolean;
  hook: string | null;
  template_id: string | null;
  category: string | null;
  variables_used: Record<string, string>;
  error?: string;
}

export async function generateHook(input: GenerateHookInput): Promise<GenerateHookOutput> {
  const c = ensureConfigured();
  if (!c.ok) return { ok: false, hook: null, template_id: null, category: null, variables_used: {}, error: c.error };
  try {
    const res = await fetch(`${SWARM_URL}/hook`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        goal: input.goal,
        category: input.category,
        tags_any: input.tags,
        variable_values: input.variables,
        company_profile: input.companyProfile,
      }),
    });
    return (await res.json()) as GenerateHookOutput;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, hook: null, template_id: null, category: null, variables_used: {}, error: msg };
  }
}

// ============================================================
// /caption
// ============================================================

export interface GenerateCaptionInput {
  goal: string;
  category?: string;
  tone?: string;
  tags?: string[];
  lengthTarget?: "short" | "medium" | "long";
  variables?: Record<string, string>;
  render?: boolean;
  userId?: string;
  companyProfile?: SwarmCompanyProfile;
}

export interface GenerateCaptionOutput {
  ok: boolean;
  caption: string | null;
  template_id: string | null;
  category: string | null;
  tone: string | null;
  variables_used: Record<string, string>;
  error?: string;
}

export async function generateCaption(input: GenerateCaptionInput): Promise<GenerateCaptionOutput> {
  const c = ensureConfigured();
  if (!c.ok) {
    return { ok: false, caption: null, template_id: null, category: null, tone: null, variables_used: {}, error: c.error };
  }
  try {
    const res = await fetch(`${SWARM_URL}/caption`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        goal: input.goal,
        category: input.category,
        tone: input.tone,
        tags_any: input.tags,
        length_target: input.lengthTarget,
        variable_values: input.variables,
        render: input.render,
        company_profile: input.companyProfile,
      }),
    });
    return (await res.json()) as GenerateCaptionOutput;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, caption: null, template_id: null, category: null, tone: null, variables_used: {}, error: msg };
  }
}

// ============================================================
// /generate (carousel)
// ============================================================

export interface GenerateCarouselInput {
  goal: string;
  research?: string;
  slides?: number;
  format?: "instagram-square" | "linkedin-square" | "threads-4x5" | "tiktok-9x16" | "story-9x16" | "wide-16x9";
  /** Style hints — all optional. */
  surfaceHint?: string;
  accentHint?: string;
  fontHint?: string;
  recipeHint?: string;
  /** Render sidecars (PNG/MP4/PDF) via the Remotion studio. */
  render?: { format: "carousel" | "video" | "png" | "mp4"; include_pdf?: boolean };
  userId?: string;
}

export interface GenerateCarouselOutput {
  ok: boolean;
  artifact: SwarmArtifact | null;
  warnings: string[];
  error?: string;
}

export async function generateCarousel(input: GenerateCarouselInput): Promise<GenerateCarouselOutput> {
  const c = ensureConfigured();
  if (!c.ok) return { ok: false, artifact: null, warnings: [], error: c.error };
  try {
    const res = await fetch(`${SWARM_URL}/generate`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        goal: input.goal,
        research: input.research,
        slides: input.slides,
        format: input.format,
        surface_hint: input.surfaceHint,
        accent_hint: input.accentHint,
        font_hint: input.fontHint,
        recipe_hint: input.recipeHint,
        render: input.render,
        user_id: input.userId,
      }),
    });
    const body = await res.json() as { ok?: boolean; artifact?: SwarmArtifact; global_warnings?: string[]; error?: string };
    return {
      ok: body.ok !== false && !!body.artifact,
      artifact: body.artifact ?? null,
      warnings: body.global_warnings ?? [],
      error: body.error,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, artifact: null, warnings: [], error: msg };
  }
}

// ============================================================
// /formats (list + single)
// ============================================================

export interface ListFormatsInput {
  userId?: string;
  jtbd?: string;
  recipe?: string;
  tags?: string[];
  limit?: number;
}

export async function listFormats(input: ListFormatsInput = {}): Promise<{ ok: boolean; formats: SwarmFormat[]; error?: string }> {
  const c = ensureConfigured();
  if (!c.ok) return { ok: false, formats: [], error: c.error };
  try {
    const params = new URLSearchParams();
    if (input.userId) params.set("user_id", input.userId);
    if (input.jtbd) params.set("jtbd", input.jtbd);
    if (input.recipe) params.set("recipe", input.recipe);
    if (input.tags?.length) params.set("tags_any", input.tags.join(","));
    if (input.limit) params.set("limit", String(input.limit));
    const res = await fetch(`${SWARM_URL}/formats?${params}`, { headers: headers() });
    const body = await res.json() as { ok?: boolean; formats?: SwarmFormat[]; error?: string };
    return { ok: body.ok !== false, formats: body.formats ?? [], error: body.error };
  } catch (e) {
    return { ok: false, formats: [], error: e instanceof Error ? e.message : String(e) };
  }
}

export async function getFormat(id: string, version?: number): Promise<{ ok: boolean; format: SwarmFormat | null; error?: string }> {
  const c = ensureConfigured();
  if (!c.ok) return { ok: false, format: null, error: c.error };
  try {
    const qs = version ? `?version=${version}` : "";
    const res = await fetch(`${SWARM_URL}/formats/${encodeURIComponent(id)}${qs}`, { headers: headers() });
    if (res.status === 404) return { ok: false, format: null, error: "format not found" };
    const body = await res.json() as { ok?: boolean; format?: SwarmFormat; error?: string };
    return { ok: body.ok !== false, format: body.format ?? null, error: body.error };
  } catch (e) {
    return { ok: false, format: null, error: e instanceof Error ? e.message : String(e) };
  }
}

// ============================================================
// /artifacts/:id (refetch a previously generated artifact)
// ============================================================

export async function getArtifact(id: string): Promise<SwarmArtifact | null> {
  const c = ensureConfigured();
  if (!c.ok) return null;
  try {
    const res = await fetch(`${SWARM_URL}/artifacts/${encodeURIComponent(id)}`, { headers: headers() });
    if (!res.ok) return null;
    const body = await res.json() as { artifact?: SwarmArtifact };
    return body.artifact ?? null;
  } catch {
    return null;
  }
}
