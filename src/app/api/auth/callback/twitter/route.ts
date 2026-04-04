import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { upsertSocialAccount } from "@/lib/social-oauth";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
const LOG = "[Twitter Callback]";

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
  const { data: { user } } = await supabase.auth.getUser();
  console.log(`${LOG} User check`, {
    hasUser: !!user,
    userId: user?.id?.slice(0, 8),
    elapsed: Date.now() - startTime,
  });
  if (!user) {
    console.log(`${LOG} REDIRECT: unauthorized — no user`);
    return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=unauthorized`);
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state) {
    console.log(`${LOG} REDIRECT: missing_params`, { hasCode: !!code, hasState: !!state });
    return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=missing_params`);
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
    return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=expired`);
  }

  let saved: { state: string; codeVerifier: string; provider: string };
  try {
    saved = JSON.parse(oauthCookie.value);
  } catch (parseErr) {
    console.error(`${LOG} Failed to parse oauth_state cookie`, { value: oauthCookie.value?.slice(0, 20), parseErr });
    return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=expired`);
  }

  console.log(`${LOG} State validation`, {
    stateMatch: saved.state === state,
    providerMatch: saved.provider === "twitter",
    savedProvider: saved.provider,
    savedStatePrefix: saved.state?.slice(0, 8),
    receivedStatePrefix: state?.slice(0, 8),
    hasCodeVerifier: !!saved.codeVerifier,
    codeVerifierLength: saved.codeVerifier?.length,
  });
  if (saved.state !== state || (saved.provider !== "twitter" && saved.provider !== "x")) {
    console.log(`${LOG} REDIRECT: state_mismatch`);
    return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    // Exchange code for token (OAuth 2.0 with PKCE)
    const clientId = process.env.TWITTER_CLIENT_ID!;
    const clientSecret = process.env.TWITTER_CLIENT_SECRET!;
    console.log(`${LOG} Env check`, {
      hasClientId: !!clientId,
      clientIdLength: clientId?.length,
      hasClientSecret: !!clientSecret,
      clientSecretLength: clientSecret?.length,
    });

    const redirectUri = `${APP_URL}/api/auth/callback/twitter`;
    const tokenUrl = "https://api.twitter.com/2/oauth2/token";
    console.log(`${LOG} Token exchange request`, {
      url: tokenUrl,
      redirectUri,
      codeLength: code.length,
      codePrefix: code.slice(0, 8),
      codeVerifierLength: saved.codeVerifier?.length,
    });

    // Twitter confidential clients require Basic auth; public clients use body-only
    const tokenHeaders: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
    const tokenBody: Record<string, string> = {
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code_verifier: saved.codeVerifier,
      client_id: clientId,
    };
    if (clientSecret) {
      tokenHeaders["Authorization"] = "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    }
    console.log(`${LOG} Using ${clientSecret ? "Basic auth (confidential client)" : "body-only (public client)"}`);

    const tokenStart = Date.now();
    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: tokenHeaders,
      body: new URLSearchParams(tokenBody),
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
      return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=token_failed`);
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

    // Get user info
    const profileUrl = "https://api.twitter.com/2/users/me?user.fields=profile_image_url,username,name";
    console.log(`${LOG} Profile fetch request`, { url: profileUrl });
    const profileStart = Date.now();
    const userRes = await fetch(profileUrl, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profileElapsed = Date.now() - profileStart;
    const userData = await userRes.json();
    const user = userData.data;

    console.log(`${LOG} Profile fetch response`, {
      status: userRes.status,
      ok: userRes.ok,
      hasData: !!userData.data,
      userId: user?.id,
      username: user?.username,
      hasName: !!user?.name,
      hasAvatar: !!user?.profile_image_url,
      errors: userData.errors,
      elapsed: profileElapsed,
    });

    if (!userRes.ok || !user?.id) {
      console.error(`${LOG} Profile fetch FAILED`, {
        status: userRes.status,
        body: JSON.stringify(userData),
        elapsed: profileElapsed,
      });
      return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=token_failed`);
    }

    // Save to social_accounts
    console.log(`${LOG} Upserting social account`, {
      userId: user.id.slice(0, 8),
      provider: "x",
      providerAccountId: user.id,
      username: user.username,
    });
    const upsertStart = Date.now();
    await upsertSocialAccount({
      userId: user.id,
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
    const upsertElapsed = Date.now() - upsertStart;
    console.log(`${LOG} Upsert success`, { elapsed: upsertElapsed });

    const redirectUrl = `${APP_URL}/dashboard/chat?connected=x`;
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
    return NextResponse.redirect(`${APP_URL}/dashboard/chat?error=twitter_failed`);
  }
}
