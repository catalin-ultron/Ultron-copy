// ============================================================
// caption — capability endpoint: generate ONE caption from the
// D1 `captions` library. Mirrors hook.ts shape.
// ============================================================

import type { Env } from "../types.js";

interface CaptionRow {
  id: string;
  category: string;
  tone: string;
  structure: string;
  variables: string;    // JSON [{name,type,example}]
  cta_type: string;
  tags: string;         // JSON string[]
  length_target: string;
  weight: number;
}

export interface CaptionRequest {
  goal: string;
  category?: string;
  tone?: string;        // "bold" | "vulnerable" | ...
  tags_any?: string[];
  length_target?: string; // "short" | "medium" | "long"
  variable_values?: Record<string, string>;
  pool_size?: number;
  /** If set, we turn the raw template into a finished caption (longer workers-ai call). */
  render?: boolean;
  /** Company/brand context from user profile. Used to personalise fills. */
  company_profile?: {
    name?: string;
    industry?: string;
    target_audience?: string;
    value_proposition?: string;
    tone_of_voice?: string;
  };
}

export interface CaptionResponse {
  ok: boolean;
  caption: string | null;
  template_id: string | null;
  category: string | null;
  tone: string | null;
  variables_used: Record<string, string>;
  error?: string;
}

function pickWeighted<T extends { weight: number }>(rows: T[]): T | null {
  if (rows.length === 0) return null;
  const total = rows.reduce((s, r) => s + (r.weight || 1), 0);
  let pick = Math.random() * total;
  for (const r of rows) {
    pick -= (r.weight || 1);
    if (pick <= 0) return r;
  }
  return rows[rows.length - 1];
}

async function fillVariables(
  env: Env,
  template: string,
  vars: Array<{ name: string; type: string; example?: string }>,
  preset: Record<string, string>,
  goal: string,
  company?: CaptionRequest["company_profile"],
): Promise<Record<string, string>> {
  const needs = vars.filter((v) => !(v.name in preset));
  if (needs.length === 0) return preset;

  const brandCtx = company
    ? `BRAND CONTEXT:\n- Company: ${company.name || "the user's company"}\n- Industry: ${company.industry || "unspecified"}\n- Audience: ${company.target_audience || "professionals"}\n- Value prop: ${company.value_proposition || "unspecified"}\n`
    : "";

  const prompt = `You are filling placeholders in a social caption template, tailored to a specific brand.

GOAL: ${goal}
${brandCtx}
TEMPLATE:
${template}

RULES:
- Write values that feel authentic to this brand's voice and audience.
- DO NOT copy examples verbatim — use them only to understand the expected format/length.
- Replace any reference to "{brand}" or "{ai_tool}" with the actual company name / tool.
- For "hook" placeholder: write one strong opening sentence (max 12 words).
- For "part_N" placeholders: write 1-3 sentences of body copy.

${needs.map((v) => `- {${v.name}} [type: ${v.type}${v.example ? `, e.g. "${v.example}"` : ""}]`).join("\n")}

Return STRICT JSON only: { "${needs.map((v) => v.name).join('":"...", "')}":"..." }
No preamble, no markdown fences.`;

  try {
    const resp = await (env.AI as unknown as {
      run: (model: string, opts: Record<string, unknown>) => Promise<{ response?: string } | string>;
    }).run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      max_tokens: 300,
      temperature: 0.6,
    });
    const text = typeof resp === "string" ? resp : (resp.response ?? "");
    const parsed = JSON.parse(text) as Record<string, string>;
    return { ...preset, ...parsed };
  } catch {
    const out = { ...preset };
    for (const v of needs) out[v.name] = v.example || `{${v.name}}`;
    return out;
  }
}

async function finalRender(
  env: Env,
  draft: string,
  goal: string,
  tone: string,
  length_target: string,
  company?: CaptionRequest["company_profile"],
): Promise<string> {
  const brandCtx = company?.name ? `\nBRAND: ${company.name} — ${company.value_proposition || ""}` : "";
  const prompt = `Polish this draft caption. Keep the exact structure and beats, but tighten language and remove fluff.
Replace any placeholder text like "{brand}" or "{ai_tool}" with the actual brand name if provided.

GOAL: ${goal}${brandCtx}
TONE: ${tone}
LENGTH TARGET: ${length_target}

DRAFT:
${draft}

Return ONLY the final caption text. No preamble, no markdown, no labels.`;
  try {
    const resp = await (env.AI as unknown as {
      run: (model: string, opts: Record<string, unknown>) => Promise<{ response?: string } | string>;
    }).run("@cf/qwen/qwen2.5-coder-32b-instruct", {
      messages: [{ role: "user", content: prompt }],
      max_tokens: 800,
      temperature: 0.4,
    });
    const text = typeof resp === "string" ? resp : (resp.response ?? "");
    return text.trim() || draft;
  } catch {
    return draft;
  }
}

export async function runCaption(env: Env, req: CaptionRequest): Promise<CaptionResponse> {
  if (!req.goal || !req.goal.trim()) {
    return { ok: false, caption: null, template_id: null, category: null, tone: null, variables_used: {}, error: "goal is required" };
  }

  const clauses: string[] = [];
  const params: unknown[] = [];
  if (req.category) { clauses.push("category = ?"); params.push(req.category); }
  if (req.tone) { clauses.push("tone = ?"); params.push(req.tone); }
  if (req.length_target) { clauses.push("length_target = ?"); params.push(req.length_target); }
  if (req.tags_any && req.tags_any.length > 0) {
    const likes = req.tags_any.map(() => "tags LIKE ?").join(" OR ");
    clauses.push(`(${likes})`);
    for (const t of req.tags_any) params.push(`%"${t}"%`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const poolSize = Math.max(1, Math.min(req.pool_size ?? 8, 32));
  const sql = `SELECT id, category, tone, structure, variables, cta_type, tags, length_target, weight
               FROM captions ${where}
               ORDER BY RANDOM() LIMIT ?`;
  params.push(poolSize);

  const res = await env.KNOWLEDGE.prepare(sql).bind(...params).all<CaptionRow>();
  const rows = (res.results ?? []) as CaptionRow[];
  if (rows.length === 0) {
    return { ok: false, caption: null, template_id: null, category: null, tone: null, variables_used: {}, error: "no captions matched" };
  }

  const chosen = pickWeighted(rows) as CaptionRow;
  let vars: Array<{ name: string; type: string; example?: string }> = [];
  try { vars = JSON.parse(chosen.variables) as typeof vars; } catch { vars = []; }

  const values = await fillVariables(env, chosen.structure, vars, req.variable_values ?? {}, req.goal, req.company_profile);

  let draft = chosen.structure;
  for (const [name, value] of Object.entries(values)) {
    draft = draft.replaceAll(`{${name}}`, value);
  }

  const finalText = req.render === false
    ? draft
    : await finalRender(env, draft, req.goal, chosen.tone, chosen.length_target, req.company_profile);

  return {
    ok: true,
    caption: finalText,
    template_id: chosen.id,
    category: chosen.category,
    tone: chosen.tone,
    variables_used: values,
  };
}
