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

  console.log("[Integration List] Auth check — header present:", !!authHeader, "token length:", accessToken?.length ?? 0);

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
    if (error) {
      console.error("[Integration List] Bearer token auth failed:", error.message);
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
    console.error("[Integration List] Cookie auth failed:", error.message);
  }
  return null;
}

export async function GET(req: Request) {
  const startTime = Date.now();
  try {
    console.log("[Integration List] GET request received");
    console.log("[Integration List] Env check — SUPABASE_URL present:", !!supabaseUrl, "ANON_KEY present:", !!supabaseAnonKey, "SERVICE_KEY present:", !!supabaseServiceKey);

    const auth = await getAuth(req);
    if (!auth) {
      console.warn("[Integration List] Authentication failed — no valid session");
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { user } = auth;
    console.log("[Integration List] Authenticated user:", user.id.substring(0, 8));

    // Use service role to bypass RLS - google_tokens and google integration rows
    // were written server-side by the OAuth callback
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    console.log("[Integration List] Fetching integrations for user:", user.id.substring(0, 8));
    const intQueryStart = Date.now();
    const { data: integrations, error: intErr } = await adminDb
      .from("integrations")
      .select("provider, status, metadata")
      .eq("user_id", user.id);

    console.log("[Integration List] Integrations query — count:", integrations?.length ?? 0, "error:", intErr?.message || "(none)", "duration:", Date.now() - intQueryStart, "ms");
    if (intErr) console.error("[Integration List] Error fetching integrations:", intErr.message, "code:", intErr.code);

    // Check if google is connected by looking for google_tokens
    // Use .limit(1) instead of .single() to avoid PGRST116 with duplicate rows
    const gtQueryStart = Date.now();
    const { data: googleTokenRows, error: gtErr } = await adminDb
      .from("google_tokens")
      .select("google_email")
      .eq("user_id", user.id)
      .limit(1);

    console.log("[Integration List] Google tokens query — rows:", googleTokenRows?.length ?? 0, "error:", gtErr?.message || "(none)", "duration:", Date.now() - gtQueryStart, "ms");
    if (gtErr) {
      console.error("[Integration List] Error fetching google_tokens:", gtErr.message, "code:", gtErr.code);
    }

    const googleToken = googleTokenRows?.[0] ?? null;
    const googleConnected = !!googleToken;
    const googleEmail = googleToken?.google_email || null;

    const providers = (integrations || []).map((i) => i.provider);
    console.log("[Integration List] user:", user.id.substring(0, 8), "google_connected:", googleConnected, "google_email:", googleEmail, "integrations:", integrations?.length || 0, "providers:", providers.join(","), "duration:", Date.now() - startTime, "ms");

    const result = (integrations || []).map((i) => ({
      provider: i.provider,
      status: i.status,
      metadata: i.metadata || null,
      google_email: ["gmail", "google_calendar", "google_drive", "google_docs", "google_sheets", "google_contacts"].includes(i.provider)
        ? googleEmail
        : undefined,
    }));

    return Response.json({
      integrations: result,
      google_connected: googleConnected,
      google_email: googleEmail,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Integration List] EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ error: msg }, { status: 500 });
  }
}
