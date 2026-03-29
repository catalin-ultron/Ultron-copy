import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

export async function GET(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Posts] GET request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Posts] GET auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Posts] GET user:", session.user.id.slice(0, 8));

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const platform = searchParams.get("platform");
  const limit = parseInt(searchParams.get("limit") || "100");
  console.log("[Content Posts] GET filters:", { status, platform, limit });

  let query = supabase
    .from("social_posts")
    .select("*")
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (status) query = query.eq("status", status);
  if (platform) query = query.contains("platforms", [platform]);

  const { data, error } = await query;
  if (error) {
    console.error("[Content Posts] GET query error:", error.message, "code:", error.code, "details:", error.details, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Posts] GET success — returned", data?.length ?? 0, "posts, duration:", Date.now() - start, "ms");
  return NextResponse.json({ posts: data });
}

export async function POST(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Posts] POST request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Posts] POST auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Posts] POST user:", session.user.id.slice(0, 8));

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (parseErr) {
    console.error("[Content Posts] POST JSON parse error:", parseErr instanceof Error ? parseErr.message : parseErr, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  console.log("[Content Posts] POST creating post:", {
    title: body.title ? String(body.title).slice(0, 50) : null,
    platforms: body.platforms,
    status: body.status || "draft",
    hasBody: !!body.body,
    mediaUrlCount: Array.isArray(body.media_urls) ? body.media_urls.length : 0,
    tags: body.tags,
    hasScheduledAt: !!body.scheduled_at,
    hasSetId: !!body.set_id,
    hasRepeatRule: !!body.repeat_rule,
  });

  const { data, error } = await supabase.from("social_posts").insert({
    user_id: session.user.id,
    title: body.title || null,
    body: body.body || {},
    plain_text: body.plain_text || null,
    media_urls: body.media_urls || [],
    platforms: body.platforms || [],
    platform_variants: body.platform_variants || {},
    status: body.status || "draft",
    scheduled_at: body.scheduled_at || null,
    tags: body.tags || [],
    set_id: body.set_id || null,
    repeat_rule: body.repeat_rule || null,
    metadata: body.metadata || {},
  }).select().single();

  if (error) {
    console.error("[Content Posts] POST insert error:", error.message, "code:", error.code, "details:", error.details, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Posts] POST success — created post:", data.id, "status:", data.status, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ post: data });
}
