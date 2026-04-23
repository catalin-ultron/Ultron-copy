export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function getUser(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");
  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return user.id;
  }
  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return user.id;
  return null;
}

function admin() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

// ---------------------------------------------------------------------------
// GET — list the user's brain artifacts (filterable by kind).
//   /api/brain/artifacts                  — all artifacts
//   /api/brain/artifacts?kind=carousel    — only carousels
//   /api/brain/artifacts?limit=30
// ---------------------------------------------------------------------------
export async function GET(req: Request) {
  try {
    const userId = await getUser(req);
    if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const url = new URL(req.url);
    const kind = url.searchParams.get("kind");
    const limit = Math.min(Number(url.searchParams.get("limit") ?? "50"), 200);

    let q = admin()
      .from("brain_artifacts")
      .select("id, kind, title, hook, caption, slide_count, thumbnail_url, preview_url, swarm_format_id, swarm_r2_prefix, status, tags, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (kind) q = q.eq("kind", kind);

    const { data, error } = await q;
    if (error) {
      console.error("[BrainArtifacts] List error:", error);
      return Response.json({ error: "Failed to list artifacts" }, { status: 500 });
    }
    return Response.json({ artifacts: data ?? [] });
  } catch (err) {
    console.error("[BrainArtifacts] List error:", err);
    return Response.json({ error: "Failed to list artifacts" }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// POST — persist a swarm artifact returned by /generate into brain_artifacts.
//
// Body: { artifact: SwarmArtifact, source_chat_id?, source_message_id?, workspace_code?, tags? }
//
// The payload is stored verbatim as jsonb so we can reconstruct the carousel
// later without round-tripping through the swarm.
// ---------------------------------------------------------------------------
interface PersistBody {
  artifact: {
    id: string;
    kind: string;
    title?: string;
    hook?: string;
    caption?: string;
    slide_count?: number;
    thumbnail_url?: string | null;
    preview_url?: string;
    format_id?: string | null;
    format_version?: number | null;
    r2_prefix?: string;
  } & Record<string, unknown>;
  source_chat_id?: string;
  source_message_id?: string;
  workspace_code?: string;
  tags?: string[];
}

export async function POST(req: Request) {
  try {
    const userId = await getUser(req);
    if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as PersistBody;
    const art = body.artifact;
    if (!art || !art.id || !art.kind) {
      return Response.json({ error: "artifact.id and artifact.kind are required" }, { status: 400 });
    }

    const row = {
      id: art.id,
      user_id: userId,
      workspace_code: body.workspace_code ?? null,
      kind: art.kind,
      title: art.title ?? null,
      hook: art.hook ?? null,
      caption: art.caption ?? null,
      slide_count: art.slide_count ?? null,
      thumbnail_url: art.thumbnail_url ?? null,
      preview_url: art.preview_url ?? null,
      swarm_format_id: art.format_id ?? null,
      swarm_format_version: art.format_version ?? null,
      swarm_r2_prefix: art.r2_prefix ?? null,
      payload: art,
      status: "ready",
      source_chat_id: body.source_chat_id ?? null,
      source_message_id: body.source_message_id ?? null,
      tags: body.tags ?? null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await admin()
      .from("brain_artifacts")
      .upsert(row, { onConflict: "id" })
      .select()
      .single();

    if (error) {
      console.error("[BrainArtifacts] Persist error:", error);
      return Response.json({ error: "Failed to persist artifact" }, { status: 500 });
    }
    return Response.json({ artifact: data });
  } catch (err) {
    console.error("[BrainArtifacts] Persist error:", err);
    return Response.json({ error: "Failed to persist artifact" }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// DELETE — remove an artifact (metadata only; R2 blobs stay on swarm).
//   /api/brain/artifacts?id=crs_...
// ---------------------------------------------------------------------------
export async function DELETE(req: Request) {
  try {
    const userId = await getUser(req);
    if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return Response.json({ error: "id is required" }, { status: 400 });

    const { error } = await admin()
      .from("brain_artifacts")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (error) {
      console.error("[BrainArtifacts] Delete error:", error);
      return Response.json({ error: "Failed to delete artifact" }, { status: 500 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[BrainArtifacts] Delete error:", err);
    return Response.json({ error: "Failed to delete artifact" }, { status: 500 });
  }
}
