/**
 * Social Platform Publishing
 *
 * Real API integrations for Twitter/X and LinkedIn posting.
 * Tokens are stored encrypted in social_accounts table.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/encryption";

// ─── Types ──────────────────────────────────────────────────────────────────

interface SocialAccount {
  id: string;
  user_id: string;
  provider: string;
  provider_account_id: string;
  access_token: string;       // encrypted
  refresh_token: string | null; // encrypted
  token_expires_at: string | null;
  status: string;
}

export interface PublishResult {
  success: boolean;
  post_id?: string;
  error?: string;
}

// ─── Token Management ───────────────────────────────────────────────────────

/**
 * Get a valid access token for a social account, refreshing if needed.
 */
async function getValidToken(
  db: SupabaseClient,
  account: SocialAccount
): Promise<{ token: string; error?: string }> {
  const accessToken = decrypt(account.access_token);

  // Check if token is expired
  if (account.token_expires_at) {
    const expiresAt = new Date(account.token_expires_at);
    const now = new Date();
    const bufferMs = 5 * 60 * 1000; // 5 minute buffer

    if (expiresAt.getTime() - bufferMs < now.getTime()) {
      // Token expired or about to expire — try refresh
      if (account.refresh_token) {
        const refreshResult = await refreshToken(db, account);
        if (refreshResult.token) return { token: refreshResult.token };
        // If refresh fails, try the existing token anyway
        console.warn(`[Social Publish] Token refresh failed for ${account.provider}:${account.id}, trying existing token`);
      }
    }
  }

  return { token: accessToken };
}

/**
 * Refresh an OAuth token
 */
async function refreshToken(
  db: SupabaseClient,
  account: SocialAccount
): Promise<{ token: string | null; error?: string }> {
  if (!account.refresh_token) return { token: null, error: "No refresh token" };

  const refreshTok = decrypt(account.refresh_token);

  try {
    if (account.provider === "twitter") {
      return await refreshTwitterToken(db, account, refreshTok);
    } else if (account.provider === "linkedin") {
      return await refreshLinkedInToken(db, account, refreshTok);
    }
    return { token: null, error: `Unsupported provider: ${account.provider}` };
  } catch (err) {
    return { token: null, error: err instanceof Error ? err.message : String(err) };
  }
}

async function refreshTwitterToken(
  db: SupabaseClient,
  account: SocialAccount,
  refreshTok: string
): Promise<{ token: string | null; error?: string }> {
  const clientId = process.env.TWITTER_CLIENT_ID;
  const clientSecret = process.env.TWITTER_CLIENT_SECRET;

  if (!clientId) return { token: null, error: "TWITTER_CLIENT_ID not configured" };

  const basicAuth = Buffer.from(`${clientId}:${clientSecret || ""}`).toString("base64");

  const res = await fetch("https://api.twitter.com/2/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshTok,
      client_id: clientId,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    return { token: null, error: `Twitter refresh failed (${res.status}): ${errBody.slice(0, 200)}` };
  }

  const data = await res.json();
  const { encrypt } = await import("@/lib/encryption");

  // Update the stored tokens
  const now = new Date();
  const expiresAt = data.expires_in
    ? new Date(now.getTime() + data.expires_in * 1000).toISOString()
    : null;

  await db
    .from("social_accounts")
    .update({
      access_token: encrypt(data.access_token),
      refresh_token: data.refresh_token ? encrypt(data.refresh_token) : account.refresh_token,
      token_expires_at: expiresAt,
      updated_at: now.toISOString(),
    })
    .eq("id", account.id);

  return { token: data.access_token };
}

async function refreshLinkedInToken(
  db: SupabaseClient,
  account: SocialAccount,
  refreshTok: string
): Promise<{ token: string | null; error?: string }> {
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return { token: null, error: "LINKEDIN_CLIENT_ID/SECRET not configured" };
  }

  const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshTok,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    return { token: null, error: `LinkedIn refresh failed (${res.status}): ${errBody.slice(0, 200)}` };
  }

  const data = await res.json();
  const { encrypt } = await import("@/lib/encryption");

  const now = new Date();
  const expiresAt = data.expires_in
    ? new Date(now.getTime() + data.expires_in * 1000).toISOString()
    : null;

  await db
    .from("social_accounts")
    .update({
      access_token: encrypt(data.access_token),
      refresh_token: data.refresh_token ? encrypt(data.refresh_token) : account.refresh_token,
      token_expires_at: expiresAt,
      updated_at: now.toISOString(),
    })
    .eq("id", account.id);

  return { token: data.access_token };
}

// ─── Twitter/X Publishing ───────────────────────────────────────────────────

/**
 * Post a tweet via Twitter API v2
 */
