// ============================================================
// slot-filler — takes a template HTML string with {{slot_name}}
// markers and fills them with AI-generated content based on the
// DirectorBrief. Only activates when `brief.matched_format` is
// set AND the format's template HTML contains {{slot_name}} markers.
//
// Called from index.ts /generate route INSTEAD of renderSlide()
// when a matched format has a populated html_r2_key.
// ============================================================

import type { Env, DirectorBrief } from "../types.js";

export interface SlottedSlide {
  index: number;
  type: string;
  html: string;
}

type SlotDef = {
  type: "string" | "array";
  max?: number;
  required?: boolean;
  note?: string;
  of?: string | Record<string, { type: string; max?: number }>;
  min?: number;
  itemMax?: number;
};

type SlideSlots = Record<string, SlotDef>;
type SlotsSchema = Record<string, SlideSlots>;

// ============================================================
// Detect if a template has been marked with {{slot}} placeholders
// ============================================================
export function templateHasSlots(html: string): boolean {
  return /\{\{[a-z_][a-z0-9_.[\]]*\}\}/.test(html);
}

// ============================================================
// Split template HTML into per-slide sections using
// <!-- ============ SLIDE N ... ============ --> comments
// ============================================================
function splitIntoSlides(html: string): Array<{ index: number; html: string }> {
  const slideRegex = /<!--\s*={3,}\s*SLIDE\s+(\d+)[^=]*={3,}\s*-->/gi;
  const matches = [...html.matchAll(slideRegex)];

  if (matches.length === 0) {
    // No SLIDE comments → treat entire HTML as one slide
    return [{ index: 0, html }];
  }

  const slides: Array<{ index: number; html: string }> = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const start = (m.index ?? 0);
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? html.length) : html.length;
    slides.push({
      index: parseInt(m[1], 10) - 1, // SLIDE 1 → index 0
      html: html.slice(start, end),
    });
  }
  return slides;
}

// ============================================================
// For a given slide index + total slides, determine which
// schema key applies: "slide_0", "slide_N" (specific), "slide_n"
// (repeating middle), or "slide_last".
// ============================================================
function schemaKeyForSlide(idx: number, total: number, schema: SlotsSchema): string | null {
  const specific = `slide_${idx}`;
  if (schema[specific]) return specific;
  if (idx === 0 && schema.slide_0) return "slide_0";
  if (idx === total - 1 && schema.slide_last) return "slide_last";
  if (schema.slide_n) return "slide_n"; // repeating middle slides
  return null;
}

// ============================================================
// Call AI to fill all slots for a given slide
// ============================================================
async function fillSlide(
  env: Env,
  slideHtml: string,
  slots: SlideSlots,
  brief: DirectorBrief,
  slideIdx: number,
): Promise<Record<string, unknown>> {
  const slotDescriptions = Object.entries(slots)
    .filter(([key]) => !key.startsWith("_"))
    .map(([key, def]) => {
      if (def.type === "array") {
        const ofDesc = typeof def.of === "string"
          ? `array of strings (${def.min ?? 1}-${def.max ?? 4} items, max ${def.itemMax ?? 30} chars each)`
          : `array of objects (${def.min ?? 1}-${def.max ?? 4} items)`;
        return `- ${key}: ${ofDesc}${def.required ? " [required]" : ""}${def.note ? ` — ${def.note}` : ""}`;
      }
      return `- ${key}: string, max ${def.max ?? 60} chars${def.required ? " [required]" : ""}${def.note ? ` — ${def.note}` : ""}`;
    })
    .join("\n");

  const prompt = `You are filling content slots for slide ${slideIdx + 1} of a carousel.

GOAL: ${brief.goal}
RESEARCH: ${(brief.research ?? "").slice(0, 600)}

SLOTS TO FILL:
${slotDescriptions}

For array slots: return a JSON array. For string slots: return a string.
Return STRICT JSON object with exactly these keys: ${Object.keys(slots).filter(k => !k.startsWith("_")).join(", ")}

Rules:
- Be specific and concrete, adapted to the goal
- Keep strings within the max character limits
- Never invent statistics or quotes unless research provides them
- Match the energy of the goal (bold if it's a bold claim, factual if it's data-driven)

Return ONLY the JSON object, no preamble, no fences.`;

  try {
    const resp = await (env.AI as unknown as {
      run: (model: string, opts: Record<string, unknown>) => Promise<{ response?: string } | string>;
    }).run("@cf/meta/llama-4-scout-17b-16e-instruct", {
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      max_tokens: 1000,
      temperature: 0.5,
    });
    const text = typeof resp === "string" ? resp : ((resp as { response?: string }).response ?? "");
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    // Fallback: fill strings with goal-derived text, arrays with empty
    const fallback: Record<string, unknown> = {};
    for (const [key, def] of Object.entries(slots)) {
      if (key.startsWith("_")) continue;
      if (def.type === "array") {
        fallback[key] = [];
      } else {
        const words = brief.goal.split(/\s+/);
        const max = def.max ?? 60;
        fallback[key] = words.slice(0, max / 5).join(" ");
      }
    }
    return fallback;
  }
}

