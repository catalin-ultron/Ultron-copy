import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function getAuthUser(req: Request) {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return user;
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (user && !error) return user;
  return null;
}

function getServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(supabaseUrl, key);
}

// GET — return the authenticated user's profile
export async function GET(req: Request) {
  try {
    const user = await getAuthUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const admin = getServiceClient();
    const { data: profile, error } = await admin
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (error) {
      console.error("[Profile GET] Error:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ profile });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Profile GET] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// PATCH — update profile fields
export async function PATCH(req: Request) {
  try {
    const user = await getAuthUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const admin = getServiceClient();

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

    const { data: profile, error } = await admin
      .from("profiles")
      .update(updates)
      .eq("id", user.id)
      .select("*")
      .single();

    if (error) {
      console.error("[Profile PATCH] Error:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ profile });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Profile PATCH] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
