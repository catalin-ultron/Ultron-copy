// ============================================================
// Carousel swarm types — upgraded schema based on
// itchernetski/threads-carousel-claude-skill + frontend-carousel rules
// ============================================================

interface Env {
  AI: Ai;
  DESIGN_ASSETS: R2Bucket;
  CONTENT_FACTORY: R2Bucket;
  KNOWLEDGE: D1Database;
  STUDIO_ENDPOINT?: string;
  STUDIO_AUTH?: string;
  SLIDE_WIDTH?: string;
  SLIDE_HEIGHT?: string;
  /** Shared secret — all callers (Ultron app, internal tools) must send this in X-Ultron-Key. */
  ULTRON_API_KEY?: string;
}

// ============================================================
// ASSETS — user-supplied images, screenshots, brand logos
// ============================================================

/** An asset the narrator/studio can embed inside a slide. */
interface CarouselAsset {
  /** Stable ID: generated if not supplied on upload. */
  id: string;
  /** Human-readable description (helps narrator pick the right asset per slide). */
  description: string;
  /** Kind — drives default display styling (mockup frame vs logo vs raw image). */
  kind: "screenshot" | "logo" | "photo" | "illustration";
  /** Public or signed URL. For R2-stored assets this is a short-lived signed URL. */
  url: string;
  /** R2 storage key, if stored in our bucket. */
  r2_key?: string;
  width?: number;
  height?: number;
  /** Optional hint: "use this on the problem slide", "logo for the brand-slide", etc. */
  usage_hint?: string;
}

/** Request to auto-capture a screenshot via Browserbase before generation runs. */
interface ScreenshotRequest {
  url: string;
  description: string;
  viewport?: { width: number; height: number };
  usage_hint?: string;
}

/** Request to auto-fetch a brand logo via Clearbit. */
interface BrandLogoRequest {
  /** Company domain (e.g. "canva.com") OR company name (we'll best-effort resolve). */
  brand: string;
  description?: string;
  usage_hint?: string;
}

// Input
interface CarouselRequest {
  goal: string;
  research?: string;
  slides?: number;
  format?: FormatId;
  surface_hint?: SurfaceId;
  accent_hint?: AccentId;
  font_hint?: FontId;
  recipe_hint?: RecipeId;
  render?: {
    /** "png" / "carousel" = static PNGs per slide. "mp4" / "video" = stitched video. */
    format: "carousel" | "video" | "png" | "mp4";
    durationFrames?: number;
    fadeFrames?: number;
    /** Also produce a bundled PDF of all slides (adds one more output to the job). */
    include_pdf?: boolean;
  };
  /** User scope — assets are namespaced under this ID in R2. */
  user_id?: string;
  /** Pre-uploaded assets the narrator can place inside slides. */
  assets?: CarouselAsset[];
  /** URLs to screenshot via Browserbase before generation. Resolved into assets[]. */
  screenshot_urls?: ScreenshotRequest[];
  /** Brand logos to fetch via Clearbit. Resolved into assets[]. */
  brand_logos?: BrandLogoRequest[];
}

interface RenderJobHandle {
  job_id: string;
  format: "carousel" | "video" | "png" | "mp4";
  status_url: string;
}

// ============================================================
// STYLE AXES — 5 fonts × 8 surfaces × 11 accents × 6 formats
// (composed into a StylePreset per carousel, not per slide)
// ============================================================

type FontId = "minimal" | "editorial" | "clean" | "mono" | "condensed";

type SurfaceId =
  | "dark" | "white" | "light" | "paper"
  | "gradient" | "pastel" | "neon" | "ember";

type AccentId =
  | "yellow" | "red" | "teal" | "coral" | "orange"
  | "violet" | "lime" | "blue" | "fuchsia" | "pink" | "amber";

type FormatId =
  | "instagram-square" | "linkedin-square" | "threads-4x5"
  | "tiktok-9x16" | "story-9x16" | "wide-16x9";

type BgType =
  | "none" | "blobs" | "grid" | "lines" | "noise" | "bignumber" | "glow" | "paper";

