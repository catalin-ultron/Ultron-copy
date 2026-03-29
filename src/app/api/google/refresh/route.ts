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

  console.log("[Google Refresh] Auth check — header present:", !!authHeader, "token length:", accessToken?.length ?? 0);

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
    if (error) {
      console.error("[Google Refresh] Bearer token auth failed:", error.message);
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
    console.error("[Google Refresh] Cookie auth failed:", error.message);
  }
  return null;
}

/** GET — Authenticated endpoint for agents to retrieve a valid Google access token */
export async function GET(req: Request) {
  const startTime = Date.now();
  try {
    console.log("[Google Refresh] GET request received");
    console.log("[Google Refresh] Env check — SUPABASE_URL present:", !!supabaseUrl, "ANON_KEY present:", !!supabaseAnonKey);

    const auth = await getAuth(req);
    if (!auth) {
      console.warn("[Google Refresh] Authentication failed — no valid session");
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.log("[Google Refresh] Authenticated user:", auth.user.id.substring(0, 8));
    const refreshStart = Date.now();
    const accessToken = await refreshGoogleToken(auth.user.id);
    console.log("[Google Refresh] refreshGoogleToken result — token present:", !!accessToken, "token length:", accessToken?.length ?? 0, "duration:", Date.now() - refreshStart, "ms");

    if (!accessToken) {
      console.warn("[Google Refresh] No token found for user:", auth.user.id.substring(0, 8));
      return Response.json({ error: "No Google token found. Connect Google Workspace first." }, { status: 404 });
    }

    console.log("[Google Refresh] GET SUCCESS — user:", auth.user.id.substring(0, 8), "total duration:", Date.now() - startTime, "ms");
    return Response.json({ access_token: accessToken });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Refresh] GET EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ error: msg }, { status: 500 });
  }
}

/** POST — Internal endpoint for server-side token refresh by user_id */
export async function POST(req: Request) {
  const startTime = Date.now();
  try {
    console.log("[Google Refresh] POST request received");

    const body = await req.json();
    const userId = body.user_id;

    console.log("[Google Refresh] POST — user_id present:", !!userId, "user:", userId?.substring(0, 8) || "(none)");

    if (!userId) {
      console.warn("[Google Refresh] POST missing user_id");
      return Response.json({ error: "user_id required" }, { status: 400 });
    }

    const refreshStart = Date.now();
    const accessToken = await refreshGoogleToken(userId);
    console.log("[Google Refresh] refreshGoogleToken result — token present:", !!accessToken, "token length:", accessToken?.length ?? 0, "duration:", Date.now() - refreshStart, "ms");

    if (!accessToken) {
      console.error("[Google Refresh] POST failed to refresh — user:", userId.substring(0, 8));
      return Response.json({ error: "Failed to refresh token" }, { status: 500 });
    }

    console.log("[Google Refresh] POST SUCCESS — user:", userId.substring(0, 8), "total duration:", Date.now() - startTime, "ms");
    return Response.json({ access_token: accessToken });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Refresh] POST EXCEPTION:", msg, "duration:", Date.now() - startTime, "ms");
    return Response.json({ error: msg }, { status: 500 });
  }
}
