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
  if (saved.state !== state || saved.provider !== "linkedin") {
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    // Exchange code for token
    const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: `${APP_URL}/api/auth/social/callback/linkedin`,
        client_id: process.env.LINKEDIN_CLIENT_ID!,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
      }),
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error("[LinkedIn OAuth] Token exchange failed:", err);
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=token_failed`);
    }

    const tokens = await tokenRes.json();

    // Get user info via OpenID userinfo endpoint
    const userRes = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const user = await userRes.json();

    await upsertSocialAccount({
      userId: session.user.id,
      provider: "linkedin",
      providerAccountId: user.sub,
      username: null,
      displayName: user.name || `${user.given_name || ""} ${user.family_name || ""}`.trim(),
      avatarUrl: user.picture || null,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      tokenExpiresAt: tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
        : null,
      scopes: ["openid", "profile", "email", "w_member_social"],
    });

    return NextResponse.redirect(`${APP_URL}/dashboard/content?connected=linkedin`);
  } catch (err) {
    console.error("[LinkedIn OAuth] Error:", err);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=linkedin_failed`);
  }
}
