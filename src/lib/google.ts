import { createClient } from "@supabase/supabase-js";
import { encrypt, decrypt } from "@/lib/encryption";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;

/** Use service role key for server-side access to google_tokens (bypasses RLS) */
function getServiceClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    console.warn("[google] SUPABASE_SERVICE_ROLE_KEY not available — falling back to anon key (RLS will block google_tokens)");
  }
  return createClient(supabaseUrl, serviceKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}

interface GoogleTokenRow {
  user_id: string;
  access_token: string;
  refresh_token: string;
  token_expiry: string;
  google_email?: string;
  updated_at?: string;
}

/**
 * Refreshes a user's Google access token if expired.
 * Returns the current (or refreshed) access token.
 */
export async function refreshGoogleToken(userId: string): Promise<string | null> {
  console.log(`[refreshGoogleToken] userId: ${userId}`);
  const db = getServiceClient();

  // Query without .single() — PGRST116 occurs when multiple rows exist
  // (e.g. duplicate OAuth callbacks). Also skip .order() in case updated_at doesn't exist.
  const { data: tokenRows, error: tokenError } = await db
    .from("google_tokens")
    .select("*")
    .eq("user_id", userId)
    .limit(10);

  if (tokenError) {
    console.error(`[refreshGoogleToken] query error:`, tokenError.message, tokenError.code);
    return null;
  }

  console.log(`[refreshGoogleToken] found ${tokenRows?.length ?? 0} token rows for user ${userId.substring(0, 8)}...`);

  if (!tokenRows || tokenRows.length === 0) {
    console.log(`[refreshGoogleToken] NO token rows found — user has not connected Google`);
    return null;
  }

  // Pick the most recently updated row
  let tokenRow: GoogleTokenRow;
  if (tokenRows.length === 1) {
    tokenRow = tokenRows[0] as GoogleTokenRow;
  } else {
    // Multiple rows — pick the one with the latest updated_at or token_expiry
    tokenRow = (tokenRows as GoogleTokenRow[]).sort((a, b) => {
      const aDate = a.updated_at || a.token_expiry || "1970-01-01";
      const bDate = b.updated_at || b.token_expiry || "1970-01-01";
      return new Date(bDate).getTime() - new Date(aDate).getTime();
    })[0];
    console.log(`[refreshGoogleToken] multiple rows — picked most recent (email: ${tokenRow.google_email || "?"})`);
  }

  console.log(`[refreshGoogleToken] tokenRow: found (email: ${tokenRow.google_email || "?"}, expiry: ${tokenRow.token_expiry || "?"})`);

  const expiry = new Date(tokenRow.token_expiry);
  const now = new Date();

  // If token is still valid (with 5min buffer), return it
  if (expiry.getTime() - now.getTime() > 5 * 60 * 1000) {
    try {
      return decrypt(tokenRow.access_token);
    } catch {
      return tokenRow.access_token;
    }
  }

  // Token expired — refresh it
  let refreshToken: string;
  try {
    refreshToken = decrypt(tokenRow.refresh_token);
  } catch {
    refreshToken = tokenRow.refresh_token;
  }

  const clientId = process.env.GOOGLE_WORKSPACE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_WORKSPACE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error("[Google Refresh] Missing client credentials");
    return null;
  }

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });

  if (!tokenResponse.ok) {
    const errText = await tokenResponse.text();
    console.error("[Google Refresh] Token refresh failed:", tokenResponse.status, errText);

    // If refresh token is invalid/revoked, mark all Google integrations as stale
    // so the UI doesn't show "Connected" for a dead token
    if (tokenResponse.status === 400 || tokenResponse.status === 401) {
      console.warn("[Google Refresh] Token appears revoked — marking Google integrations as stale");
      const googleProviders = ["gmail", "google_calendar", "google_drive", "google_contacts"];
      for (const provider of googleProviders) {
        await db
          .from("integrations")
          .update({ status: "revoked", updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("provider", provider);
      }
      // Delete the unusable token row
      await db.from("google_tokens").delete().eq("user_id", userId);
    }

    return null;
  }

  const tokens = await tokenResponse.json();

  const newExpiry = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();

  await db
    .from("google_tokens")
    .update({
      access_token: encrypt(tokens.access_token),
      token_expiry: newExpiry,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);

  return tokens.access_token;
}
