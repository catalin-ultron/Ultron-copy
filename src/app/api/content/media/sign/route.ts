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
  const supabase = getSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user || authError) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { fileName, contentType } = body as { fileName?: string; contentType?: string };

  if (!fileName || !contentType) {
    return NextResponse.json({ error: "fileName and contentType required" }, { status: 400 });
  }

  // Validate content type
  const allowedTypes = [
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "video/mp4", "video/quicktime", "video/webm",
    "application/pdf",
  ];
  if (!allowedTypes.includes(contentType)) {
    return NextResponse.json({ error: `File type not allowed: ${contentType}` }, { status: 400 });
  }

  const ext = fileName.split(".").pop() || "bin";
  const filePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  const { data, error } = await admin.storage
    .from(BUCKET)
    .createSignedUploadUrl(filePath);

  if (error) {
    console.error("[Media Sign] Error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Build the public URL for after upload
  const { data: urlData } = admin.storage.from(BUCKET).getPublicUrl(filePath);

  return NextResponse.json({
    signedUrl: data.signedUrl,
    token: data.token,
    path: filePath,
    publicUrl: urlData.publicUrl,
    userId: user.id,
  });
}
