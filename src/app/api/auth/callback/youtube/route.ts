import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { upsertSocialAccount } from "@/lib/social-oauth";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
const LOG = "[YouTube Callback]";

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
    providerMatch: saved.provider === "youtube",
    savedProvider: saved.provider,
    savedStatePrefix: saved.state?.slice(0, 8),
    receivedStatePrefix: state?.slice(0, 8),
  });
  if (saved.state !== state || saved.provider !== "youtube") {
    console.log(`${LOG} REDIRECT: state_mismatch`);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    const clientId = process.env.YOUTUBE_CLIENT_ID!;
    const clientSecret = process.env.YOUTUBE_CLIENT_SECRET!;
    console.log(`${LOG} Env check`, {
      hasClientId: !!clientId,
      clientIdLength: clientId?.length,
      hasClientSecret: !!clientSecret,
      clientSecretLength: clientSecret?.length,
    });

    // Exchange code for token
    const redirectUri = `${APP_URL}/api/auth/callback/youtube`;
    const tokenUrl = "https://oauth2.googleapis.com/token";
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
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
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
      tokenType: tokens.token_type,
      expiresIn: tokens.expires_in,
      scope: tokens.scope,
      elapsed: tokenElapsed,
    });

    // Get YouTube channel info
    const channelUrl = "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true";
    console.log(`${LOG} Channel fetch request`, { url: channelUrl });
    const channelStart = Date.now();
    const channelRes = await fetch(channelUrl, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const channelElapsed = Date.now() - channelStart;
    const channelData = await channelRes.json();
    const channel = channelData.items?.[0];

    console.log(`${LOG} Channel fetch response`, {
      status: channelRes.status,
      ok: channelRes.ok,
      itemCount: channelData.items?.length || 0,
      hasChannel: !!channel,
      channelId: channel?.id,
      channelTitle: channel?.snippet?.title,
      hasCustomUrl: !!channel?.snippet?.customUrl,
      hasThumbnail: !!channel?.snippet?.thumbnails?.default?.url,
      error: channelData.error,
      elapsed: channelElapsed,
    });

    const providerAccountId = channel?.id || "unknown";
    console.log(`${LOG} Upserting social account`, {
      userId: session.user.id.slice(0, 8),
      provider: "youtube",
      providerAccountId,
      username: channel?.snippet?.customUrl,
      displayName: channel?.snippet?.title,
    });
    const upsertStart = Date.now();
    await upsertSocialAccount({
      userId: session.user.id,
      provider: "youtube",
      providerAccountId,
      username: channel?.snippet?.customUrl || null,
      displayName: channel?.snippet?.title || null,
      avatarUrl: channel?.snippet?.thumbnails?.default?.url || null,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      tokenExpiresAt: tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
        : null,
      scopes: (tokens.scope || "").split(" "),
    });
    const upsertElapsed = Date.now() - upsertStart;
    console.log(`${LOG} Upsert success`, { elapsed: upsertElapsed });

    const redirectUrl = `${APP_URL}/dashboard/content?connected=youtube`;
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
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=youtube_failed`);
  }
}
