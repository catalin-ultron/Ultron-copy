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

  // Verify state
  const cookieStore = cookies();
  const oauthCookie = cookieStore.get("oauth_state");
  if (!oauthCookie) return NextResponse.redirect(`${APP_URL}/dashboard/content?error=expired`);
  const saved = JSON.parse(oauthCookie.value);
  if (saved.state !== state || saved.provider !== "facebook") {
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    const appId = process.env.FACEBOOK_APP_ID!;
    const appSecret = process.env.FACEBOOK_APP_SECRET!;

    // Exchange code for access token
    const tokenParams = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: `${APP_URL}/api/auth/social/callback/facebook`,
      code,
    });
    const tokenRes = await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams}`);
    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error("[Facebook OAuth] Token exchange failed:", err);
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=token_failed`);
    }
    const tokens = await tokenRes.json();

    // Exchange for long-lived token
    const longLivedParams = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: tokens.access_token,
    });
    const longLivedRes = await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?${longLivedParams}`);
    const longLivedTokens = longLivedRes.ok ? await longLivedRes.json() : tokens;
    const accessToken = longLivedTokens.access_token || tokens.access_token;

    // Get user info
    const userRes = await fetch(
      `https://graph.facebook.com/v21.0/me?fields=id,name,picture.type(large)&access_token=${accessToken}`
    );
    const userData = await userRes.json();

    // Save to social_accounts
    await upsertSocialAccount({
      userId: session.user.id,
      provider: "facebook",
      providerAccountId: userData.id,
      username: userData.name || null,
      displayName: userData.name || null,
      avatarUrl: userData.picture?.data?.url || null,
      accessToken,
      refreshToken: null,
      tokenExpiresAt: longLivedTokens.expires_in
        ? new Date(Date.now() + longLivedTokens.expires_in * 1000).toISOString()
        : null,
      scopes: ["pages_manage_posts", "pages_read_engagement", "pages_read_user_content", "pages_show_list"],
    });

    return NextResponse.redirect(`${APP_URL}/dashboard/content?connected=facebook`);
  } catch (err) {
    console.error("[Facebook OAuth] Error:", err);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=facebook_failed`);
  }
}
