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

function getAdmin() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

// POST - Upload a file to Brain
export async function POST(req: Request) {
  try {
    const userId = await getUser(req);
    if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return Response.json({ error: "No file provided" }, { status: 400 });

    if (file.size > MAX_FILE_SIZE) {
      return Response.json({ error: "File too large (max 50MB)" }, { status: 400 });
    }

    const admin = getAdmin();
    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
    const storagePath = `${userId}/${crypto.randomUUID()}.${ext}`;

    // 1. Upload to Supabase Storage
    const { error: uploadError } = await admin.storage
      .from("brain-files")
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("[BrainFiles] Storage upload error:", uploadError);
      return Response.json({ error: "Failed to upload file" }, { status: 500 });
    }

    // 2. Create brain_files record
    const { data: record, error: dbError } = await admin
      .from("brain_files")
      .insert({
        user_id: userId,
        file_name: file.name,
        file_size: file.size,
        file_type: file.type,
        storage_path: storagePath,
        status: "processing",
      })
      .select("id")
      .single();

    if (dbError) {
      console.error("[BrainFiles] DB insert error:", dbError);
      await admin.storage.from("brain-files").remove([storagePath]);
      return Response.json({ error: "Failed to save file record" }, { status: 500 });
    }

    // 3. Trigger async processing (parse + chunk + embed)
    processFileInBackground(admin, record.id, userId, file.name, buffer, ext, file.size);

    return Response.json({
      id: record.id,
      name: file.name,
      size: file.size,
      type: file.type,
      status: "processing",
    });
  } catch (err) {
    console.error("[BrainFiles] Upload error:", err);
    return Response.json({ error: "Upload failed" }, { status: 500 });
  }
}

async function processFileInBackground(
  admin: ReturnType<typeof getAdmin>,
  fileId: string,
  userId: string,
  fileName: string,
  buffer: Buffer,
  ext: string,
  fileSize: number
) {
  try {
    const { processFile } = await import("@/lib/knowledge/file-processor");
    const result = await processFile({
      fileName,
      fileBuffer: buffer,
      fileType: ext,
      fileSize,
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
      .eq("id", fileId);

    console.log(
      `[BrainFiles] Processing complete for ${fileName}: ${result.success ? "success" : "error"} (${result.chunksStored} chunks)`
    );
  } catch (err) {
    console.error(`[BrainFiles] Background processing failed for ${fileName}:`, err);
    await admin
      .from("brain_files")
      .update({
        status: "error",
        error_message: err instanceof Error ? err.message : String(err),
        updated_at: new Date().toISOString(),
      })
      .eq("id", fileId);
  }
}

// GET - List user's brain files
export async function GET(req: Request) {
  try {
    const userId = await getUser(req);
    if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const admin = getAdmin();
    const { data, error } = await admin
      .from("brain_files")
      .select("id, file_name, file_size, file_type, storage_path, status, chunks_count, error_message, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[BrainFiles] List error:", error);
      return Response.json({ error: "Failed to list files" }, { status: 500 });
    }

    const files = (data || []).map((f) => ({
      id: f.id,
      name: f.file_name,
      size: f.file_size,
      type: f.file_type,
      uploadedAt: f.created_at,
      status: f.status,
      chunksCount: f.chunks_count,
      errorMessage: f.error_message,
    }));

    return Response.json({ files });
  } catch (err) {
    console.error("[BrainFiles] List error:", err);
    return Response.json({ error: "Failed to list files" }, { status: 500 });
  }
}
