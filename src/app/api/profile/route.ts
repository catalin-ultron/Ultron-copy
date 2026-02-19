import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function getAuthClient(req: Request): Promise<{ client: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { client, user };
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return { client, user };
  return null;
}

function buildProfileFromMetadata(user: User) {
  const m = user.user_metadata || {};
  return {
    id: user.id,
    full_name: m.full_name || null,
    business_name: m.business_name || null,
    business_description: m.business_description || null,
    icp_description: m.icp_description || null,
    platforms: m.platforms || null,
    voice_tone: m.voice_tone || null,
    voice_samples: m.voice_samples || null,
    business_profile: m.business_profile || null,
    workspace_code: m.workspace_code || null,
    plan: m.plan || "free",
    onboarding_completed: m.onboarding_completed || false,
    stripe_customer_id: m.stripe_customer_id || null,
    stripe_subscription_id: m.stripe_subscription_id || null,
    created_at: user.created_at,
    updated_at: m.updated_at || user.updated_at || user.created_at,
  };
}

// GET — return the authenticated user's profile from user_metadata
export async function GET(req: Request) {
  try {
    const auth = await getAuthClient(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const profile = buildProfileFromMetadata(auth.user);
    return Response.json({ profile });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Profile GET] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// PATCH — update profile fields via user_metadata
export async function PATCH(req: Request) {
  try {
    const auth = await getAuthClient(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { client: db } = auth;
    const body = await req.json();

    const allowed = [
      "full_name", "business_name", "business_description",
      "icp_description", "voice_tone", "platforms", "updated_at",
    ];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) updates[key] = body[key];
    }

    if (Object.keys(updates).length === 0) {
      return Response.json({ error: "No valid fields" }, { status: 400 });
    }

    const { data, error } = await db.auth.updateUser({ data: updates });
    if (error) {
      console.error("[Profile PATCH] Error:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    const profile = buildProfileFromMetadata(data.user);
    return Response.json({ profile });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Profile PATCH] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
