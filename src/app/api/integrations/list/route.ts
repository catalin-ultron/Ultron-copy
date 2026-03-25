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

export async function GET(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { user } = auth;

    // Use service role to bypass RLS - google_tokens and google integration rows
    // were written server-side by the OAuth callback
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    const { data: integrations, error: intErr } = await adminDb
      .from("integrations")
      .select("provider, status, metadata")
      .eq("user_id", user.id);

    if (intErr) console.error("[Integrations List] Error fetching integrations:", intErr.message);

    // Check if google is connected by looking for google_tokens
    // Use .limit(1) instead of .single() to avoid PGRST116 with duplicate rows
    const { data: googleTokenRows, error: gtErr } = await adminDb
      .from("google_tokens")
      .select("google_email")
      .eq("user_id", user.id)
      .limit(1);

    if (gtErr) {
      console.error("[Integrations List] Error fetching google_tokens:", gtErr.message);
    }

    const googleToken = googleTokenRows?.[0] ?? null;
    const googleConnected = !!googleToken;
    const googleEmail = googleToken?.google_email || null;

    console.log("[Integrations List] user:", user.id, "google_connected:", googleConnected, "google_email:", googleEmail, "integrations:", integrations?.length || 0);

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
    console.error("[Integrations List] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
