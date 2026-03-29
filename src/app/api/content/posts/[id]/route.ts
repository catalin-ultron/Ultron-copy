import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

type RouteContext = { params: Promise<{ id: string }> };

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const start = Date.now();
  const { id } = await params;
  console.log("[Content Posts] GET /[id] request — postId:", id);

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Posts] GET /[id] auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Posts] GET /[id] user:", session.user.id.slice(0, 8), "postId:", id);

  const { data, error } = await supabase
    .from("social_posts")
    .select("*")
    .eq("id", id)
    .eq("user_id", session.user.id)
    .single();

  if (error) {
    console.error("[Content Posts] GET /[id] query error:", error.message, "code:", error.code, "postId:", id, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  console.log("[Content Posts] GET /[id] success — postId:", id, "status:", data.status, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ post: data });
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const start = Date.now();
  const { id } = await params;
  console.log("[Content Posts] PATCH /[id] request — postId:", id);

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Posts] PATCH /[id] auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Posts] PATCH /[id] user:", session.user.id.slice(0, 8), "postId:", id);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (parseErr) {
    console.error("[Content Posts] PATCH /[id] JSON parse error:", parseErr instanceof Error ? parseErr.message : parseErr, "postId:", id, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updateFields = Object.keys(body);
  console.log("[Content Posts] PATCH /[id] updating fields:", updateFields, "postId:", id);

  const { data, error } = await supabase
    .from("social_posts")
    .update({
      ...body,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", session.user.id)
    .select()
    .single();

  if (error) {
    console.error("[Content Posts] PATCH /[id] update error:", error.message, "code:", error.code, "details:", error.details, "postId:", id, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Posts] PATCH /[id] success — postId:", id, "updatedFields:", updateFields, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ post: data });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  const start = Date.now();
  const { id } = await params;
  console.log("[Content Posts] DELETE /[id] request — postId:", id);

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Posts] DELETE /[id] auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Posts] DELETE /[id] user:", session.user.id.slice(0, 8), "postId:", id);

  const { error } = await supabase
    .from("social_posts")
    .delete()
    .eq("id", id)
    .eq("user_id", session.user.id);

  if (error) {
    console.error("[Content Posts] DELETE /[id] error:", error.message, "code:", error.code, "postId:", id, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Posts] DELETE /[id] success — postId:", id, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ success: true });
}
