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
        console.error("[Media] Cannot create bucket:", createErr.message, getErr?.message);
        throw new Error(`Storage bucket unavailable: ${createErr.message}`);
      }
    }
    console.log(`[Media] Created storage bucket: ${BUCKET}`);
  }
  bucketChecked = true;
}

export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user || authError) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  // Validate file type
  const allowedTypes = [
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "video/mp4", "video/quicktime", "video/webm",
    "application/pdf",
  ];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: `File type not allowed: ${file.type}` }, { status: 400 });
  }

  // Max 50MB
  if (file.size > 50 * 1024 * 1024) {
    return NextResponse.json({ error: "File too large (max 50MB)" }, { status: 400 });
  }

  // Ensure bucket exists before uploading
  try {
    await ensureBucket();
  } catch (err) {
    console.error("[Media] Bucket init failed:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Storage init failed" }, { status: 500 });
  }

  const ext = file.name.split(".").pop() || "bin";
  const filePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Use admin client for upload to bypass RLS on storage
  const admin = getAdminSupabase();

  const { error: uploadError } = await admin.storage
    .from(BUCKET)
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    console.error("[Media] Upload error:", uploadError.message);
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data: urlData } = admin.storage.from(BUCKET).getPublicUrl(filePath);

  // Determine file type category
  let fileType: "image" | "video" | "gif" | "document" = "document";
  if (file.type.startsWith("image/gif")) fileType = "gif";
  else if (file.type.startsWith("image/")) fileType = "image";
  else if (file.type.startsWith("video/")) fileType = "video";

  // Insert into media_library table (use admin to bypass potential RLS)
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
    console.error("[Media] DB insert error:", dbError.message);
    // If DB insert fails, still return the URL — the file is uploaded
    return NextResponse.json({
      media: {
        file_url: urlData.publicUrl,
        file_name: file.name,
        file_type: fileType,
      },
    });
  }

  return NextResponse.json({ media: mediaItem });
}

export async function GET() {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("media_library")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ media: data });
}

export async function DELETE(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const admin = getAdminSupabase();

  // Get file info first
  const { data: item } = await admin
    .from("media_library")
    .select("file_url")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  // Delete from storage if we can parse the path
  if (item?.file_url) {
    const url = new URL(item.file_url);
    const pathMatch = url.pathname.match(/\/storage\/v1\/object\/public\/content-media\/(.*)/);
    if (pathMatch) {
      await admin.storage.from(BUCKET).remove([pathMatch[1]]);
    }
  }

  // Delete from DB
  const { error } = await admin
    .from("media_library")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