interface FontStyle {
  id: FontId;
  name: string;
  fontFamily: string;
  hookFontFamily?: string;
  googleImport: string;
}

interface Surface {
  id: SurfaceId;
  name: string;
  bg: string;
  bgGradient?: string;
  textColor: string;
  textSecondary: string;
  accentColor: string;
}

interface Accent {
  id: AccentId;
  name: string;
  color: string;
}

interface FormatPreset {
  id: FormatId;
  name: string;
  w: number;
  h: number;
  platform: string;
}

interface StylePreset {
  id: string;
  name: string;
  format: FormatPreset;
  bg: string;
  bgGradient?: string;
  textColor: string;
  textSecondary: string;
  accentColor: string;
  highlightColor: string;
  fontFamily: string;
  hookFontFamily?: string;
  googleImport: string;
  bgType: BgType;
}

// ============================================================
// SLIDE DATA — 10 concrete slide types (no image/emoji for now)
// Each slide type has its own content fields
// ============================================================

type SlideType =
  | "hook"          // opening attention slide (big headline)
  | "body"          // teaching/content slide (title + body text)
  | "list"          // ordinal numbered list (1..N items)
  | "checklist"     // checkmark items (no ordinals)
  | "stats"         // 1-3 big numbers with labels
  | "number"        // single hero number + title + context
  | "quote"         // testimonial / quote block
  | "process"       // numbered steps with connectors
  | "comparison"    // left (bad) vs right (good) columns
  | "cta";          // closing call-to-action

interface SlideData {
  index: number;
  type: SlideType;

  // Common
  badge?: string;
  title?: string;
  text?: string;
  /** A word/phrase inside `text` or `title` to highlight in the accent color. */
  highlight?: string;
  highlightStyle?: "default" | "italic-box";
  handle?: string;

  // quote
  author?: string;
  role?: string;

  // stats — 1 to 3 big numbers
  stats?: { value: string; label: string }[];

  // list / checklist — 3 to 6 items
  items?: string[];

  // number — single hero number slide
  bigNumber?: string;

  // process — 3 to 5 steps
  steps?: { title: string; text?: string }[];

  // comparison
  leftLabel?: string;
  leftItems?: string[];
  rightLabel?: string;
  rightItems?: string[];

  // icons — name from curated Lucide vocabulary (e.g. "Zap", "TrendingUp")
  iconName?: string;
  /** Where to place the icon: badge = inside the badge chip; hero = large above title; corner = decorative corner mark. */
  iconPosition?: "badge" | "hero" | "corner" | "inline";
  /** Brand logo key (simple-icons slug, e.g. "canva", "google", "claude") — rendered via Simple Icons. */
  brandIcon?: string;

  // external assets — reference to an asset by id from CarouselRequest.assets
  assetId?: string;
  /** How to render the asset: bezel = device mockup frame; blur = blurred background with overlay; fill = edge-to-edge; inline = inside content area. */
  assetDisplay?: "bezel" | "blur" | "fill" | "inline";
  imageCaption?: string;
}

// ============================================================
// RECIPES — pacing tracks from frontend-carousel best-practices
// ============================================================

type RecipeId = "teach" | "story" | "data" | "contrarian" | "listicle";

interface Recipe {
  id: RecipeId;
  name: string;
  description: string;
  /** Default slide sequence — can be trimmed/extended to match requested length. */
  sequence: SlideType[];
  /** Preferred tone hint for Narrator. */
  tone: string;
}

// ============================================================
// FORMATS — concrete carousel templates (D1 `formats` rows)
// ============================================================

type FormatSource = "builtin" | "user" | "community";
type FormatVisibility = "public" | "private";
type FormatStatus = "draft" | "published" | "archived";
type JobToBeDone =
  | "case_study"
  | "listicle"
  | "tutorial"
  | "explainer"
  | "announcement"
  | "comparison";

/** Slot contract for a single slide inside a template. Values are JSON. */
type SlotsSchema = Record<string, Record<string, unknown>>;

