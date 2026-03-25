export const dynamic = "force-dynamic";

/**
 * File upload endpoint — accepts images and documents.
 * Returns base64 data for images (sent to Anthropic vision API)
 * and extracted text for documents (injected as context).
 *
 * POST /api/upload
 * Body: FormData with "file" field
 * Returns: { id, name, type, mediaType, data, preview? }
 */

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

const DOC_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
]);

async function getUser(req: Request) {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: authHeader ? { Authorization: authHeader } : {} },
  });

  if (accessToken) {
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    if (user && !error) return user.id;
  }

  const cookieHeader = req.headers.get("cookie");
  if (cookieHeader) {
    const cookieClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Cookie: cookieHeader } },
    });
    const { data: { user }, error } = await cookieClient.auth.getUser();
    if (user && !error) return user.id;
  }

  return null;
}

export async function POST(req: Request) {
  try {
    const userId = await getUser(req);
    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return Response.json({ error: "No file provided" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return Response.json({ error: "File too large (max 20MB)" }, { status: 400 });
    }

    const mediaType = file.type;
    const isImage = IMAGE_TYPES.has(mediaType);
    const isDoc = DOC_TYPES.has(mediaType);

    if (!isImage && !isDoc) {
      return Response.json(
        { error: `Unsupported file type: ${mediaType}. Supported: images (PNG, JPEG, GIF, WebP), PDF, TXT, CSV, JSON, Markdown.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const base64 = buffer.toString("base64");
    const id = crypto.randomUUID();

    if (isImage) {
      return Response.json({
        id,
        name: file.name,
        type: "image",
        mediaType,
        data: base64,
        size: file.size,
      });
    }

    // For text-based documents, extract text content
    let textContent = "";

    if (mediaType === "application/pdf") {
      // PDF: send as base64 for Anthropic's document support
      return Response.json({
        id,
        name: file.name,
        type: "document",
        mediaType,
        data: base64,
        size: file.size,
      });
    }

    // Text-based files
    textContent = buffer.toString("utf-8");

    return Response.json({
      id,
      name: file.name,
      type: "document",
      mediaType: "text/plain",
      textContent,
      size: file.size,
    });
  } catch (err) {
    console.error("[Upload] Error:", err);
    return Response.json({ error: "Upload failed" }, { status: 500 });
  }
}
