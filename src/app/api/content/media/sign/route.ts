import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "content-media";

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
          } catch { /* may fail in certain contexts */ }
        },
      },
    },
  );
}

/**
 * Returns a signed upload URL so the client can upload directly to Supabase
 * Storage without needing RLS policies or sending the file through Vercel.
 */
export async function POST(req: NextRequest) {
  console.log("[Media Sign] POST received");

  const supabase = getSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user || authError) {
    console.error("[Media Sign] Auth failed:", authError?.message || "No user");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Media Sign] User:", user.id.slice(0, 8));

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (parseErr) {
    console.error("[Media Sign] JSON parse error:", parseErr);
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { fileName, contentType } = body as { fileName?: string; contentType?: string };
  console.log("[Media Sign] Request:", { fileName, contentType });

  if (!fileName || !contentType) {
    console.error("[Media Sign] Missing fields:", { fileName: !!fileName, contentType: !!contentType });
    return NextResponse.json({ error: "fileName and contentType required" }, { status: 400 });
  }

  // Validate content type
  const allowedTypes = [
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "video/mp4", "video/quicktime", "video/webm",
    "application/pdf",
  ];
  if (!allowedTypes.includes(contentType)) {
    console.error("[Media Sign] Blocked content type:", contentType);
    return NextResponse.json({ error: `File type not allowed: ${contentType}` }, { status: 400 });
  }

  const ext = fileName.split(".").pop() || "bin";
  const filePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  console.log("[Media Sign] Target path:", filePath);

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  // Ensure bucket exists
  const { data: bucketData, error: bucketErr } = await admin.storage.getBucket(BUCKET);
  if (!bucketData) {
    console.error("[Media Sign] Bucket check failed:", bucketErr?.message);
    // Try to create it
    const { error: createErr } = await admin.storage.createBucket(BUCKET, {
      public: true,
      fileSizeLimit: 52428800,
      allowedMimeTypes: allowedTypes,
    });
    if (createErr) {
      console.error("[Media Sign] Bucket create failed:", createErr.message);
    } else {
      console.log("[Media Sign] Created bucket:", BUCKET);
    }
  } else {
    console.log("[Media Sign] Bucket exists:", BUCKET);
  }

  const { data, error } = await admin.storage
    .from(BUCKET)
    .createSignedUploadUrl(filePath);

  if (error) {
    console.error("[Media Sign] createSignedUploadUrl error:", error.message, JSON.stringify(error));
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Build the public URL for after upload
  const { data: urlData } = admin.storage.from(BUCKET).getPublicUrl(filePath);

  console.log("[Media Sign] Success — signedUrl length:", data.signedUrl?.length, "publicUrl:", urlData.publicUrl?.slice(0, 60));

  return NextResponse.json({
    signedUrl: data.signedUrl,
    token: data.token,
    path: filePath,
    publicUrl: urlData.publicUrl,
    userId: user.id,
  });
}
