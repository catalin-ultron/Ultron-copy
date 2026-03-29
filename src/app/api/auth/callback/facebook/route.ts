import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { upsertSocialAccount } from "@/lib/social-oauth";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
const LOG = "[Facebook Callback]";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

export async function GET(req: NextRequest) {
  const startTime = Date.now();
  const allParams = Object.fromEntries(req.nextUrl.searchParams.entries());
  console.log(`${LOG} Callback hit`, {
    params: allParams,
    url: req.nextUrl.pathname,
    hasCode: !!allParams.code,
    codeLength: allParams.code?.length,
    hasState: !!allParams.state,
    statePrefix: allParams.state?.slice(0, 8),
    hasError: !!allParams.error,
    errorDescription: allParams.error_description,
  });

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  console.log(`${LOG} Session check`, {
    hasSession: !!session,
    userId: session?.user?.id?.slice(0, 8),
    elapsed: Date.now() - startTime,
  });
  if (!session) {
    console.log(`${LOG} REDIRECT: unauthorized — no session`);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=unauthorized`);
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state) {
    console.log(`${LOG} REDIRECT: missing_params`, { hasCode: !!code, hasState: !!state });
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=missing_params`);
  }

  // Verify state
  const cookieStore = cookies();
  const oauthCookie = cookieStore.get("oauth_state");
  console.log(`${LOG} Cookie check`, {
    hasCookie: !!oauthCookie,
    cookieValueLength: oauthCookie?.value?.length,
  });
  if (!oauthCookie) {
    console.log(`${LOG} REDIRECT: expired — oauth_state cookie missing`);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=expired`);
  }

  let saved: { state: string; codeVerifier?: string; provider: string };
  try {
    saved = JSON.parse(oauthCookie.value);
  } catch (parseErr) {
    console.error(`${LOG} Failed to parse oauth_state cookie`, { value: oauthCookie.value?.slice(0, 20), parseErr });
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=expired`);
  }

  console.log(`${LOG} State validation`, {
    stateMatch: saved.state === state,
    providerMatch: saved.provider === "facebook",
    savedProvider: saved.provider,
    savedStatePrefix: saved.state?.slice(0, 8),
    receivedStatePrefix: state?.slice(0, 8),
  });
  if (saved.state !== state || saved.provider !== "facebook") {
    console.log(`${LOG} REDIRECT: state_mismatch`);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    const appId = process.env.FACEBOOK_APP_ID!;
    const appSecret = process.env.FACEBOOK_APP_SECRET!;
    console.log(`${LOG} Env check`, {
      hasAppId: !!appId,
      appIdLength: appId?.length,
      hasAppSecret: !!appSecret,
      appSecretLength: appSecret?.length,
    });

    // Exchange code for access token
    const redirectUri = `${APP_URL}/api/auth/callback/facebook`;
    const tokenParams = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    });
    const tokenUrl = `https://graph.facebook.com/v21.0/oauth/access_token`;
    console.log(`${LOG} Token exchange request`, {
      url: tokenUrl,
      redirectUri,
      codeLength: code.length,
      codePrefix: code.slice(0, 8),
    });

    const tokenStart = Date.now();
    const tokenRes = await fetch(`${tokenUrl}?${tokenParams}`);
    const tokenElapsed = Date.now() - tokenStart;

    console.log(`${LOG} Token exchange response`, {
      status: tokenRes.status,
      statusText: tokenRes.statusText,
      elapsed: tokenElapsed,
      ok: tokenRes.ok,
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error(`${LOG} Token exchange FAILED`, { status: tokenRes.status, body: err, elapsed: tokenElapsed });
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=token_failed`);
    }
    const tokens = await tokenRes.json();
    console.log(`${LOG} Token exchange success`, {
      hasAccessToken: !!tokens.access_token,
      accessTokenLength: tokens.access_token?.length,
      tokenType: tokens.token_type,
      expiresIn: tokens.expires_in,
      elapsed: tokenElapsed,
    });

    // Exchange for long-lived token
    const longLivedParams = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: tokens.access_token,
    });
    console.log(`${LOG} Long-lived token exchange request`);
    const longLivedStart = Date.now();
    const longLivedRes = await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?${longLivedParams}`);
    const longLivedElapsed = Date.now() - longLivedStart;

    const longLivedTokens = longLivedRes.ok ? await longLivedRes.json() : tokens;
    const accessToken = longLivedTokens.access_token || tokens.access_token;
    console.log(`${LOG} Long-lived token exchange`, {
      ok: longLivedRes.ok,
      status: longLivedRes.status,
      usedLongLived: longLivedRes.ok,
      expiresIn: longLivedTokens.expires_in,
      accessTokenLength: accessToken?.length,
      elapsed: longLivedElapsed,
    });

    // Get user info
    const profileUrl = `https://graph.facebook.com/v21.0/me?fields=id,name,picture.type(large)&access_token=${accessToken}`;
    console.log(`${LOG} Profile fetch request`);
    const profileStart = Date.now();
    const userRes = await fetch(profileUrl);
    const profileElapsed = Date.now() - profileStart;
    const userData = await userRes.json();

    console.log(`${LOG} Profile fetch response`, {
      status: userRes.status,
      ok: userRes.ok,
      hasId: !!userData.id,
      hasName: !!userData.name,
      hasPicture: !!userData.picture?.data?.url,
      userId: userData.id,
      error: userData.error,
      elapsed: profileElapsed,
    });

    // Save to social_accounts
    console.log(`${LOG} Upserting social account`, {
      userId: session.user.id.slice(0, 8),
      provider: "facebook",
      providerAccountId: userData.id,
      username: userData.name,
    });
    const upsertStart = Date.now();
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
    const upsertElapsed = Date.now() - upsertStart;
    console.log(`${LOG} Upsert success`, { elapsed: upsertElapsed });

    const redirectUrl = `${APP_URL}/dashboard/content?connected=facebook`;
    const totalElapsed = Date.now() - startTime;
    console.log(`${LOG} SUCCESS — redirecting`, { redirectUrl, totalElapsed });
    return NextResponse.redirect(redirectUrl);
  } catch (err) {
    const totalElapsed = Date.now() - startTime;
    console.error(`${LOG} UNCAUGHT ERROR`, {
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
      totalElapsed,
    });
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=facebook_failed`);
  }
}
