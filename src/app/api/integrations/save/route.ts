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

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const {
      data: { user },
      error,
    } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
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
  try {
    const auth = await getAuth(req);
    if (!auth)
      return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { provider, api_key, metadata } = await req.json();

    if (!provider || !api_key) {
      return Response.json(
        { error: "provider and api_key are required" },
        { status: 400 }
      );
    }

    // Encrypt the API key server-side
    const encryptedKey = encrypt(api_key);

    // Use service role to bypass RLS for upsert
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);
    const now = new Date().toISOString();

    // Check if integration already exists for this user + provider
    const { data: existing } = await adminDb
      .from("integrations")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("provider", provider)
      .single();

    if (existing) {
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
        console.error("[integrations/save] Update error:", updateErr.message);
        return Response.json({ error: updateErr.message }, { status: 500 });
      }
    } else {
      const { error: insertErr } = await adminDb
        .from("integrations")
        .insert({
          user_id: auth.user.id,
          provider,
          api_key_encrypted: encryptedKey,
          status: "active",
          metadata: metadata || null,
          created_at: now,
          updated_at: now,
        });

      if (insertErr) {
        console.error("[integrations/save] Insert error:", insertErr.message);
        return Response.json({ error: insertErr.message }, { status: 500 });
      }
    }

    console.log(
      `[integrations/save] Saved ${provider} for user ${auth.user.id.substring(0, 8)}...`
    );

    return Response.json({ ok: true, provider, status: "active" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[integrations/save] Error:", msg);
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
  try {
    const auth = await getAuth(req);
    if (!auth)
      return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { provider } = await req.json();

    if (!provider) {
      return Response.json(
        { error: "provider is required" },
        { status: 400 }
      );
    }

    const adminDb = createClient(supabaseUrl, supabaseServiceKey);
    const now = new Date().toISOString();

    const { error: updateErr } = await adminDb
      .from("integrations")
      .update({
        api_key_encrypted: null,
        status: "invalid",
        metadata: null,
        updated_at: now,
      })
      .eq("user_id", auth.user.id)
      .eq("provider", provider);

    if (updateErr) {
      console.error("[integrations/save] Disconnect error:", updateErr.message);
      return Response.json({ error: updateErr.message }, { status: 500 });
    }

    console.log(
      `[integrations/save] Disconnected ${provider} for user ${auth.user.id.substring(0, 8)}...`
    );

    return Response.json({ ok: true, provider, status: "invalid" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[integrations/save] DELETE Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
