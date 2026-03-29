import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 300;

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch { /* Route Handler — set may fail in certain contexts */ }
        },
      },
    },
  );
}

// Admin client for storage operations (anon key may lack storage permissions)
function getAdminSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

const BUCKET = "content-media";

// Ensure bucket exists (runs once per cold start)
let bucketChecked = false;
async function ensureBucket() {
  if (bucketChecked) return;
  const admin = getAdminSupabase();
  const { data, error: getErr } = await admin.storage.getBucket(BUCKET);
  if (!data) {
    const { error: createErr } = await admin.storage.createBucket(BUCKET, {
      public: true,
      fileSizeLimit: 52428800, // 50MB
      allowedMimeTypes: [
        "image/jpeg", "image/png", "image/gif", "image/webp",
        "video/mp4", "video/quicktime", "video/webm",
        "application/pdf",
      ],
    });
    if (createErr) {
      // Bucket might already exist (race condition) — check again
      const { data: recheck } = await admin.storage.getBucket(BUCKET);
      if (!recheck) {
        console.error("[Content Media] Cannot create bucket:", createErr.message, getErr?.message);
        throw new Error(`Storage bucket unavailable: ${createErr.message}`);
      }
    }
    console.log(`[Content Media] Created storage bucket: ${BUCKET}`);
  }
  bucketChecked = true;
}

export async function POST(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Media] POST upload request received");

  const supabase = getSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user || authError) {
    console.error("[Content Media] POST auth failed:", authError?.message || "No user", "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Media] POST user:", user.id.slice(0, 8));

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch (parseErr) {
    console.error("[Content Media] POST FormData parse error:", parseErr instanceof Error ? parseErr.message : parseErr, "stack:", parseErr instanceof Error ? parseErr.stack : undefined, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Failed to parse form data" }, { status: 400 });
  }

  const file = formData.get("file") as File | null;
  if (!file) {
    console.error("[Content Media] POST no file in form data. Keys:", Array.from(formData.keys()), "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  console.log("[Content Media] POST file received:", {
    name: file.name,
    type: file.type,
    size: file.size,
    sizeHuman: `${(file.size / (1024 * 1024)).toFixed(2)}MB`,
  });

  // Validate file type
  const allowedTypes = [
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "video/mp4", "video/quicktime", "video/webm",
    "application/pdf",
  ];
  if (!allowedTypes.includes(file.type)) {
    console.error("[Content Media] POST blocked file type:", file.type, "allowed:", allowedTypes, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: `File type not allowed: ${file.type}` }, { status: 400 });
  }

  // Max 50MB
  if (file.size > 50 * 1024 * 1024) {
    console.error("[Content Media] POST file too large:", file.size, "bytes", "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "File too large (max 50MB)" }, { status: 400 });
  }

  // Ensure bucket exists before uploading
  try {
    await ensureBucket();
    console.log("[Content Media] POST bucket ready:", BUCKET);
  } catch (err) {
    console.error("[Content Media] POST bucket init failed:", err instanceof Error ? err.message : err, "stack:", err instanceof Error ? err.stack : undefined, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: err instanceof Error ? err.message : "Storage init failed" }, { status: 500 });
  }

  const ext = file.name.split(".").pop() || "bin";
  const filePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  console.log("[Content Media] POST upload path:", filePath);

  let buffer: Buffer;
  try {
    const arrayBuffer = await file.arrayBuffer();
    buffer = Buffer.from(arrayBuffer);
    console.log("[Content Media] POST buffer created, size:", buffer.length);
  } catch (bufErr) {
    console.error("[Content Media] POST buffer creation failed:", bufErr instanceof Error ? bufErr.message : bufErr, "stack:", bufErr instanceof Error ? bufErr.stack : undefined, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Failed to read file data" }, { status: 500 });
  }

  // Use admin client for upload to bypass RLS on storage
  const admin = getAdminSupabase();

  const uploadStart = Date.now();
  console.log("[Content Media] POST uploading to Supabase Storage...");
  const { error: uploadError } = await admin.storage
    .from(BUCKET)
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    console.error("[Content Media] POST storage upload error:", uploadError.message, JSON.stringify(uploadError), "uploadDuration:", Date.now() - uploadStart, "ms", "totalDuration:", Date.now() - start, "ms");
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }
  console.log("[Content Media] POST storage upload success, uploadDuration:", Date.now() - uploadStart, "ms");

  const { data: urlData } = admin.storage.from(BUCKET).getPublicUrl(filePath);
  console.log("[Content Media] POST public URL:", urlData.publicUrl?.slice(0, 80));

  // Determine file type category
  let fileType: "image" | "video" | "gif" | "document" = "document";
  if (file.type.startsWith("image/gif")) fileType = "gif";
  else if (file.type.startsWith("image/")) fileType = "image";
  else if (file.type.startsWith("video/")) fileType = "video";

  // Insert into media_library table (use admin to bypass potential RLS)
  const dbStart = Date.now();
  console.log("[Content Media] POST inserting into media_library:", { fileType, mimeType: file.type, fileName: file.name });
  const { data: mediaItem, error: dbError } = await admin
    .from("media_library")
    .insert({
      user_id: user.id,
      file_name: file.name,
      file_url: urlData.publicUrl,
      file_type: fileType,
      mime_type: file.type,
      file_size: file.size,
      tags: [],
    })
    .select()
    .single();

  if (dbError) {
    console.error("[Content Media] POST DB insert error:", dbError.message, "code:", dbError.code, "details:", dbError.details, "dbDuration:", Date.now() - dbStart, "ms", "totalDuration:", Date.now() - start, "ms");
    // If DB insert fails, still return the URL — the file is uploaded
    return NextResponse.json({
      media: {
        file_url: urlData.publicUrl,
        file_name: file.name,
        file_type: fileType,
      },
    });
  }

  console.log("[Content Media] POST complete — mediaId:", mediaItem.id, "dbDuration:", Date.now() - dbStart, "ms", "totalDuration:", Date.now() - start, "ms");
  return NextResponse.json({ media: mediaItem });
}