export async function publishToTwitter(
  db: SupabaseClient,
  userId: string,
  text: string,
  mediaUrls?: string[]
): Promise<PublishResult> {
  // Find the user's Twitter account
  const { data: account } = await db
    .from("social_accounts")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", "twitter")
    .eq("status", "active")
    .single();

  if (!account) {
    return { success: false, error: "No connected Twitter account" };
  }

  const { token, error: tokenErr } = await getValidToken(db, account);
  if (tokenErr && !token) return { success: false, error: tokenErr };

  try {
    // Upload media if present
    const mediaIds: string[] = [];
    if (mediaUrls?.length) {
      for (const url of mediaUrls.slice(0, 4)) { // Twitter allows max 4 images
        const mediaId = await uploadTwitterMedia(token, url);
        if (mediaId) mediaIds.push(mediaId);
      }
    }

    const tweetBody: Record<string, unknown> = { text };
    if (mediaIds.length > 0) {
      tweetBody.media = { media_ids: mediaIds };
    }

    const res = await fetch("https://api.twitter.com/2/tweets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(tweetBody),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const errMsg = (errData as Record<string, string>).detail
        || (errData as Record<string, string>).title
        || `Twitter API returned ${res.status}`;
      return { success: false, error: errMsg };
    }

    const data = await res.json();
    return { success: true, post_id: data.data?.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Upload media to Twitter for attachment to a tweet.
 * Uses the v1.1 media upload endpoint (chunked init/append/finalize).
 */
async function uploadTwitterMedia(token: string, imageUrl: string): Promise<string | null> {
  try {
    // Download the image
    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) return null;

    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    const totalBytes = buffer.length;

    // INIT
    const initRes = await fetch("https://upload.twitter.com/1.1/media/upload.json", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        command: "INIT",
        media_type: contentType,
        total_bytes: String(totalBytes),
      }),
    });

    if (!initRes.ok) return null;
    const initData = await initRes.json();
    const mediaId = initData.media_id_string;

    // APPEND (single chunk for small files)
    const formData = new FormData();
    formData.append("command", "APPEND");
    formData.append("media_id", mediaId);
    formData.append("segment_index", "0");
    formData.append("media_data", buffer.toString("base64"));

    await fetch("https://upload.twitter.com/1.1/media/upload.json", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

    // FINALIZE
    const finalRes = await fetch("https://upload.twitter.com/1.1/media/upload.json", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        command: "FINALIZE",
        media_id: mediaId,
      }),
    });

    if (!finalRes.ok) return null;
    return mediaId;
  } catch {
    return null;
  }
}

// ─── LinkedIn Publishing ────────────────────────────────────────────────────

/**
 * Post to LinkedIn via the Community Management API
 */
export async function publishToLinkedIn(
  db: SupabaseClient,
  userId: string,
  text: string,
  mediaUrls?: string[]
): Promise<PublishResult> {
  // Find the user's LinkedIn account
  const { data: account } = await db
    .from("social_accounts")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", "linkedin")
    .eq("status", "active")
    .single();

  if (!account) {
    return { success: false, error: "No connected LinkedIn account" };
  }

  const { token, error: tokenErr } = await getValidToken(db, account);
  if (tokenErr && !token) return { success: false, error: tokenErr };

  const personUrn = `urn:li:person:${account.provider_account_id}`;

  try {
    // Build the post payload
    const postBody: Record<string, unknown> = {
      author: personUrn,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": {
          shareCommentary: { text },
          shareMediaCategory: mediaUrls?.length ? "IMAGE" : "NONE",
          ...(mediaUrls?.length
            ? {
                media: await Promise.all(
                  mediaUrls.slice(0, 9).map(async (url) => {
                    const asset = await registerLinkedInMedia(token, personUrn);
                    if (asset) {
                      await uploadLinkedInMedia(token, asset.uploadUrl, url);
                      return {
                        status: "READY",
                        media: asset.asset,
                      };
                    }
                    return null;
                  })
                ).then((results) => results.filter(Boolean)),
              }
            : {}),
        },
      },
      visibility: {
        "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
      },
    };

    const res = await fetch("https://api.linkedin.com/v2/ugcPosts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify(postBody),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const errMsg = (errData as Record<string, string>).message || `LinkedIn API returned ${res.status}`;
      return { success: false, error: errMsg };
    }

    const postId = res.headers.get("x-restli-id") || res.headers.get("X-RestLi-Id");
    return { success: true, post_id: postId || undefined };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Register a media upload with LinkedIn
 */
async function registerLinkedInMedia(
  token: string,
  personUrn: string
): Promise<{ uploadUrl: string; asset: string } | null> {
  try {
    const res = await fetch("https://api.linkedin.com/v2/assets?action=registerUpload", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        registerUploadRequest: {
          recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
          owner: personUrn,
          serviceRelationships: [
            {
              relationshipType: "OWNER",
              identifier: "urn:li:userGeneratedContent",
            },
          ],
        },
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const uploadMechanism = data.value?.uploadMechanism?.["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"];
    const asset = data.value?.asset;

    if (!uploadMechanism?.uploadUrl || !asset) return null;
    return { uploadUrl: uploadMechanism.uploadUrl, asset };
  } catch {
    return null;
  }
}

/**
 * Upload media binary to LinkedIn's upload URL
 */
async function uploadLinkedInMedia(
  token: string,
  uploadUrl: string,
  imageUrl: string
): Promise<boolean> {
  try {
    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) return false;

    const buffer = Buffer.from(await imgRes.arrayBuffer());

    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/octet-stream",
      },
      body: buffer,
    });

    return res.ok;
  } catch {
    return false;
  }
}

// ─── Platform Router ────────────────────────────────────────────────────────

/**
 * Publish to a platform by name. Used by the publish cron.
 */
export async function publishToplatform(
  db: SupabaseClient,
  userId: string,
  platform: string,
  text: string,
  mediaUrls?: string[]
): Promise<PublishResult> {
  switch (platform) {
    case "twitter":
    case "x":
      return publishToTwitter(db, userId, text, mediaUrls);
    case "linkedin":
      return publishToLinkedIn(db, userId, text, mediaUrls);
    default:
      return { success: false, error: `Unsupported platform: ${platform}` };
  }
}
