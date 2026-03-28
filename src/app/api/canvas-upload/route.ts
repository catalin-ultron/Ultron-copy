/**
 * POST /api/canvas-upload
 *
 * Uploads a canvas export (PNG or PDF) to Supabase Storage.
 * Returns the storage path that can be referenced in email sequence attachments.
 *
 * Body (multipart/form-data):
 *   file: File (PNG or PDF)
 *   type: string (canvas type, e.g. "lead-magnet", "post-call-blueprint")
 *   filename: string (optional custom filename)
 */

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

function getAuthClient() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

export async function POST(req: Request) {
  try {
    const supabase = getAuthClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const canvasType = (formData.get("type") as string) || "canvas";
    const customFilename = formData.get("filename") as string | null;

    if (!file) {
      return Response.json({ error: "No file provided" }, { status: 400 });
    }

    // Validate file type
    const allowedTypes = ["image/png", "application/pdf"];
    if (!allowedTypes.includes(file.type)) {
      return Response.json({ error: "Only PNG and PDF files are allowed" }, { status: 400 });
    }

    // Max 10MB
    if (file.size > 10 * 1024 * 1024) {
      return Response.json({ error: "File too large (max 10MB)" }, { status: 400 });
    }

    const ext = file.type === "application/pdf" ? "pdf" : "png";
    const timestamp = Date.now();
    const safeName = (customFilename || canvasType)
      .replace(/[^a-zA-Z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .toLowerCase();
    const storagePath = `${session.user.id}/${safeName}-${timestamp}.${ext}`;

    const admin = getAdmin();
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await admin.storage
      .from("canvas-exports")
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      return Response.json({ error: `Upload failed: ${uploadErr.message}` }, { status: 500 });
    }

    // Get public URL (if bucket is public) or signed URL
    const { data: urlData } = admin.storage
      .from("canvas-exports")
      .getPublicUrl(storagePath);

    return Response.json({
      ok: true,
      storage_path: storagePath,
      name: `${safeName}.${ext}`,
      content_type: file.type,
      size: file.size,
      public_url: urlData?.publicUrl || null,
    });
  } catch (err) {
    console.error("[Canvas Upload] Error:", err);
    return Response.json({
      error: err instanceof Error ? err.message : "Upload failed",
    }, { status: 500 });
  }
}