export async function GET() {
  const start = Date.now();
  console.log("[Content Media] GET request received");

  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    console.log("[Content Media] GET auth failed — no user, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Media] GET user:", user.id.slice(0, 8));

  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("media_library")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[Content Media] GET query error:", error.message, "code:", error.code, "details:", error.details, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Media] GET success — returned", data?.length ?? 0, "media items, duration:", Date.now() - start, "ms");
  return NextResponse.json({ media: data });
}

export async function DELETE(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Media] DELETE request received");

  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    console.log("[Content Media] DELETE auth failed — no user, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Media] DELETE user:", user.id.slice(0, 8));

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    console.error("[Content Media] DELETE missing id param, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  console.log("[Content Media] DELETE mediaId:", id);

  const admin = getAdminSupabase();

  // Get file info first
  const { data: item, error: lookupError } = await admin
    .from("media_library")
    .select("file_url")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (lookupError) {
    console.error("[Content Media] DELETE lookup error:", lookupError.message, "code:", lookupError.code, "mediaId:", id, "duration:", Date.now() - start, "ms");
  }

  // Delete from storage if we can parse the path
  if (item?.file_url) {
    const url = new URL(item.file_url);
    const pathMatch = url.pathname.match(/\/storage\/v1\/object\/public\/content-media\/(.*)/);
    if (pathMatch) {
      console.log("[Content Media] DELETE removing from storage:", pathMatch[1]);
      const { error: storageErr } = await admin.storage.from(BUCKET).remove([pathMatch[1]]);
      if (storageErr) {
        console.error("[Content Media] DELETE storage remove error:", storageErr.message, "path:", pathMatch[1], "duration:", Date.now() - start, "ms");
      } else {
        console.log("[Content Media] DELETE storage file removed successfully");
      }
    } else {
      console.log("[Content Media] DELETE could not parse storage path from URL:", item.file_url.slice(0, 80));
    }
  } else {
    console.log("[Content Media] DELETE no file_url found for mediaId:", id);
  }

  // Delete from DB
  const { error } = await admin
    .from("media_library")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    console.error("[Content Media] DELETE DB error:", error.message, "code:", error.code, "mediaId:", id, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Media] DELETE success — mediaId:", id, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ success: true });
}
