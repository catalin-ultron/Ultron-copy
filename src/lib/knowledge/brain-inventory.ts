/**
 * Brain inventory summary — a lightweight snapshot of the user's Brain
 * (uploaded files + saved notes) that gets injected into the ChatV2 system
 * prompt on every turn so Ultron knows the corpus EXISTS without burning
 * tokens on filenames/content.
 *
 * Design constraints:
 *   - Counts only. No filenames, no note bodies, no embeddings. The search
 *     tools (brain_search_files, search_memories, brain_manage_notes) are
 *     how Ultron pulls actual content on demand.
 *   - Two indexed queries per turn. Both hit small per-user scopes.
 *   - Null return when the user has nothing — callers skip injection so new
 *     users don't see an empty "BRAIN INVENTORY" block.
 *
 * NOTE: DB schema in production uses `file_name`/`file_type`/`file_size`
 * even though the original migration says otherwise. See commit ba7f14c.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export interface BrainInventory {
  files: {
    total: number;
    ready: number;
    processing: number;
    error: number;
    lastUpdatedAt: string | null;
  } | null;
  notes: {
    total: number;
    lastAddedAt: string | null;
    topTags: string[];
  } | null;
}

/**
 * Fetch both counts in parallel. Each query is indexed on user_id and
 * touches only rows for this user — should be <10ms even with thousands
 * of files/notes.
 */
export async function getBrainInventorySummary(
  admin: SupabaseClient,
  userId: string
): Promise<BrainInventory> {
  const [filesResult, notesCountResult, recentNotesResult] = await Promise.all([
    // brain_files: status + updated_at, grouped client-side. Users typically
    // have < 100 files; pulling just these two columns is cheap.
    admin
      .from("brain_files")
      .select("status, updated_at")
      .eq("user_id", userId),
    // agent_memories: just the total count (head query, no rows returned).
    admin
      .from("agent_memories")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),
    // agent_memories: last 50 rows for tag frequency + most-recent timestamp.
    // Limiting to 50 keeps this bounded regardless of corpus size.
    admin
      .from("agent_memories")
      .select("tags, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  // ── Files summary ───────────────────────────────────────────────────
  let files: BrainInventory["files"] = null;
  if (!filesResult.error && filesResult.data && filesResult.data.length > 0) {
    let ready = 0, processing = 0, errorCount = 0;
    let lastUpdatedAt: string | null = null;
    for (const row of filesResult.data) {
      const s = (row as { status?: string }).status;
      if (s === "ready") ready++;
      else if (s === "processing") processing++;
      else if (s === "error") errorCount++;
      const u = (row as { updated_at?: string }).updated_at;
      if (u && (!lastUpdatedAt || u > lastUpdatedAt)) lastUpdatedAt = u;
    }
    files = {
      total: filesResult.data.length,
      ready,
      processing,
      error: errorCount,
      lastUpdatedAt,
    };
  }

  // ── Notes summary ───────────────────────────────────────────────────
  let notes: BrainInventory["notes"] = null;
  const noteCount = notesCountResult.count ?? 0;
  if (!notesCountResult.error && noteCount > 0) {
    const tagFreq = new Map<string, number>();
    let lastAddedAt: string | null = null;
    if (!recentNotesResult.error && recentNotesResult.data) {
      for (const row of recentNotesResult.data) {
        const tags = (row as { tags?: string[] }).tags;
        if (Array.isArray(tags)) {
          for (const t of tags) {
            if (typeof t === "string" && t.length > 0) {
              tagFreq.set(t, (tagFreq.get(t) ?? 0) + 1);
            }
          }
        }
        const c = (row as { created_at?: string }).created_at;
        if (c && !lastAddedAt) lastAddedAt = c; // first row = most recent (ordered DESC)
      }
    }
    const topTags = Array.from(tagFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag]) => tag);
    notes = {
      total: noteCount,
      lastAddedAt,
      topTags,
    };
  }

  return { files, notes };
}

/**
 * Format the inventory as a compact system-prompt block. Returns an empty
 * string when both files and notes are empty so callers can unconditionally
 * concatenate without guarding.
 */
export function formatBrainInventoryBlock(inv: BrainInventory): string {
  if (!inv.files && !inv.notes) return "";

  const lines: string[] = ["\n\n## BRAIN INVENTORY"];

  if (inv.files) {
    const { total, ready, processing, error, lastUpdatedAt } = inv.files;
    const parts: string[] = [`${ready} ready`];
    if (processing > 0) parts.push(`${processing} processing`);
    if (error > 0) parts.push(`${error} error`);
    const recency = lastUpdatedAt ? ` (last update ${formatRelative(lastUpdatedAt)})` : "";
    lines.push(
      `- Files: ${total} total — ${parts.join(", ")}${recency}. ${ready > 0 ? `Searchable via brain_search_files.` : ""}${error > 0 ? ` Use brain_list_files to inspect errors.` : ""}`
    );
  }

  if (inv.notes) {
    const { total, lastAddedAt, topTags } = inv.notes;
    const recency = lastAddedAt ? ` (last added ${formatRelative(lastAddedAt)})` : "";
    const tags = topTags.length > 0 ? ` Recent tags: ${topTags.join(", ")}.` : "";
    lines.push(
      `- Notes: ${total} saved${recency}. Search via search_memories or list via brain_manage_notes(action=list).${tags}`
    );
  }

  return lines.join("\n");
}

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "recently";
  const diffMs = Date.now() - then;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}
