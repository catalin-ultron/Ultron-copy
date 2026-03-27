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
  if (saved.state !== state || saved.provider !== "instagram") {
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    const appId = process.env.INSTAGRAM_APP_ID || process.env.FACEBOOK_APP_ID!;
    const appSecret = process.env.INSTAGRAM_APP_SECRET || process.env.FACEBOOK_APP_SECRET!;

    // Exchange code for short-lived token via Facebook Graph API
    const tokenParams = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: `${APP_URL}/api/auth/social/callback/instagram`,
      code,
    });
    const tokenRes = await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams}`);
    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error("[Instagram OAuth] Token exchange failed:", err);
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=token_failed`);
    }
    const tokens = await tokenRes.json();
    const fbAccessToken = tokens.access_token;

    // Get user's Facebook pages
    const pagesRes = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${fbAccessToken}`
    );
    const pagesData = await pagesRes.json();
    const pages = pagesData.data || [];

    // Find a page with an Instagram business account
    const pageWithIG = pages.find((p: { instagram_business_account?: { id: string } }) => p.instagram_business_account);

    if (!pageWithIG || !pageWithIG.instagram_business_account) {
      console.error("[Instagram OAuth] No Instagram business account linked to any Facebook page");
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=no_instagram_business`);
    }

    const igAccountId = pageWithIG.instagram_business_account.id;
    const pageToken = pageWithIG.access_token;

    // Get Instagram account details
    const igRes = await fetch(
      `https://graph.facebook.com/v21.0/${igAccountId}?fields=id,username,name,profile_picture_url&access_token=${pageToken}`
    );
    const igData = await igRes.json();

    // Save to social_accounts
    await upsertSocialAccount({
      userId: session.user.id,
      provider: "instagram",
      providerAccountId: igAccountId,
      username: igData.username || null,
      displayName: igData.name || igData.username || null,
      avatarUrl: igData.profile_picture_url || null,
      accessToken: pageToken, // Page token is used for IG API calls
      refreshToken: null,
      tokenExpiresAt: null, // Page tokens are long-lived
      scopes: ["instagram_basic", "instagram_content_publish", "instagram_manage_comments"],
    });

    return NextResponse.redirect(`${APP_URL}/dashboard/content?connected=instagram`);
  } catch (err) {
    console.error("[Instagram OAuth] Error:", err);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=instagram_failed`);
  }
}
