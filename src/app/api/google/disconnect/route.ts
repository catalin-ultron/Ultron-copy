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

  console.log("[Google Disconnect] Auth check — header present:", !!authHeader, "token length:", accessToken?.length ?? 0);

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
    if (error) {
      console.error("[Google Disconnect] Bearer token auth failed:", error.message);
    }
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
  if (error) {
    console.error("[Google Disconnect] Cookie auth failed:", error.message);
  }
  return null;
}

import { decrypt } from "@/lib/encryption";

/** Revoke Google token at Google's endpoint, then delete the DB row */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function revokeAndDeleteGoogleToken(adminDb: any, userId: string) {
  console.log("[Google Disconnect] Revoking and deleting tokens — user:", userId.substring(0, 8));

  // Try to revoke the token with Google before deleting
  const { data: tokenRows, error: fetchErr } = await adminDb
    .from("google_tokens")
    .select("access_token, refresh_token")
    .eq("user_id", userId)
    .limit(1);

  if (fetchErr) {
    console.error("[Google Disconnect] Error fetching tokens for revocation:", fetchErr.message);
  }

  const tokenRow = tokenRows?.[0] as { access_token?: string; refresh_token?: string } | undefined;
  console.log("[Google Disconnect] Token row found:", !!tokenRow, "has access_token:", !!tokenRow?.access_token, "has refresh_token:", !!tokenRow?.refresh_token);

  if (tokenRow) {
    // Prefer revoking the refresh token (revokes all access), fall back to access token
    let tokenToRevoke: string | null = null;
    try {
      tokenToRevoke = tokenRow.refresh_token ? decrypt(tokenRow.refresh_token) : decrypt(tokenRow.access_token || "");
      console.log("[Google Disconnect] Decryption success — token length:", tokenToRevoke?.length ?? 0, "source:", tokenRow.refresh_token ? "refresh_token" : "access_token");
    } catch (decErr) {
      // If decryption fails, skip revocation — don't send encrypted tokens to Google
      console.warn("[Google Disconnect] Decryption FAILED — skipping revocation, error:", decErr instanceof Error ? decErr.message : String(decErr));
      tokenToRevoke = null;
    }

    if (tokenToRevoke) {
      try {
        const revokeStart = Date.now();
        const revokeRes = await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });
        console.log("[Google Disconnect] Token revoked at Google — status:", revokeRes.status, "duration:", Date.now() - revokeStart, "ms");
      } catch (revokeErr) {
        // Non-fatal — token may already be expired/revoked
        console.warn("[Google Disconnect] Token revocation failed (non-fatal):", revokeErr instanceof Error ? revokeErr.message : String(revokeErr));
      }
    }
  }

  const { error: delTokenErr } = await adminDb.from("google_tokens").delete().eq("user_id", userId);
  if (delTokenErr) {
    console.error("[Google Disconnect] Error deleting google_tokens:", delTokenErr.message, "code:", delTokenErr.code);
  } else {
    console.log("[Google Disconnect] google_tokens deleted for user:", userId.substring(0, 8));
  }
}

export async function POST(req: Request) {
  const startTime = Date.now();
  try {
    console.log("[Google Disconnect] POST request received");
    console.log("[Google Disconnect] Env check — SUPABASE_URL present:", !!supabaseUrl, "ANON_KEY present:", !!supabaseAnonKey, "SERVICE_KEY present:", !!supabaseServiceKey);

    const auth = await getAuth(req);
    if (!auth) {
      console.warn("[Google Disconnect] Authentication failed — no valid session");
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { user } = auth;
    console.log("[Google Disconnect] Authenticated user:", user.id.substring(0, 8));

    // Use service role to bypass RLS - these rows were written server-side
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    // Check if disconnecting a specific service or all
    let body: { service?: string } = {};
    try { body = await req.json(); } catch { /* no body = disconnect all */ }

    console.log("[Google Disconnect] Request — service:", body.service || "(all)", "user:", user.id.substring(0, 8));

    const GOOGLE_PROVIDERS = ["gmail", "google_calendar", "google_drive", "google_contacts"];

    if (body.service) {
      // Disconnect a specific Google service
      console.log("[Google Disconnect] Deleting specific integration — provider:", body.service, "user:", user.id.substring(0, 8));
      const { error: delErr } = await adminDb.from("integrations").delete().eq("user_id", user.id).eq("provider", body.service);
      if (delErr) {
        console.error("[Google Disconnect] Error deleting integration:", delErr.message, "code:", delErr.code);
      } else {
        console.log("[Google Disconnect] Integration deleted — provider:", body.service);
      }

      // Check if any Google services remain active — if not, clean up tokens too
      const { data: remaining } = await adminDb
        .from("integrations")
        .select("provider")
        .eq("user_id", user.id)
        .eq("status", "active")
        .in("provider", GOOGLE_PROVIDERS);

      console.log("[Google Disconnect] Remaining Google services:", remaining?.length ?? 0, "providers:", remaining?.map((r: { provider: string }) => r.provider).join(",") || "(none)");

      if (!remaining || remaining.length === 0) {
        // No Google services left — revoke token and delete row
        console.log("[Google Disconnect] No Google services remaining — revoking token");
        await revokeAndDeleteGoogleToken(adminDb, user.id);
      }
    } else {
      // Disconnect everything — revoke + delete tokens + all Google integrations
      console.log("[Google Disconnect] Disconnecting ALL Google services — user:", user.id.substring(0, 8));
      await revokeAndDeleteGoogleToken(adminDb, user.id);

      for (const provider of GOOGLE_PROVIDERS) {
        const { error: delErr } = await adminDb.from("integrations").delete().eq("user_id", user.id).eq("provider", provider);
        if (delErr) {
          console.error("[Google Disconnect] Error deleting integration:", provider, "error:", delErr.message);
        } else {
          console.log("[Google Disconnect] Deleted integration:", provider);
        }
      }
    }

    console.log("[Google Disconnect] SUCCESS — service:", body.service || "(all)", "user:", user.id.substring(0, 8), "duration:", Date.now() - startTime, "ms");
    return Response.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Disconnect] EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ error: msg }, { status: 500 });
  }
}
