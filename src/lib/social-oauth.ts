/**
 * Shared helpers for social platform OAuth callback handlers.
 */

import { createClient } from "@supabase/supabase-js";
import { encrypt } from "@/lib/encryption";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const LOG = "[Social OAuth]";

/**
 * Save or update a social account after successful OAuth.
 */
export async function upsertSocialAccount(params: {
  userId: string;
  provider: string;
  providerAccountId: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  accessToken: string;
  refreshToken?: string | null;
  tokenExpiresAt?: string | null;
  scopes: string[];
}) {
  const startTime = Date.now();
  console.log(`${LOG} upsertSocialAccount called`, {
    provider: params.provider,
    userId: params.userId.slice(0, 8),
    providerAccountId: params.providerAccountId,
    username: params.username,
    displayName: params.displayName,
    hasAvatarUrl: !!params.avatarUrl,
    accessTokenLength: params.accessToken?.length,
    accessTokenPrefix: params.accessToken?.slice(0, 8),
    hasRefreshToken: !!params.refreshToken,
    refreshTokenLength: params.refreshToken?.length,
    tokenExpiresAt: params.tokenExpiresAt,
    scopes: params.scopes,
  });

  console.log(`${LOG} Supabase admin client config`, {
    hasSupabaseUrl: !!supabaseUrl,
    supabaseUrlPrefix: supabaseUrl?.slice(0, 20),
    hasServiceKey: !!supabaseServiceKey,
    serviceKeyLength: supabaseServiceKey?.length,
  });

  const admin = createClient(supabaseUrl, supabaseServiceKey);

  const now = new Date().toISOString();

  console.log(`${LOG} Encrypting tokens`, { provider: params.provider });
  const encryptStart = Date.now();
  let encryptedAccess: string;
  let encryptedRefresh: string | null;
  try {
    encryptedAccess = encrypt(params.accessToken);
    encryptedRefresh = params.refreshToken ? encrypt(params.refreshToken) : null;
  } catch (encryptErr) {
    console.error(`${LOG} Token encryption FAILED`, {
      provider: params.provider,
      error: encryptErr instanceof Error ? encryptErr.message : String(encryptErr),
      stack: encryptErr instanceof Error ? encryptErr.stack : undefined,
      elapsed: Date.now() - encryptStart,
    });
    throw encryptErr;
  }
  console.log(`${LOG} Tokens encrypted`, {
    provider: params.provider,
    encryptedAccessLength: encryptedAccess.length,
    encryptedRefreshLength: encryptedRefresh?.length || 0,
    elapsed: Date.now() - encryptStart,
  });

  const upsertPayload = {
    user_id: params.userId,
    provider: params.provider,
    provider_account_id: params.providerAccountId,
    username: params.username || null,
    display_name: params.displayName || null,
    avatar_url: params.avatarUrl || null,
    access_token: encryptedAccess,
    refresh_token: encryptedRefresh,
    token_expires_at: params.tokenExpiresAt || null,
    scopes: params.scopes,
    status: "active",
    metadata: {},
    last_synced_at: now,
    updated_at: now,
  };

  console.log(`${LOG} Upserting to social_accounts`, {
    provider: params.provider,
    userId: params.userId.slice(0, 8),
    providerAccountId: params.providerAccountId,
    onConflict: "user_id,provider,provider_account_id",
  });

  const dbStart = Date.now();
  const { data, error } = await admin
    .from("social_accounts")
    .upsert(upsertPayload, { onConflict: "user_id,provider,provider_account_id" })
    .select()
    .single();
  const dbElapsed = Date.now() - dbStart;

  if (error) {
    console.error(`${LOG} Upsert FAILED`, {
      provider: params.provider,
      userId: params.userId.slice(0, 8),
      errorMessage: error.message,
      errorCode: error.code,
      errorDetails: error.details,
      errorHint: error.hint,
      dbElapsed,
      totalElapsed: Date.now() - startTime,
    });
    throw error;
  }

  console.log(`${LOG} Upsert SUCCESS`, {
    provider: params.provider,
    userId: params.userId.slice(0, 8),
    username: params.username || "unknown",
    recordId: data?.id,
    status: data?.status,
    dbElapsed,
    totalElapsed: Date.now() - startTime,
  });

  return data;
}
