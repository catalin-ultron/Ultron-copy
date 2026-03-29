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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function GET(_req: NextRequest) {
  const start = Date.now();
  console.log("[Content Accounts] GET request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Accounts] GET auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Accounts] GET user:", session.user.id.slice(0, 8));

  const { data, error } = await supabase
    .from("social_accounts")
    .select("id, user_id, provider, provider_account_id, display_name, username, avatar_url, scopes, metadata, status, last_synced_at, created_at, updated_at")
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[Content Accounts] GET query error:", error.message, "code:", error.code, "details:", error.details, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Accounts] GET success — returned", data?.length ?? 0, "accounts, providers:", data?.map((a: { provider: string }) => a.provider), "duration:", Date.now() - start, "ms");
  return NextResponse.json({ accounts: data });
}

export async function POST(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Accounts] POST request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Accounts] POST auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Accounts] POST user:", session.user.id.slice(0, 8));

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (parseErr) {
    console.error("[Content Accounts] POST JSON parse error:", parseErr instanceof Error ? parseErr.message : parseErr, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  console.log("[Content Accounts] POST creating account:", {
    provider: body.provider,
    providerAccountId: body.provider_account_id,
    displayName: body.display_name,
    username: body.username,
    hasAccessToken: !!body.access_token,
    hasRefreshToken: !!body.refresh_token,
    scopes: body.scopes,
  });

  const { data, error } = await supabase.from("social_accounts").insert({
    user_id: session.user.id,
    provider: body.provider,
    provider_account_id: body.provider_account_id,
    display_name: body.display_name || null,
    username: body.username || null,
    avatar_url: body.avatar_url || null,
    access_token: body.access_token || null,
    refresh_token: body.refresh_token || null,
    token_expires_at: body.token_expires_at || null,
    scopes: body.scopes || [],
    metadata: body.metadata || {},
    status: "active",
  }).select("id, user_id, provider, provider_account_id, display_name, username, avatar_url, scopes, metadata, status, last_synced_at, created_at, updated_at").single();

  if (error) {
    console.error("[Content Accounts] POST insert error:", error.message, "code:", error.code, "details:", error.details, "provider:", body.provider, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Accounts] POST success — accountId:", data.id, "provider:", data.provider, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ account: data });
}

export async function DELETE(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Accounts] DELETE request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Accounts] DELETE auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Accounts] DELETE user:", session.user.id.slice(0, 8));

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    console.error("[Content Accounts] DELETE missing id param, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  console.log("[Content Accounts] DELETE accountId:", id);

  const { error } = await supabase
    .from("social_accounts")
    .delete()
    .eq("id", id)
    .eq("user_id", session.user.id);

  if (error) {
    console.error("[Content Accounts] DELETE error:", error.message, "code:", error.code, "accountId:", id, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Accounts] DELETE success — accountId:", id, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ success: true });
}
