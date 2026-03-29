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
  if (saved.state !== state || (saved.provider !== "twitter" && saved.provider !== "x")) {
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    // Exchange code for token (OAuth 2.0 with PKCE)
    const clientId = process.env.TWITTER_CLIENT_ID!;
    const clientSecret = process.env.TWITTER_CLIENT_SECRET!;
    const tokenRes = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        code,
        grant_type: "authorization_code",
        redirect_uri: `${APP_URL}/api/auth/callback/twitter`,
        code_verifier: saved.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error("[Twitter OAuth] Token exchange failed:", err);
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=token_failed`);
    }

    const tokens = await tokenRes.json();

    // Get user info
    const userRes = await fetch("https://api.twitter.com/2/users/me?user.fields=profile_image_url,username,name", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userData = await userRes.json();
    const user = userData.data;

    // Save to social_accounts
    await upsertSocialAccount({
      userId: session.user.id,
      provider: "x",
      providerAccountId: user.id,
      username: user.username,
      displayName: user.name,
      avatarUrl: user.profile_image_url || null,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      tokenExpiresAt: tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
        : null,
      scopes: (tokens.scope || "").split(" "),
    });

    return NextResponse.redirect(`${APP_URL}/dashboard/content?connected=x`);
  } catch (err) {
    console.error("[Twitter OAuth] Error:", err);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=twitter_failed`);
  }
}
