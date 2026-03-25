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

    const { db, user } = auth;

    // Check if user already has an OpenRouter key
    const { data: profile } = await db
      .from("profiles")
      .select("openrouter_key_id, openrouter_api_key")
      .eq("id", user.id)
      .single();

    if (profile?.openrouter_key_id && profile?.openrouter_api_key) {
      return Response.json({ message: "Already provisioned", key_id: profile.openrouter_key_id });
    }

    const provisioningKey = process.env.OPENROUTER_PROVISIONING_KEY;
    if (!provisioningKey) {
      return Response.json({ error: "OpenRouter provisioning not configured" }, { status: 503 });
    }

    // Create an OpenRouter API key for this user
    const orResponse = await fetch("https://openrouter.ai/api/v1/keys", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${provisioningKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: `ultron-${user.id}`,
        limit: 0,
      }),
    });

    if (!orResponse.ok) {
      const errText = await orResponse.text();
      console.error("[Credits Provision] OpenRouter error:", orResponse.status, errText);
      return Response.json({ error: "Failed to provision API key" }, { status: 502 });
    }

    const orData = await orResponse.json();
    const keyId = orData.data?.hash || orData.hash || orData.data?.id || orData.id;
    const keyString = orData.data?.key || orData.key;

    if (!keyId || !keyString) {
      console.error("[Credits Provision] Unexpected OpenRouter response:", JSON.stringify(orData));
      return Response.json({ error: "Invalid response from OpenRouter" }, { status: 502 });
    }

    // Save to profile
    const { error: updateError } = await db
      .from("profiles")
      .update({
        openrouter_key_id: keyId,
        openrouter_api_key: keyString,
      })
      .eq("id", user.id);

    if (updateError) {
      console.error("[Credits Provision] Profile update error:", updateError.message);
      return Response.json({ error: "Failed to save key" }, { status: 500 });
    }

    return Response.json({ message: "Provisioned", key_id: keyId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Credits Provision] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
