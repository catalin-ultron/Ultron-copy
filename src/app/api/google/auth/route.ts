export const dynamic = 'force-dynamic';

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

const SCOPES = [
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://mail.google.com/",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/contacts",
].join(" ");

export async function GET(req: Request) {
  try {
    console.log("[Google Auth] === Starting OAuth flow ===");
    console.log("[Google Auth] Request URL:", req.url);

    // Log env var presence (never values)
    const clientIdSource = process.env.GOOGLE_WORKSPACE_CLIENT_ID ? "GOOGLE_WORKSPACE_CLIENT_ID" : process.env.GOOGLE_CLIENT_ID ? "GOOGLE_CLIENT_ID" : "MISSING";
    const clientSecretSource = process.env.GOOGLE_WORKSPACE_CLIENT_SECRET ? "GOOGLE_WORKSPACE_CLIENT_SECRET" : process.env.GOOGLE_CLIENT_SECRET ? "GOOGLE_CLIENT_SECRET" : "MISSING";
    console.log("[Google Auth] Client ID source:", clientIdSource);
    console.log("[Google Auth] Client Secret source:", clientSecretSource);
    console.log("[Google Auth] ENCRYPTION_SECRET set:", !!process.env.ENCRYPTION_SECRET);
    console.log("[Google Auth] Auth header present:", !!req.headers.get("authorization"));

    const auth = await getAuth(req);
    if (!auth) {
      console.error("[Google Auth] FAILED: No authenticated user. Auth header present:", !!req.headers.get("authorization"));
      return Response.json({ error: "Unauthorized — no valid session found. Make sure you're logged in." }, { status: 401 });
    }

    console.log("[Google Auth] Authenticated user:", auth.user.id, "email:", auth.user.email);

    const clientId = process.env.GOOGLE_WORKSPACE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      console.error("[Google Auth] FAILED: Neither GOOGLE_WORKSPACE_CLIENT_ID nor GOOGLE_CLIENT_ID is set");
      return Response.json({ error: "Google client not configured" }, { status: 503 });
    }

    const redirectUri = "https://app.51ultron.com/api/google/callback";
    console.log("[Google Auth] Redirect URI:", redirectUri);
    console.log("[Google Auth] Client ID (first 10 chars):", clientId.substring(0, 10) + "...");

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES,
      access_type: "offline",
      prompt: "consent",
      state: auth.user.id,
    });

    const url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

    console.log("[Google Auth] SUCCESS: Generated auth URL, redirecting user");
    console.log("[Google Auth] Scopes requested:", SCOPES);

    return Response.json({ url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.error("[Google Auth] EXCEPTION:", msg);
    if (stack) console.error("[Google Auth] Stack:", stack);
    return Response.json({ error: msg }, { status: 500 });
  }
}
