import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import crypto from "crypto";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
const LOG = "[Social Connect]";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

/**
 * GET /api/auth/social/connect?provider=twitter|tiktok|linkedin|youtube|instagram
 *
 * Generates OAuth state, stores it in a cookie, then redirects
 * to the provider's authorization URL.
 */
export async function GET(req: NextRequest) {
  const startTime = Date.now();
  const provider = req.nextUrl.searchParams.get("provider");
  console.log(`${LOG} OAuth initiation hit`, {
    provider,
    url: req.nextUrl.pathname,
    allParams: Object.fromEntries(req.nextUrl.searchParams.entries()),
  });

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  console.log(`${LOG} Session check`, {
    hasSession: !!session,
    userId: session?.user?.id?.slice(0, 8),
    provider,
    elapsed: Date.now() - startTime,
  });
  if (!session) {
    console.log(`${LOG} REJECTED: unauthorized — no session`, { provider });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!provider) {
    console.log(`${LOG} REJECTED: missing provider param`);
    return NextResponse.json({ error: "Missing provider" }, { status: 400 });
  }

  // Generate CSRF state token
  const state = crypto.randomBytes(32).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  console.log(`${LOG} Generated OAuth state`, {
    provider,
    statePrefix: state.slice(0, 8),
    codeVerifierLength: codeVerifier.length,
  });

  // Store state + verifier in a short-lived cookie
  const cookieStore = cookies();
  cookieStore.set("oauth_state", JSON.stringify({ state, codeVerifier, provider }), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600, // 10 minutes
    path: "/",
  });
  console.log(`${LOG} Set oauth_state cookie`, { provider, maxAge: 600 });

  const callbackUrl = `${APP_URL}/api/auth/callback/${provider}`;

  switch (provider) {
    case "twitter":
    case "x": {
      // Twitter OAuth 2.0 with PKCE
      const clientId = process.env.TWITTER_CLIENT_ID;
      console.log(`${LOG} Twitter config check`, {
        hasClientId: !!clientId,
        clientIdLength: clientId?.length,
      });
      if (!clientId) {
        console.error(`${LOG} Twitter not configured — TWITTER_CLIENT_ID missing`);
        return NextResponse.json({ error: "Twitter not configured" }, { status: 500 });
      }
      const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
      const redirectUri = `${APP_URL}/api/auth/callback/twitter`;
      const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: "tweet.read tweet.write users.read offline.access",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      });
      const authUrl = `https://twitter.com/i/oauth2/authorize?${params}`;
      console.log(`${LOG} Redirecting to Twitter`, {
        authUrl: authUrl.replace(/client_id=[^&]+/, "client_id=***"),
        redirectUri,
        scope: "tweet.read tweet.write users.read offline.access",
        elapsed: Date.now() - startTime,
      });
      return NextResponse.redirect(authUrl);
    }

    case "tiktok": {
      const clientKey = process.env.TIKTOK_CLIENT_KEY;
      console.log(`${LOG} TikTok config check`, {
        hasClientKey: !!clientKey,
        clientKeyLength: clientKey?.length,
      });
      if (!clientKey) {
        console.error(`${LOG} TikTok not configured — TIKTOK_CLIENT_KEY missing`);
        return NextResponse.json({ error: "TikTok not configured" }, { status: 500 });
      }
      const params = new URLSearchParams({
        client_key: clientKey,
        scope: "user.info.basic,video.publish,video.list",
        response_type: "code",
        redirect_uri: callbackUrl,
        state,
      });
      const authUrl = `https://www.tiktok.com/v2/auth/authorize/?${params}`;
      console.log(`${LOG} Redirecting to TikTok`, {
        authUrl: authUrl.replace(/client_key=[^&]+/, "client_key=***"),
        redirectUri: callbackUrl,
        scope: "user.info.basic,video.publish,video.list",
        elapsed: Date.now() - startTime,
      });
      return NextResponse.redirect(authUrl);
    }

    case "linkedin": {
      const clientId = process.env.LINKEDIN_CLIENT_ID;
      console.log(`${LOG} LinkedIn config check`, {
        hasClientId: !!clientId,
        clientIdLength: clientId?.length,
      });
      if (!clientId) {
        console.error(`${LOG} LinkedIn not configured — LINKEDIN_CLIENT_ID missing`);
        return NextResponse.json({ error: "LinkedIn not configured" }, { status: 500 });
      }
      const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: callbackUrl,
        scope: "openid profile email w_member_social",
        state,
      });
      const authUrl = `https://www.linkedin.com/oauth/v2/authorization?${params}`;
      console.log(`${LOG} Redirecting to LinkedIn`, {
        authUrl: authUrl.replace(/client_id=[^&]+/, "client_id=***"),
        redirectUri: callbackUrl,
        scope: "openid profile email w_member_social",
        elapsed: Date.now() - startTime,
      });
      return NextResponse.redirect(authUrl);
    }

    case "youtube": {
      const clientId = process.env.YOUTUBE_CLIENT_ID;
      console.log(`${LOG} YouTube config check`, {
        hasClientId: !!clientId,
        clientIdLength: clientId?.length,
      });
      if (!clientId) {
        console.error(`${LOG} YouTube not configured — YOUTUBE_CLIENT_ID missing`);
        return NextResponse.json({ error: "YouTube not configured" }, { status: 500 });
      }
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: callbackUrl,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
        access_type: "offline",
        prompt: "consent",
        state,
      });
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
      console.log(`${LOG} Redirecting to YouTube/Google`, {
        authUrl: authUrl.replace(/client_id=[^&]+/, "client_id=***"),
        redirectUri: callbackUrl,
        scope: "youtube.upload youtube.readonly",
        elapsed: Date.now() - startTime,
      });
      return NextResponse.redirect(authUrl);
    }

    case "facebook": {
      const clientId = process.env.FACEBOOK_APP_ID;
      console.log(`${LOG} Facebook config check`, {
        hasClientId: !!clientId,
        clientIdLength: clientId?.length,
      });
      if (!clientId) {
        console.error(`${LOG} Facebook not configured — FACEBOOK_APP_ID missing`);
        return NextResponse.json({ error: "Facebook not configured" }, { status: 500 });
      }
      const redirectUri = `${APP_URL}/api/auth/callback/facebook`;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: "pages_manage_posts,pages_read_engagement,pages_read_user_content,pages_show_list",
        response_type: "code",
        state,
      });
      const authUrl = `https://www.facebook.com/v21.0/dialog/oauth?${params}`;
      console.log(`${LOG} Redirecting to Facebook`, {
        authUrl: authUrl.replace(/client_id=[^&]+/, "client_id=***"),
        redirectUri,
        scope: "pages_manage_posts,pages_read_engagement,pages_read_user_content,pages_show_list",
        elapsed: Date.now() - startTime,
      });
      return NextResponse.redirect(authUrl);
    }

    case "instagram": {
      const clientId = process.env.INSTAGRAM_APP_ID || process.env.FACEBOOK_APP_ID;
      console.log(`${LOG} Instagram config check`, {
        hasClientId: !!clientId,
        clientIdLength: clientId?.length,
        usingFacebookFallback: !process.env.INSTAGRAM_APP_ID,
      });
      if (!clientId) {
        console.error(`${LOG} Instagram not configured — INSTAGRAM_APP_ID and FACEBOOK_APP_ID both missing`);
        return NextResponse.json({ error: "Instagram not configured" }, { status: 500 });
      }
      const redirectUri = `${APP_URL}/api/auth/callback/instagram`;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: "instagram_basic,instagram_content_publish,instagram_manage_comments,pages_show_list,pages_read_engagement",
        response_type: "code",
        state,
      });
      const authUrl = `https://www.facebook.com/v21.0/dialog/oauth?${params}`;
      console.log(`${LOG} Redirecting to Instagram (via Facebook)`, {
        authUrl: authUrl.replace(/client_id=[^&]+/, "client_id=***"),
        redirectUri,
        scope: "instagram_basic,instagram_content_publish,instagram_manage_comments,pages_show_list,pages_read_engagement",
        elapsed: Date.now() - startTime,
      });
      return NextResponse.redirect(authUrl);
    }

    case "slack": {
      const slackClientId = process.env.SLACK_CLIENT_ID;
      console.log(`${LOG} Slack config check`, {
        hasClientId: !!slackClientId,
        clientIdLength: slackClientId?.length,
      });
      if (!slackClientId) {
        console.error(`${LOG} Slack not configured — SLACK_CLIENT_ID missing`);
        return NextResponse.json({ error: "Slack not configured" }, { status: 500 });
      }
      const slackParams = new URLSearchParams({
        client_id: slackClientId,
        scope: "channels:read,channels:history,chat:write,users:read,search:read,groups:read,im:read",
        redirect_uri: `${APP_URL}/api/integrations/oauth/callback`,
        state: JSON.stringify({ provider: "slack", userId: session.user.id }),
      });
      const authUrl = `https://slack.com/oauth/v2/authorize?${slackParams}`;
      console.log(`${LOG} Redirecting to Slack`, {
        redirectUri: `${APP_URL}/api/integrations/oauth/callback`,
        elapsed: Date.now() - startTime,
      });
      return NextResponse.redirect(authUrl);
    }

    case "discord":
    case "telegram": {
      console.log(`${LOG} Provider not yet supported`, { provider, elapsed: Date.now() - startTime });
      return NextResponse.json({ error: `${provider.charAt(0).toUpperCase() + provider.slice(1)} integration coming soon.` }, { status: 501 });
    }

    default:
      console.log(`${LOG} Unsupported provider`, { provider, elapsed: Date.now() - startTime });
      return NextResponse.json({ error: `Unsupported provider: ${provider}` }, { status: 400 });
  }
}
