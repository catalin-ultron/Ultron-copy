/**
 * Shared helpers for social platform OAuth callback handlers.
 */

import { createClient } from "@supabase/supabase-js";
import { encrypt } from "@/lib/encryption";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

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
  const admin = createClient(supabaseUrl, supabaseServiceKey);

  const now = new Date().toISOString();
  const encryptedAccess = encrypt(params.accessToken);
  const encryptedRefresh = params.refreshToken ? encrypt(params.refreshToken) : null;

  const { data, error } = await admin
    .from("social_accounts")
    .upsert(
      {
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
      },
      { onConflict: "user_id,provider" },
    )
    .select()
    .single();

  if (error) {
    console.error(`[Social OAuth] Failed to upsert ${params.provider} account:`, error.message);
    throw error;
  }

  console.log(
    `[Social OAuth] Connected ${params.provider} for user ${params.userId.slice(0, 8)}...`,
    `(@${params.username || "unknown"})`,
  );

  return data;
}
