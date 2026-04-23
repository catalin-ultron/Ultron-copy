// ============================================================
// formats-repo — D1-backed lookup for carousel formats.
//
// This is the single entry point for reading formats at runtime.
// Director queries it during planning, Narrator fetches the HTML blob
// from R2, and the usage-event logger writes back into D1.
//
// Nothing here touches hardcoded recipes; those live in recipes.ts
// and act as fallbacks when no D1 format matches.
// ============================================================

import type {
  Env,
  FormatRow,
  JobToBeDone,
  RecipeId,
  FormatUsageEvent,
} from "../types.js";

/** Query shape used by the Director to find a candidate template. */
export interface FormatQuery {
  job_to_be_done?: JobToBeDone;
  recipe_id?: RecipeId;
  tags_any?: string[];
  language?: string;
  /** If set, only include templates owned by this user + public ones. */
  owner_user_id?: string;
  /** Default "published". */
  status?: "draft" | "published" | "archived";
  /** Max rows. Default 8. */
  limit?: number;
}

/** Rank formats using a simple weighted score (no vector store yet). */
function rankRows(rows: FormatRow[], q: FormatQuery): FormatRow[] {
  const wantTags = new Set(q.tags_any ?? []);
  return rows
    .map((r) => {
      let score = r.weight * 1.0;
      if (q.job_to_be_done && r.job_to_be_done === q.job_to_be_done) score += 3;
      if (q.recipe_id && r.recipe_id === q.recipe_id) score += 2;
      if (wantTags.size > 0) {
        try {
          const t: string[] = JSON.parse(r.tags);
          const hits = t.filter((x) => wantTags.has(x)).length;
          score += hits * 0.75;
        } catch {
          /* noop */
        }
      }
      score += Math.log1p(r.usage_count) * 0.1;
      score += r.engagement_score * 0.5;
      return { r, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);
}

export async function findFormats(env: Env, q: FormatQuery): Promise<FormatRow[]> {
  const clauses: string[] = ["status = ?"];
  const params: unknown[] = [q.status ?? "published"];

  if (q.job_to_be_done) {
    clauses.push("job_to_be_done = ?");
    params.push(q.job_to_be_done);
  }
  if (q.recipe_id) {
    clauses.push("recipe_id = ?");
    params.push(q.recipe_id);
  }
  if (q.language) {
    clauses.push("language = ?");
    params.push(q.language);
  }
  if (q.owner_user_id) {
    clauses.push("(visibility = 'public' OR owner_user_id = ?)");
    params.push(q.owner_user_id);
  } else {
    clauses.push("visibility = 'public'");
  }

  const sql = `SELECT * FROM formats WHERE ${clauses.join(" AND ")} LIMIT ?`;
  params.push(q.limit ?? 64);

  const res = await env.KNOWLEDGE.prepare(sql).bind(...params).all<FormatRow>();
  const rows = res.results ?? [];
  return rankRows(rows, q).slice(0, q.limit ?? 8);
}

export async function getFormat(
  env: Env,
  id: string,
  version?: number
): Promise<FormatRow | null> {
  const sql = version
    ? "SELECT * FROM formats WHERE id = ? AND version = ?"
    : "SELECT * FROM formats WHERE id = ? ORDER BY version DESC LIMIT 1";
  const stmt = version
    ? env.KNOWLEDGE.prepare(sql).bind(id, version)
    : env.KNOWLEDGE.prepare(sql).bind(id);
  const row = await stmt.first<FormatRow>();
  return row ?? null;
}

export async function fetchFormatHtml(env: Env, row: FormatRow): Promise<string | null> {
  if (!row.html_r2_key) return null;
  const obj = await env.CONTENT_FACTORY.get(row.html_r2_key);
  if (!obj) return null;
  return await obj.text();
}

export async function logFormatEvent(
  env: Env,
  ev: Omit<FormatUsageEvent, "id" | "created_at">
): Promise<void> {
  await env.KNOWLEDGE.prepare(
    `INSERT INTO format_usage_events
      (format_id, format_version, user_id, event_type, goal, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?, unixepoch())`
  )
    .bind(ev.format_id, ev.format_version, ev.user_id, ev.event_type, ev.goal, ev.metadata)
    .run();
}

/** Increment rollups on the format row after a terminal event. */
export async function bumpFormatCounters(
  env: Env,
  format_id: string,
  delta: { usage?: number; engagement?: number; rating?: number }
): Promise<void> {
  const updates: string[] = [];
  const params: unknown[] = [];
  if (delta.usage) {
    updates.push("usage_count = usage_count + ?");
    params.push(delta.usage);
  }
  if (delta.engagement !== undefined) {
    updates.push("engagement_score = engagement_score + ?");
    params.push(delta.engagement);
  }
  if (delta.rating !== undefined) {
    updates.push("rating_count = rating_count + 1");
    updates.push(
      "rating_avg = (rating_avg * (rating_count - 1) + ?) / rating_count"
    );
    params.push(delta.rating);
  }
  if (updates.length === 0) return;
  updates.push("updated_at = unixepoch()");
  const sql = `UPDATE formats SET ${updates.join(", ")} WHERE id = ?`;
  params.push(format_id);
  await env.KNOWLEDGE.prepare(sql).bind(...params).run();
}
