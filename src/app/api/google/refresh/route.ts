export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { refreshGoogleToken } from "@/lib/google";
import type { SupabaseClient, User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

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

/** GET — Authenticated endpoint for agents to retrieve a valid Google access token */
export async function GET(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const accessToken = await refreshGoogleToken(auth.user.id);
    if (!accessToken) {
      return Response.json({ error: "No Google token found. Connect Google Workspace first." }, { status: 404 });
    }

    return Response.json({ access_token: accessToken });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Refresh] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

/** POST — Internal endpoint for server-side token refresh by user_id */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const userId = body.user_id;

    if (!userId) {
      return Response.json({ error: "user_id required" }, { status: 400 });
    }

    const accessToken = await refreshGoogleToken(userId);
    if (!accessToken) {
      return Response.json({ error: "Failed to refresh token" }, { status: 500 });
    }

    return Response.json({ access_token: accessToken });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Refresh] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
