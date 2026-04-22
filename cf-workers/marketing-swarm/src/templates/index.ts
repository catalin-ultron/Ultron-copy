import type { SlideData, StylePreset, SlideType } from "../types.js";
import { renderHook } from "./hook.js";
import { renderBody } from "./body.js";
import { renderList } from "./list.js";
import { renderChecklist } from "./checklist.js";
import { renderStats } from "./stats.js";
import { renderNumber } from "./number.js";
import { renderQuote } from "./quote.js";
import { renderProcess } from "./process.js";
import { renderComparison } from "./comparison.js";
import { renderCta } from "./cta.js";

type Renderer = (data: SlideData, preset: StylePreset, total: number) => string;

const REGISTRY: Record<SlideType, Renderer> = {
  hook: renderHook,
  body: renderBody,
  list: renderList,
  checklist: renderChecklist,
  stats: renderStats,
  number: renderNumber,
  quote: renderQuote,
  process: renderProcess,
  comparison: renderComparison,
  cta: renderCta,
};

export function renderSlide(data: SlideData, preset: StylePreset, total: number): string {
  const fn = REGISTRY[data.type] ?? REGISTRY.body;
  return fn(data, preset, total);
}

export function listSlideTypes(): SlideType[] {
  return Object.keys(REGISTRY) as SlideType[];
}