/** Row in D1 `formats`. HTML blob lives in R2 at html_r2_key. */
interface FormatRow {
  id: string;
  name: string;
  version: number;
  parent_id: string | null;
  source: FormatSource;
  owner_user_id: string | null;
  visibility: FormatVisibility;
  status: FormatStatus;
  recipe_id: RecipeId;
  job_to_be_done: JobToBeDone;
  language: string;
  length_slides: number;
  /** JSON-encoded SlideType[] (same shape as Recipe.sequence). */
  slides: string;
  /** JSON-encoded string[] of tags. */
  tags: string;
  /** JSON-encoded style preset: {font, surface, accent, format, bgType}. */
  style_preset: string;
  /** JSON-encoded SlotsSchema. */
  slots_schema: string;
  html_r2_key: string | null;
  thumbnail_r2_key: string | null;
  preview_url: string | null;
  weight: number;
  usage_count: number;
  engagement_score: number;
  rating_avg: number;
  rating_count: number;
  created_at: number;
  updated_at: number;
}

/** Event row in D1 `format_usage_events` — drives swarm learning. */
interface FormatUsageEvent {
  id?: number;
  format_id: string;
  format_version: number;
  user_id: string | null;
  event_type: "generated" | "rendered" | "published" | "shared" | "engaged" | "rated";
  goal: string | null;
  metadata: string | null;
  created_at: number;
}

// ============================================================
// AGENT OUTPUTS
// ============================================================

interface DirectorBrief {
  goal: string;
  research: string;
  total_slides: number;
  recipe: RecipeId;
  style_preset_id: string; // composed id like "clean-dark-orange"
  font_id: FontId;
  surface_id: SurfaceId;
  accent_id: AccentId;
  format_id: FormatId;
  bg_type: BgType;
  slide_plan: Array<{
    index: number;
    type: SlideType;
    intent: string; // one-line hint for the Narrator
  }>;
  /** Resolved assets (user uploads + captured screenshots + fetched logos) available to narrator. */
  available_assets?: CarouselAsset[];
  /** If the Director matched a D1 format, this is its id+version. Lets renderer/studio reuse the template. */
  matched_format?: { id: string; version: number; score: number } | null;
}

// ============================================================
// ENFORCER
// ============================================================

interface EnforcerResult {
  slide_index: number;
  pass: boolean;
  violations: string[];
  warnings: string[];
  score: number;
}

// ============================================================
// OUTPUT
// ============================================================

interface RenderedSlide {
  index: number;
  type: SlideType;
  html: string;
  pass: boolean;
  violations: string[];
  warnings: string[];
  score: number;
}

interface CarouselOutput {
  ok: boolean;
  recipe: RecipeId;
  style: {
    font: FontId;
    surface: SurfaceId;
    accent: AccentId;
    format: FormatId;
    bgType: BgType;
  };
  slides: RenderedSlide[];
  adjacency_violations: string[];
  global_warnings: string[];
  /** Assets the swarm resolved and stored in R2 before generation. */
  assets?: CarouselAsset[];
  render?: RenderJobHandle;
  /** Packaged artifact — hook + caption + slide preview URLs. Persisted to R2 and
   *  meant to be saved into Ultron's brain_artifacts table by the caller. */
  artifact?: {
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
    slides: Array<{
      index: number;
      type: string;
      html_preview_url: string;
      png_url: string | null;
      excerpt: string;
    }>;
    thumbnail_url: string | null;
    preview_url: string;
    r2_prefix: string;
    created_at: number;
    studio?: { job_id: string; status_url: string } | null;
  };
  error?: string;
}

export type {
  Env,
  CarouselRequest,
  CarouselAsset,
  ScreenshotRequest,
  BrandLogoRequest,
  RenderJobHandle,
  FontId,
  SurfaceId,
  AccentId,
  FormatId,
  BgType,
  FontStyle,
  Surface,
  Accent,
  FormatPreset,
  StylePreset,
  SlideType,
  SlideData,
  RecipeId,
  Recipe,
  FormatSource,
  FormatVisibility,
  FormatStatus,
  JobToBeDone,
  SlotsSchema,
  FormatRow,
  FormatUsageEvent,
  DirectorBrief,
  EnforcerResult,
  RenderedSlide,
  CarouselOutput,
};
