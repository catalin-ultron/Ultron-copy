export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/brain/files/[id]/reprocess
 *
 * Re-download the file from storage and re-run the parse → chunk → embed → store
 * pipeline. Used to recover files stuck in status='error' after a transient
 * failure (embedding rate limit, serverless timeout, etc.).
 */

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

function getAdmin() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const userId = await getUser(req);
    if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const admin = getAdmin();
    const { data: file, error } = await admin
      .from("brain_files")
      .select("id, file_name, file_size, file_type, storage_path, status")
      .eq("id", id)
      .eq("user_id", userId)
      .single();

    if (error || !file) {
      return Response.json({ error: "File not found" }, { status: 404 });
    }

    // Mark as processing immediately so the UI/chat reflects it.
    await admin
      .from("brain_files")
      .update({
        status: "processing",
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    const { data: blob, error: dlError } = await admin.storage
      .from("brain-files")
      .download(file.storage_path);

    if (dlError || !blob) {
      const msg = dlError?.message || "Failed to download file from storage";
      await admin
        .from("brain_files")
        .update({
          status: "error",
          error_message: `[storage] ${msg}`,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      return Response.json({ error: msg }, { status: 500 });
    }

    const buffer = Buffer.from(await blob.arrayBuffer());
    const ext =
      file.storage_path.split(".").pop()?.toLowerCase() ||
      file.file_name.split(".").pop()?.toLowerCase() ||
      "bin";

    const { processFile } = await import("@/lib/knowledge/file-processor");
    const result = await processFile({
      fileName: file.file_name,
      fileBuffer: buffer,
      fileType: ext,
      fileSize: file.file_size,
      userId,
    });

    await admin
      .from("brain_files")
      .update({
        status: result.success ? "ready" : "error",
        error_message: result.error || null,
        chunks_count: result.chunksStored,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    return Response.json({
      id: file.id,
      name: file.file_name,
      status: result.success ? "ready" : "error",
      chunksCount: result.chunksStored,
      errorMessage: result.error || null,
      phase: result.phase || null,
      pageCount: result.pageCount ?? null,
    });
  } catch (err) {
    console.error("[BrainFiles] Reprocess error:", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "Reprocess failed" },
      { status: 500 }
    );
  }
}
