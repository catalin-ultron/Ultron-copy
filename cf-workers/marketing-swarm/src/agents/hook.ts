// ============================================================
// hook — capability endpoint: generate ONE viral hook from the
// D1 `hooks` library, fill its {snake_case} variables via Workers AI,
// and return the final line. Cheap (single 8b-llama call, ~200 tokens).
// ============================================================

import type { Env } from "../types.js";

interface HookRow {
  id: string;
  category: string;
  hook_template: string;
  variables: string; // JSON [{name,type,example}]
  tags: string;      // JSON string[]
  weight: number;
}

export interface HookRequest {
  goal: string;
  category?: string;      // "Educational" | "Storytelling" | "Authority" | ...
  tags_any?: string[];
  /** Optional values for specific variables, e.g. {audience:"founders"}. */
  variable_values?: Record<string, string>;
  /** Pick from N best candidates then pick one. Default 8. */
  pool_size?: number;
  /** Company/brand context from user profile. Used to personalise fills. */
  company_profile?: {
    name?: string;
    industry?: string;
    target_audience?: string;
    value_proposition?: string;
    tone_of_voice?: string;
  };
}

export interface HookResponse {
  ok: boolean;
  hook: string | null;
  template_id: string | null;
  category: string | null;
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
  company?: HookRequest["company_profile"],
): Promise<Record<string, string>> {
  const needs = vars.filter((v) => !(v.name in preset));
  if (needs.length === 0) return preset;

  const brandCtx = company
    ? `BRAND CONTEXT:\n- Company: ${company.name || "the user's company"}\n- Industry: ${company.industry || "unspecified"}\n- Audience: ${company.target_audience || "professionals"}\n- Value prop: ${company.value_proposition || "unspecified"}\n`
    : "";

  const prompt = `You are filling in placeholders for a viral social-media hook tailored to a specific brand.

GOAL: ${goal}
${brandCtx}
TEMPLATE: ${template}

RULES:
- Write ONE short value (2-6 words max) per placeholder that fits the goal AND the brand context.
- DO NOT copy examples literally — use them only to understand the type of value needed.
- Adapt every fill to reflect the brand's actual context.
- If a placeholder refers to "brand" or "company", use the company name above.

${needs.map((v) => `- {${v.name}} [type: ${v.type}${v.example ? `, e.g. "${v.example}"` : ""}]`).join("\n")}

Return STRICT JSON: { "${needs.map((v) => v.name).join('":"...", "')}":"..." }
No preamble, no markdown.`;

  try {
    const resp = await (env.AI as unknown as {
      run: (model: string, opts: Record<string, unknown>) => Promise<{ response?: string } | string>;
    }).run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      max_tokens: 200,
      temperature: 0.6,
    });
    const text = typeof resp === "string" ? resp : (resp.response ?? "");
    const parsed = JSON.parse(text) as Record<string, string>;
    return { ...preset, ...parsed };
  } catch {
    // fallback to examples / placeholders if the model flakes
    const out = { ...preset };
    for (const v of needs) out[v.name] = v.example || `{${v.name}}`;
    return out;
  }
}

export async function runHook(env: Env, req: HookRequest): Promise<HookResponse> {
  if (!req.goal || !req.goal.trim()) {
    return { ok: false, hook: null, template_id: null, category: null, variables_used: {}, error: "goal is required" };
  }

  // Build SQL: filter by category/tags and pick a small candidate pool.
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (req.category) {
    clauses.push("category = ?");
    params.push(req.category);
  }
  if (req.tags_any && req.tags_any.length > 0) {
    // JSON array contains ANY of tags — done with LIKE matches since D1 lacks JSON1 contains ops
    const likeClauses = req.tags_any.map(() => "tags LIKE ?").join(" OR ");
    clauses.push(`(${likeClauses})`);
    for (const t of req.tags_any) params.push(`%"${t}"%`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const poolSize = Math.max(1, Math.min(req.pool_size ?? 8, 32));
  const sql = `SELECT id, category, hook_template, variables, tags, weight
               FROM hooks ${where}
               ORDER BY RANDOM() LIMIT ?`;
  params.push(poolSize);

  const res = await env.KNOWLEDGE.prepare(sql).bind(...params).all<HookRow>();
  const rows = (res.results ?? []) as HookRow[];
  if (rows.length === 0) {
    return { ok: false, hook: null, template_id: null, category: null, variables_used: {}, error: "no hooks matched" };
  }

  const chosen = pickWeighted(rows) as HookRow;
  let vars: Array<{ name: string; type: string; example?: string }> = [];
  try {
    vars = JSON.parse(chosen.variables) as typeof vars;
  } catch {
    vars = [];
  }

  const values = await fillVariables(env, chosen.hook_template, vars, req.variable_values ?? {}, req.goal, req.company_profile);

  let hook = chosen.hook_template;
  for (const [name, value] of Object.entries(values)) {
    hook = hook.replaceAll(`{${name}}`, value);
  }

  return {
    ok: true,
    hook,
    template_id: chosen.id,
    category: chosen.category,
    variables_used: values,
  };
}
