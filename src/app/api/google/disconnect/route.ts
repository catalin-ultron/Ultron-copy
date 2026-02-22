export const dynamic = 'force-dynamic';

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

export async function POST(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { user } = auth;

    // Use service role to bypass RLS - these rows were written server-side
    const adminDb = createClient(supabaseUrl, supabaseServiceKey);

    // Delete google tokens
    const { error: delTokenErr } = await adminDb.from("google_tokens").delete().eq("user_id", user.id);
    if (delTokenErr) console.error("[Google Disconnect] Error deleting google_tokens:", delTokenErr.message);

    // Delete all google-related integrations (matches the 6 services created by callback)
    const googleProviders = ["gmail", "google_calendar", "google_drive", "google_docs", "google_sheets", "google_contacts"];
    for (const provider of googleProviders) {
      const { error: delErr } = await adminDb.from("integrations").delete().eq("user_id", user.id).eq("provider", provider);
      if (delErr) console.error(`[Google Disconnect] Error deleting integration ${provider}:`, delErr.message);
    }

    return Response.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Disconnect] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