// ============================================================
// Apply filled slot values to the slide HTML
// Replaces {{slot_name}}, {{array_slot[N]}}, {{array.field}}
// ============================================================
function applySlots(slideHtml: string, values: Record<string, unknown>, slots: SlideSlots): string {
  let html = slideHtml;

  for (const [key, val] of Object.entries(values)) {
    const def = slots[key];
    if (!def) continue;

    if (def.type === "array" && Array.isArray(val)) {
      // Handle {{key[N]}} indexed placeholders
      for (let i = 0; i < val.length; i++) {
        const item = val[i];
        if (typeof item === "string") {
          html = html.replaceAll(`{{${key}[${i}]}}`, escapeHtml(item));
        } else if (typeof item === "object" && item !== null) {
          const obj = item as Record<string, string>;
          for (const [field, fval] of Object.entries(obj)) {
            html = html.replaceAll(`{{${key}[${i}].${field}}}`, escapeHtml(fval ?? ""));
            html = html.replaceAll(`{{${key}.${field}}}`, escapeHtml(fval ?? ""));
          }
        }
      }

      // Handle REPEAT blocks: <!-- REPEAT:key:start --> ... <!-- REPEAT:key:end -->
      const repeatRegex = new RegExp(
        `<!-- REPEAT:${key}:start -->([\\s\\S]*?)<!-- REPEAT:${key}:end -->`,
        "g"
      );
      html = html.replace(repeatRegex, (_, template: string) => {
        return val.map((item, i) => {
          let block = template;
          if (typeof item === "string") {
            block = block.replaceAll(`{{${key}.item}}`, escapeHtml(item));
            block = block.replaceAll(`{{${key}[${i}]}}`, escapeHtml(item));
          } else if (typeof item === "object" && item !== null) {
            const obj = item as Record<string, string>;
            for (const [field, fval] of Object.entries(obj)) {
              block = block.replaceAll(`{{${key}.${field}}}`, escapeHtml(fval ?? ""));
            }
          }
          return block;
        }).join("\n");
      });

    } else if (typeof val === "string") {
      html = html.replaceAll(`{{${key}}}`, escapeHtml(val));
    }
  }

  return html;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ============================================================
// Main entry — fills an entire format template and returns
// per-slide HTML strings (same shape as renderSlide output).
// ============================================================
export async function fillFormatTemplate(
  env: Env,
  brief: DirectorBrief,
  templateHtml: string,
  slotsSchemaJson: string,
): Promise<SlottedSlide[] | null> {
  // Quick check — if no slots, nothing to fill
  if (!templateHasSlots(templateHtml)) return null;

  let schema: SlotsSchema;
  try {
    schema = JSON.parse(slotsSchemaJson) as SlotsSchema;
  } catch {
    return null;
  }

  const slideFragments = splitIntoSlides(templateHtml);
  if (slideFragments.length === 0) return null;

  const total = slideFragments.length;
  const results: SlottedSlide[] = [];

  // Fill each slide in parallel (max 6 concurrent)
  const CONCURRENCY = 6;
  for (let i = 0; i < slideFragments.length; i += CONCURRENCY) {
    const batch = slideFragments.slice(i, i + CONCURRENCY);
    const filled = await Promise.all(
      batch.map(async (frag) => {
        const schemaKey = schemaKeyForSlide(frag.index, total, schema);
        if (!schemaKey) {
          // No schema → return slide as-is (CSS/static content)
          return { index: frag.index, type: "static", html: frag.html };
        }
        const slots = schema[schemaKey];
        const values = await fillSlide(env, frag.html, slots, brief, frag.index);
        const filledHtml = applySlots(frag.html, values, slots);
        return { index: frag.index, type: schemaKey, html: filledHtml };
      })
    );
    results.push(...filled);
  }

  return results.sort((a, b) => a.index - b.index);
}
