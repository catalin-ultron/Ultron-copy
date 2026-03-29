export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { encrypt } from "@/lib/encryption";
import type { SupabaseClient, User } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function getAuth(
  req: Request
): Promise<{ db: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  console.log("[Integration Save] Auth check — header present:", !!authHeader, "token length:", accessToken?.length ?? 0);

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const {
      data: { user },
      error,
    } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
    if (error) {
      console.error("[Integration Save] Bearer token auth failed:", error.message);
    }
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (user && !error) return { db: client, user };
  if (error) {
    console.error("[Integration Save] Cookie auth failed:", error.message);
  }
  return null;
}

/**
 * POST /api/integrations/save
 *
 * Encrypts an API key with AES-256-GCM and upserts into the integrations table.
 *
 * Body: { provider, api_key, metadata? }
 * Returns: { ok, provider, status }
 */
export async function POST(req: Request) {
  const startTime = Date.now();
  try {
    console.log("[Integration Save] POST request received");
    console.log("[Integration Save] Env check — SUPABASE_URL present:", !!supabaseUrl, "ANON_KEY present:", !!supabaseAnonKey, "SERVICE_KEY present:", !!supabaseServiceKey);

    const auth = await getAuth(req);
    if (!auth) {
      console.warn("[Integration Save] Authentication failed — no valid session");
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = auth.user.id;
    console.log("[Integration Save] Authenticated user:", userId.substring(0, 8));

    const { provider, api_key, metadata } = await req.json();

    console.log("[Integration Save] Request body — provider:", provider, "api_key present:", !!api_key, "api_key length:", api_key?.length ?? 0, "metadata present:", !!metadata);

    if (!provider || !api_key) {
      console.warn("[Integration Save] Missing required fields — provider:", !!provider, "api_key:", !!api_key);
      return Response.json(
        { error: "provider and api_key are required" },
        { status: 400 }
      );
    }

    // Encrypt the API key server-side
    console.log("[Integration Save] Encrypting API key for provider:", provider);
    let encryptedKey: string;
    try {
      encryptedKey = encrypt(api_key);
      console.log("[Integration Save] Encryption success — encrypted length:", encryptedKey.length);
    } catch (encErr) {
      console.error("[Integration Save] Encryption FAILED:", encErr instanceof Error ? encErr.message : String(encErr));
      return Response.json({ error: "Failed to encrypt API key" }, { status: 500 });
    }

    // Use service role to bypass RLS for upsert
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);
    const now = new Date().toISOString();

    // Check if integration already exists for this user + provider
    console.log("[Integration Save] Checking for existing integration — user:", userId.substring(0, 8), "provider:", provider);
    const { data: existing, error: selectErr } = await adminDb
      .from("integrations")
      .select("id")
      .eq("user_id", userId)
      .eq("provider", provider)
      .single();

    if (selectErr && selectErr.code !== "PGRST116") {
      console.error("[Integration Save] DB select error:", selectErr.message, "code:", selectErr.code);
    }

    if (existing) {
      console.log("[Integration Save] Updating existing integration — id:", existing.id, "provider:", provider);
      const { error: updateErr } = await adminDb
        .from("integrations")
        .update({
          api_key_encrypted: encryptedKey,
          status: "active",
          metadata: metadata || null,
          updated_at: now,
        })
        .eq("id", existing.id);

      if (updateErr) {
        console.error("[Integration Save] Update FAILED:", updateErr.message, "code:", updateErr.code);
        return Response.json({ error: updateErr.message }, { status: 500 });
      }
      console.log("[Integration Save] Update success — provider:", provider, "user:", userId.substring(0, 8));
    } else {
      console.log("[Integration Save] Inserting new integration — provider:", provider, "user:", userId.substring(0, 8));
      const { error: insertErr } = await adminDb
        .from("integrations")
        .insert({
          user_id: userId,
          provider,
          api_key_encrypted: encryptedKey,
          status: "active",
          metadata: metadata || null,
          created_at: now,
          updated_at: now,
        });

      if (insertErr) {
        console.error("[Integration Save] Insert FAILED:", insertErr.message, "code:", insertErr.code);
        return Response.json({ error: insertErr.message }, { status: 500 });
      }
      console.log("[Integration Save] Insert success — provider:", provider, "user:", userId.substring(0, 8));
    }

    console.log(
      `[Integration Save] SUCCESS — saved ${provider} for user ${userId.substring(0, 8)} — duration: ${Date.now() - startTime}ms`
    );

    return Response.json({ ok: true, provider, status: "active" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Integration Save] EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ error: msg }, { status: 500 });
  }
}

/**
 * DELETE /api/integrations/save
 *
 * Disconnects an integration by clearing the key and setting status to "invalid".
 *
 * Body: { provider }
 * Returns: { ok, provider, status }
 */
export async function DELETE(req: Request) {
  const startTime = Date.now();
  try {
    console.log("[Integration Save] DELETE request received");

    const auth = await getAuth(req);
    if (!auth) {
      console.warn("[Integration Save] DELETE auth failed — no valid session");
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = auth.user.id;
    console.log("[Integration Save] DELETE authenticated user:", userId.substring(0, 8));

    const { provider } = await req.json();

    console.log("[Integration Save] DELETE request — provider:", provider, "user:", userId.substring(0, 8));

    if (!provider) {
      console.warn("[Integration Save] DELETE missing provider");
      return Response.json(
        { error: "provider is required" },
        { status: 400 }
      );
    }

    const adminDb = createClient(supabaseUrl, supabaseServiceKey);
    const now = new Date().toISOString();

    console.log("[Integration Save] Disconnecting integration — provider:", provider, "user:", userId.substring(0, 8));
    const { error: updateErr } = await adminDb
      .from("integrations")
      .update({
        api_key_encrypted: null,
        status: "invalid",
        metadata: null,
        updated_at: now,
      })
      .eq("user_id", userId)
      .eq("provider", provider);

    if (updateErr) {
      console.error("[Integration Save] Disconnect FAILED:", updateErr.message, "code:", updateErr.code);
      return Response.json({ error: updateErr.message }, { status: 500 });
    }

    console.log(
      `[Integration Save] DISCONNECTED ${provider} for user ${userId.substring(0, 8)} — duration: ${Date.now() - startTime}ms`
    );

    return Response.json({ ok: true, provider, status: "invalid" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Integration Save] DELETE EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ error: msg }, { status: 500 });
  }
}
