export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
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
    if (error) {
      console.error("[Google Auth] Bearer token auth failed:", error.message);
    }
  }

  try {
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
      console.error("[Google Auth] Cookie auth failed:", error.message);
    }
  } catch (cookieErr) {
    console.error("[Google Auth] Cookie parsing error:", cookieErr instanceof Error ? cookieErr.message : String(cookieErr));
  }

  return null;
}

// ─── Per-service scopes (incremental consent) ────────────────────────────────
// Login only grants openid+email+profile. Each service adds its own scopes
// via include_granted_scopes=true so Google merges them.

const SERVICE_SCOPES: Record<string, string[]> = {
  gmail: [
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/gmail.readonly",
  ],
  calendar: [
    "https://www.googleapis.com/auth/calendar",
    "https://www.googleapis.com/auth/calendar.events",
  ],
  drive: [
    "https://www.googleapis.com/auth/drive.readonly",
  ],
  contacts: [
    "https://www.googleapis.com/auth/contacts.readonly",
  ],
};

// Base scopes always included
const BASE_SCOPES = ["openid", "email", "profile"];

export async function GET(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) {
      return Response.json({ error: "Unauthorized — no valid session found. Make sure you're logged in." }, { status: 401 });
    }

    const clientId = process.env.GOOGLE_WORKSPACE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return Response.json({ error: "Google client not configured" }, { status: 503 });
    }

    // Determine which service scopes to request
    const url = new URL(req.url);
    const service = url.searchParams.get("service"); // gmail | calendar | drive | contacts | null
    const returnTo = url.searchParams.get("returnTo"); // optional: redirect back after OAuth
    const extraScopes = service && SERVICE_SCOPES[service] ? SERVICE_SCOPES[service] : [];
    const allScopes = [...BASE_SCOPES, ...extraScopes].join(" ");

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${new URL(req.url).protocol}//${new URL(req.url).host}`;
    const redirectUri = `${baseUrl}/api/google/callback`;

    // Encode service + returnTo in state so callback knows what was requested
    const stateObj: Record<string, string> = { userId: auth.user.id, service: service || "base" };
    if (returnTo) stateObj.returnTo = returnTo;
    const state = JSON.stringify(stateObj);
    const encodedState = Buffer.from(state).toString("base64url");

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: allScopes,
      access_type: "offline",
      prompt: "consent",
      state: encodedState,
      include_granted_scopes: "true",
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

    console.log("[Google Auth] Service:", service || "base", "Scopes:", allScopes, "User:", auth.user.id.substring(0, 8));

    return Response.json({ url: authUrl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Auth] EXCEPTION:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
