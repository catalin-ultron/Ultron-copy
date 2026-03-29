import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { upsertSocialAccount } from "@/lib/social-oauth";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
const LOG = "[TikTok Callback]";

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
    providerMatch: saved.provider === "tiktok",
    savedProvider: saved.provider,
    savedStatePrefix: saved.state?.slice(0, 8),
    receivedStatePrefix: state?.slice(0, 8),
  });
  if (saved.state !== state || saved.provider !== "tiktok") {
    console.log(`${LOG} REDIRECT: state_mismatch`);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    const clientKey = process.env.TIKTOK_CLIENT_KEY!;
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET!;
    console.log(`${LOG} Env check`, {
      hasClientKey: !!clientKey,
      clientKeyLength: clientKey?.length,
      hasClientSecret: !!clientSecret,
      clientSecretLength: clientSecret?.length,
    });

    // Exchange code for token
    const redirectUri = `${APP_URL}/api/auth/callback/tiktok`;
    const tokenUrl = "https://open.tiktokapis.com/v2/oauth/token/";
    console.log(`${LOG} Token exchange request`, {
      url: tokenUrl,
      redirectUri,
      codeLength: code.length,
      codePrefix: code.slice(0, 8),
    });

    const tokenStart = Date.now();
    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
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
      hasRefreshToken: !!tokens.refresh_token,
      refreshTokenLength: tokens.refresh_token?.length,
      hasOpenId: !!tokens.open_id,
      openIdPrefix: tokens.open_id?.slice(0, 8),
      expiresIn: tokens.expires_in,
      scope: tokens.scope,
      elapsed: tokenElapsed,
    });

    // Get user info
    const profileUrl = "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url,username";
    console.log(`${LOG} Profile fetch request`, { url: profileUrl });
    const profileStart = Date.now();
    const userRes = await fetch(profileUrl, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profileElapsed = Date.now() - profileStart;
    const userData = await userRes.json();
    const user = userData.data?.user || {};

    console.log(`${LOG} Profile fetch response`, {
      status: userRes.status,
      ok: userRes.ok,
      hasData: !!userData.data,
      hasUser: !!userData.data?.user,
      openId: user.open_id,
      username: user.username,
      hasDisplayName: !!user.display_name,
      hasAvatarUrl: !!user.avatar_url,
      error: userData.error,
      elapsed: profileElapsed,
    });

    const providerAccountId = tokens.open_id || user.open_id || "unknown";
    console.log(`${LOG} Upserting social account`, {
      userId: session.user.id.slice(0, 8),
      provider: "tiktok",
      providerAccountId,
      username: user.username,
      displayName: user.display_name,
    });
    const upsertStart = Date.now();
    await upsertSocialAccount({
      userId: session.user.id,
      provider: "tiktok",
      providerAccountId,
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
    const upsertElapsed = Date.now() - upsertStart;
    console.log(`${LOG} Upsert success`, { elapsed: upsertElapsed });

    const redirectUrl = `${APP_URL}/dashboard/content?connected=tiktok`;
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
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=tiktok_failed`);
  }
}
