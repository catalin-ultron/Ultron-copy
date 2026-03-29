export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient, User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function getAuth(req: Request): Promise<{ db: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return { db: client, user };
  return null;
}

import { decrypt } from "@/lib/encryption";

/** Revoke Google token at Google's endpoint, then delete the DB row */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function revokeAndDeleteGoogleToken(adminDb: any, userId: string) {
  // Try to revoke the token with Google before deleting
  const { data: tokenRows } = await adminDb
    .from("google_tokens")
    .select("access_token, refresh_token")
    .eq("user_id", userId)
    .limit(1);

  const tokenRow = tokenRows?.[0] as { access_token?: string; refresh_token?: string } | undefined;

  if (tokenRow) {
    // Prefer revoking the refresh token (revokes all access), fall back to access token
    let tokenToRevoke: string | null = null;
    try {
      tokenToRevoke = tokenRow.refresh_token ? decrypt(tokenRow.refresh_token) : decrypt(tokenRow.access_token || "");
    } catch {
      // If decryption fails, skip revocation — don't send encrypted tokens to Google
      console.warn("[Google Disconnect] Could not decrypt token for revocation, skipping");
      tokenToRevoke = null;
    }

    if (tokenToRevoke) {
      try {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });
        console.log("[Google Disconnect] Token revoked at Google");
      } catch (revokeErr) {
        // Non-fatal — token may already be expired/revoked
        console.warn("[Google Disconnect] Token revocation failed (non-fatal):", revokeErr);
      }
    }
  }

  const { error: delTokenErr } = await adminDb.from("google_tokens").delete().eq("user_id", userId);
  if (delTokenErr) console.error("[Google Disconnect] Error deleting google_tokens:", delTokenErr.message);
}

export async function POST(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { user } = auth;

    // Use service role to bypass RLS - these rows were written server-side
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    // Check if disconnecting a specific service or all
    let body: { service?: string } = {};
    try { body = await req.json(); } catch { /* no body = disconnect all */ }

    const GOOGLE_PROVIDERS = ["gmail", "google_calendar", "google_drive", "google_contacts"];

    if (body.service) {
      // Disconnect a specific Google service
      const { error: delErr } = await adminDb.from("integrations").delete().eq("user_id", user.id).eq("provider", body.service);
      if (delErr) console.error("[Google Disconnect] Error deleting integration:", delErr.message);

      // Check if any Google services remain active — if not, clean up tokens too
      const { data: remaining } = await adminDb
        .from("integrations")
        .select("provider")
        .eq("user_id", user.id)
        .eq("status", "active")
        .in("provider", GOOGLE_PROVIDERS);

      if (!remaining || remaining.length === 0) {
        // No Google services left — revoke token and delete row
        await revokeAndDeleteGoogleToken(adminDb, user.id);
      }
    } else {
      // Disconnect everything — revoke + delete tokens + all Google integrations
      await revokeAndDeleteGoogleToken(adminDb, user.id);

      for (const provider of GOOGLE_PROVIDERS) {
        await adminDb.from("integrations").delete().eq("user_id", user.id).eq("provider", provider);
      }
    }

    return Response.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Disconnect] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
