import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import crypto from "crypto";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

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
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const provider = req.nextUrl.searchParams.get("provider");
  if (!provider) {
    return NextResponse.json({ error: "Missing provider" }, { status: 400 });
  }

  // Generate CSRF state token
  const state = crypto.randomBytes(32).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");

  // Store state + verifier in a short-lived cookie
  const cookieStore = cookies();
  cookieStore.set("oauth_state", JSON.stringify({ state, codeVerifier, provider }), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600, // 10 minutes
    path: "/",
  });

  const callbackUrl = `${APP_URL}/api/auth/callback/${provider}`;

  switch (provider) {
    case "twitter":
    case "x": {
      // Twitter OAuth 2.0 with PKCE
      const clientId = process.env.TWITTER_CLIENT_ID;
      if (!clientId) return NextResponse.json({ error: "Twitter not configured" }, { status: 500 });
      const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
      const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: `${APP_URL}/api/auth/callback/twitter`,
        scope: "tweet.read tweet.write users.read offline.access",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      });
      return NextResponse.redirect(`https://twitter.com/i/oauth2/authorize?${params}`);
    }

    case "tiktok": {
      const clientKey = process.env.TIKTOK_CLIENT_KEY;
      if (!clientKey) return NextResponse.json({ error: "TikTok not configured" }, { status: 500 });
      const params = new URLSearchParams({
        client_key: clientKey,
        scope: "user.info.basic,video.publish,video.list",
        response_type: "code",
        redirect_uri: callbackUrl,
        state,
      });
      return NextResponse.redirect(`https://www.tiktok.com/v2/auth/authorize/?${params}`);
    }

    case "linkedin": {
      const clientId = process.env.LINKEDIN_CLIENT_ID;
      if (!clientId) return NextResponse.json({ error: "LinkedIn not configured" }, { status: 500 });
      const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: callbackUrl,
        scope: "openid profile email w_member_social",
        state,
      });
      return NextResponse.redirect(`https://www.linkedin.com/oauth/v2/authorization?${params}`);
    }

    case "youtube": {
      const clientId = process.env.YOUTUBE_CLIENT_ID;
      if (!clientId) return NextResponse.json({ error: "YouTube not configured" }, { status: 500 });
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: callbackUrl,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
        access_type: "offline",
        prompt: "consent",
        state,
      });
      return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
    }

    case "facebook": {
      const clientId = process.env.FACEBOOK_APP_ID;
      if (!clientId) return NextResponse.json({ error: "Facebook not configured" }, { status: 500 });
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: `${APP_URL}/api/auth/callback/facebook`,
        scope: "pages_manage_posts,pages_read_engagement,pages_read_user_content,pages_show_list",
        response_type: "code",
        state,
      });
      return NextResponse.redirect(`https://www.facebook.com/v21.0/dialog/oauth?${params}`);
    }

    case "instagram": {
      const clientId = process.env.INSTAGRAM_APP_ID || process.env.FACEBOOK_APP_ID;
      if (!clientId) return NextResponse.json({ error: "Instagram not configured" }, { status: 500 });
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: `${APP_URL}/api/auth/callback/instagram`,
        scope: "instagram_basic,instagram_content_publish,instagram_manage_comments,pages_show_list,pages_read_engagement",
        response_type: "code",
        state,
      });
      return NextResponse.redirect(`https://www.facebook.com/v21.0/dialog/oauth?${params}`);
    }

    case "slack": {
      const slackClientId = process.env.SLACK_CLIENT_ID;
      if (!slackClientId) return NextResponse.json({ error: "Slack not configured" }, { status: 500 });
      const slackParams = new URLSearchParams({
        client_id: slackClientId,
        scope: "channels:read,channels:history,chat:write,users:read,search:read,groups:read,im:read",
        redirect_uri: `${APP_URL}/api/integrations/oauth/callback`,
        state: JSON.stringify({ provider: "slack", userId: session.user.id }),
      });
      return NextResponse.redirect(`https://slack.com/oauth/v2/authorize?${slackParams}`);
    }

    case "discord":
    case "telegram": {
      return NextResponse.json({ error: `${provider.charAt(0).toUpperCase() + provider.slice(1)} integration coming soon.` }, { status: 501 });
    }

    default:
      return NextResponse.json({ error: `Unsupported provider: ${provider}` }, { status: 400 });
  }
}
