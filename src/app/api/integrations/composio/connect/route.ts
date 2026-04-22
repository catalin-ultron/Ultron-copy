export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { initiateConnection, providerToToolkit } from "@/lib/composio";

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
  } catch { /* ignore */ }
  return null;
}

export async function GET(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const url = new URL(req.url);
    const provider = url.searchParams.get("provider");
    const returnTo = url.searchParams.get("returnTo") || "/dashboard/chat";
    const toolkit = providerToToolkit(provider || "");
    if (!toolkit) {
      return Response.json({ error: `Unsupported provider: ${provider}` }, { status: 400 });
    }

    const { data: profile } = await auth.db
      .from("profiles")
      .select("workspace_code")
      .eq("id", auth.user.id)
      .single();
    if (!profile?.workspace_code) {
      return Response.json({ error: "Missing workspace code" }, { status: 400 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;
    const callbackUrl = `${appUrl}/api/integrations/composio/callback?provider=${encodeURIComponent(provider!)}&returnTo=${encodeURIComponent(returnTo)}`;

    const { redirectUrl, connectedAccountId } = await initiateConnection({
      toolkit,
      userId: profile.workspace_code,
      callbackUrl,
    });

    console.log("[Composio Connect] Initiated", { provider, toolkit, user: auth.user.id.slice(0, 8), connectedAccountId });

    return Response.json({ url: redirectUrl, connectedAccountId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Composio Connect] ERROR:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
