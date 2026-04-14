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

// GET - Download a brain file
export async function GET(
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
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .single();

    if (error || !file) {
      return Response.json({ error: "File not found" }, { status: 404 });
    }

    const { data: blob, error: dlError } = await admin.storage
      .from("brain-files")
      .download(file.storage_path);

    if (dlError || !blob) {
      console.error("[BrainFiles] Download error:", dlError);
      return Response.json({ error: "Failed to download file" }, { status: 500 });
    }

    const buffer = Buffer.from(await blob.arrayBuffer());

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": file.file_type || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(file.file_name)}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (err) {
    console.error("[BrainFiles] Download error:", err);
    return Response.json({ error: "Download failed" }, { status: 500 });
  }
}

// DELETE - Remove a brain file and its embeddings
export async function DELETE(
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
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .single();

    if (error || !file) {
      return Response.json({ error: "File not found" }, { status: 404 });
    }

    // 1. Delete embeddings
    await admin
      .from("file_embeddings")
      .delete()
      .eq("user_id", userId)
      .eq("file_name", file.file_name);

    // 2. Delete from storage
    await admin.storage.from("brain-files").remove([file.storage_path]);

    // 3. Delete DB record
    await admin.from("brain_files").delete().eq("id", id);

    return Response.json({ ok: true });
  } catch (err) {
    console.error("[BrainFiles] Delete error:", err);
    return Response.json({ error: "Delete failed" }, { status: 500 });
  }
}
