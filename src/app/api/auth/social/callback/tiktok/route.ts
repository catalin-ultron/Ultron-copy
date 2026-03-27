import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { upsertSocialAccount } from "@/lib/social-oauth";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

export async function GET(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.redirect(`${APP_URL}/dashboard/content?error=unauthorized`);

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state) return NextResponse.redirect(`${APP_URL}/dashboard/content?error=missing_params`);

  const cookieStore = cookies();
  const oauthCookie = cookieStore.get("oauth_state");
  if (!oauthCookie) return NextResponse.redirect(`${APP_URL}/dashboard/content?error=expired`);
  const saved = JSON.parse(oauthCookie.value);
  if (saved.state !== state || saved.provider !== "tiktok") {
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    // Exchange code for token
    const tokenRes = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: process.env.TIKTOK_CLIENT_KEY!,
        client_secret: process.env.TIKTOK_CLIENT_SECRET!,
        code,
        grant_type: "authorization_code",
        redirect_uri: `${APP_URL}/api/auth/social/callback/tiktok`,
      }),
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error("[TikTok OAuth] Token exchange failed:", err);
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=token_failed`);
    }

    const tokens = await tokenRes.json();

    // Get user info
    const userRes = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url,username", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userData = await userRes.json();
    const user = userData.data?.user || {};

    await upsertSocialAccount({
      userId: session.user.id,
      provider: "tiktok",
      providerAccountId: tokens.open_id || user.open_id || "unknown",
      username: user.username || null,
      displayName: user.display_name || null,
      avatarUrl: user.avatar_url || null,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      tokenExpiresAt: tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
        : null,
      scopes: (tokens.scope || "").split(","),
    });

    return NextResponse.redirect(`${APP_URL}/dashboard/content?connected=tiktok`);
  } catch (err) {
    console.error("[TikTok OAuth] Error:", err);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=tiktok_failed`);
  }
}
