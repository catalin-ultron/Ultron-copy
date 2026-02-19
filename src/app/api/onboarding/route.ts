import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

function generateWorkspaceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "UTR-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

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

// PATCH — update profile fields during onboarding steps (stored in user_metadata)
export async function PATCH(req: Request) {
  try {
    const auth = await getAuthClient(req);
    if (!auth) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { client: db } = auth;

    const body = await req.json();

    const allowed = [
      "full_name",
      "business_name",
      "business_description",
      "icp_description",
      "voice_tone",
      "platforms",
    ];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) updates[key] = body[key];
    }

    if (Object.keys(updates).length === 0) {
      return Response.json({ error: "No valid fields" }, { status: 400 });
    }

    // Store in user_metadata via Auth API (bypasses table permissions)
    const { error } = await db.auth.updateUser({ data: updates });
    if (error) {
      console.error("[Onboarding PATCH] updateUser failed:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Onboarding PATCH] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// POST — complete onboarding
export async function POST(req: Request) {
  try {
    const auth = await getAuthClient(req);
    if (!auth) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { client: db, user } = auth;

    // Generate workspace code if not already set
    const workspaceCode = user.user_metadata?.workspace_code || generateWorkspaceCode();

    // Mark onboarding complete in user_metadata (bypasses table permissions)
    const { error } = await db.auth.updateUser({
      data: {
        onboarding_completed: true,
        workspace_code: workspaceCode,
        plan: user.user_metadata?.plan || "free",
      },
    });

    if (error) {
      console.error("[Onboarding POST] updateUser failed:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Onboarding POST] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
