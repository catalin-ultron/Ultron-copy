import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { upsertSocialAccount } from "@/lib/social-oauth";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
const LOG = "[Instagram Callback]";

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
    providerMatch: saved.provider === "instagram",
    savedProvider: saved.provider,
    savedStatePrefix: saved.state?.slice(0, 8),
    receivedStatePrefix: state?.slice(0, 8),
  });
  if (saved.state !== state || saved.provider !== "instagram") {
    console.log(`${LOG} REDIRECT: state_mismatch`);
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=state_mismatch`);
  }
  cookieStore.delete("oauth_state");

  try {
    const appId = process.env.INSTAGRAM_APP_ID || process.env.FACEBOOK_APP_ID!;
    const appSecret = process.env.INSTAGRAM_APP_SECRET || process.env.FACEBOOK_APP_SECRET!;
    console.log(`${LOG} Env check`, {
      hasAppId: !!appId,
      appIdLength: appId?.length,
      hasAppSecret: !!appSecret,
      appSecretLength: appSecret?.length,
      usingFacebookFallback: !process.env.INSTAGRAM_APP_ID,
    });

    // Exchange code for short-lived token via Facebook Graph API
    const redirectUri = `${APP_URL}/api/auth/callback/instagram`;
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
    const fbAccessToken = tokens.access_token;
    console.log(`${LOG} Token exchange success`, {
      hasAccessToken: !!fbAccessToken,
      accessTokenLength: fbAccessToken?.length,
      elapsed: tokenElapsed,
    });

    // Get user's Facebook pages
    console.log(`${LOG} Fetching Facebook pages`);
    const pagesStart = Date.now();
    const pagesRes = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${fbAccessToken}`
    );
    const pagesElapsed = Date.now() - pagesStart;
    const pagesData = await pagesRes.json();
    const pages = pagesData.data || [];

    console.log(`${LOG} Facebook pages response`, {
      status: pagesRes.status,
      ok: pagesRes.ok,
      pageCount: pages.length,
      pageNames: pages.map((p: { name: string }) => p.name),
      pagesWithIG: pages.filter((p: { instagram_business_account?: { id: string } }) => p.instagram_business_account).length,
      error: pagesData.error,
      elapsed: pagesElapsed,
    });

    // Find a page with an Instagram business account
    const pageWithIG = pages.find((p: { instagram_business_account?: { id: string } }) => p.instagram_business_account);

    if (!pageWithIG || !pageWithIG.instagram_business_account) {
      console.error(`${LOG} No Instagram business account linked to any Facebook page`, {
        pageCount: pages.length,
        pageIds: pages.map((p: { id: string }) => p.id),
      });
      return NextResponse.redirect(`${APP_URL}/dashboard/content?error=no_instagram_business`);
    }

    const igAccountId = pageWithIG.instagram_business_account.id;
    const pageToken = pageWithIG.access_token;
    console.log(`${LOG} Found IG business account`, {
      igAccountId,
      pageName: pageWithIG.name,
      pageId: pageWithIG.id,
      pageTokenLength: pageToken?.length,
    });

    // Get Instagram account details
    console.log(`${LOG} Fetching IG profile`);
    const igStart = Date.now();
    const igRes = await fetch(
      `https://graph.facebook.com/v21.0/${igAccountId}?fields=id,username,name,profile_picture_url&access_token=${pageToken}`
    );
    const igElapsed = Date.now() - igStart;
    const igData = await igRes.json();

    console.log(`${LOG} IG profile response`, {
      status: igRes.status,
      ok: igRes.ok,
      hasUsername: !!igData.username,
      username: igData.username,
      hasName: !!igData.name,
      hasPicture: !!igData.profile_picture_url,
      error: igData.error,
      elapsed: igElapsed,
    });

    // Save to social_accounts
    console.log(`${LOG} Upserting social account`, {
      userId: session.user.id.slice(0, 8),
      provider: "instagram",
      providerAccountId: igAccountId,
      username: igData.username,
    });
    const upsertStart = Date.now();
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
    const upsertElapsed = Date.now() - upsertStart;
    console.log(`${LOG} Upsert success`, { elapsed: upsertElapsed });

    const redirectUrl = `${APP_URL}/dashboard/content?connected=instagram`;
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
    return NextResponse.redirect(`${APP_URL}/dashboard/content?error=instagram_failed`);
  }
}
