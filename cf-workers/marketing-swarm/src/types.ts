interface Env {
  AI: Ai;
  DESIGN_ASSETS: R2Bucket;
  CONTENT_FACTORY: R2Bucket;
  STUDIO_ENDPOINT?: string;
  STUDIO_AUTH?: string;
}

interface CarouselRequest {
  goal: string;
  research?: string;
  slides?: number;
  style?: "dark" | "light";
}

interface SlideBrief {
  goal: string;
  research: string;
  slides: number;
  style: "dark" | "light";
  tone: string;
  design_variance: number;
  motion_intensity: number;
  visual_density: number;
  aida_sequence: AidaSlot[];
}

interface AidaSlot {
  index: number;
  aida_role: "attention" | "interest" | "desire" | "action";
  layout_hint: string;
}

interface SlideCopy {
  index: number;
  kicker: string;
  headline: string;
  subhead?: string;
  body?: string;
  metric_value?: string;
  metric_label?: string;
  cta?: string;
  items?: string[];
  quote?: string;
  attribution?: string;
}

interface LibrarianOutput {
  slide_index: number;
  recommended_template: string;
  fallback_template: string;
  style_keywords: string[];
  suggested_icons: string[];
  color_accent: string;
  font_pairing: FontPairing;
}

interface FontPairing {
  heading: string;
  body: string;
  google_import: string;
}

interface SlideSpec {
  index: number;
  template_id: string;
  copy: SlideCopy;
  style_variant: "dark" | "light";
  accent_color: string;
  font_pairing: FontPairing;
  suggested_icons: string[];
  html?: string;
}

interface EnforcerResult {
  slide_index: number;
  pass: boolean;
  violations: string[];
  score: number;
}

interface CarouselOutput {
  ok: boolean;
  slides: RenderedSlide[];
  violations: string[];
  error?: string;
}

interface RenderedSlide {
  index: number;
  html: string;
  png_url?: string;
  template_id: string;
  pass: boolean;
  violations: string[];
  score: number;
}

export type {
  Env,
  CarouselRequest,
  SlideBrief,
  AidaSlot,
  SlideCopy,
  LibrarianOutput,
  FontPairing,
  SlideSpec,
  EnforcerResult,
  CarouselOutput,
  RenderedSlide,
};
