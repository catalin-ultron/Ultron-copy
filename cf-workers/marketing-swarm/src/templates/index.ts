import type { SlideSpec } from "../types.js";
import { renderHeroCinematic } from "./hero-cinematic.js";
import { renderHeroAsymmetric } from "./hero-asymmetric.js";
import { renderHeroEditorial } from "./hero-editorial.js";
import { renderBentoFeature } from "./bento-feature.js";
import { renderMetricProof } from "./metric-proof.js";
import { renderComparisonQuote } from "./comparison-quote.js";
import { renderListInsight } from "./list-insight.js";
import { renderCtaClose } from "./cta-close.js";

const REGISTRY: Record<string, (spec: SlideSpec) => string> = {
  "hero-cinematic": renderHeroCinematic,
  "hero-asymmetric": renderHeroAsymmetric,
  "hero-editorial": renderHeroEditorial,
  "bento-feature": renderBentoFeature,
  "metric-proof": renderMetricProof,
  "comparison-quote": renderComparisonQuote,
  "list-insight": renderListInsight,
  "cta-close": renderCtaClose,
};

export function renderTemplate(spec: SlideSpec): string {
  const fn = REGISTRY[spec.template_id] ?? REGISTRY["hero-cinematic"];
  return fn(spec);
}

export function listTemplates(): string[] {
  return Object.keys(REGISTRY);
}
