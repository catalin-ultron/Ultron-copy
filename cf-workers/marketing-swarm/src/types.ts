// ============================================================
// Carousel swarm types — upgraded schema based on
// itchernetski/threads-carousel-claude-skill + frontend-carousel rules
// ============================================================

interface Env {
  AI: Ai;
  DESIGN_ASSETS: R2Bucket;
  CONTENT_FACTORY: R2Bucket;
  STUDIO_ENDPOINT?: string;
  STUDIO_AUTH?: string;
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
    format: "carousel" | "video";
    durationFrames?: number;
    fadeFrames?: number;
  };
}

interface RenderJobHandle {
  job_id: string;
  format: "carousel" | "video";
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
  render?: RenderJobHandle;
  error?: string;
}

export type {
  Env,
  CarouselRequest,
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
  DirectorBrief,
  EnforcerResult,
  RenderedSlide,
  CarouselOutput,
};
