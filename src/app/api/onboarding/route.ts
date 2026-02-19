import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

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

// PATCH — update profile fields during onboarding steps
export async function PATCH(req: Request) {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const admin = getServiceClient();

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

    // Ensure profile exists (upsert)
    const { data: existing } = await admin
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .single();

    if (!existing) {
      const { error: insertError } = await admin.from("profiles").insert({
        id: user.id,
        full_name: user.user_metadata?.full_name || null,
        plan: "free",
        workspace_code: generateWorkspaceCode(),
        onboarding_completed: false,
        ...updates,
      });
      if (insertError) {
        console.error("[Onboarding PATCH] Insert failed:", insertError.message);
        return Response.json({ error: insertError.message }, { status: 500 });
      }
      return Response.json({ ok: true });
    }

    const { error } = await admin
      .from("profiles")
      .update(updates)
      .eq("id", user.id);

    if (error) {
      console.error("[Onboarding PATCH] Update failed:", error.message);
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
    const user = await getAuthUser(req);
    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = getServiceClient();

    // Ensure profile exists
    const { data: existing } = await admin
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .single();

    if (!existing) {
      const { error: insertError } = await admin.from("profiles").insert({
        id: user.id,
        full_name: user.user_metadata?.full_name || null,
        plan: "free",
        workspace_code: generateWorkspaceCode(),
        onboarding_completed: true,
      });
      if (insertError) {
        console.error("[Onboarding POST] Insert failed:", insertError.message);
        return Response.json({ error: insertError.message }, { status: 500 });
      }
      return Response.json({ ok: true });
    }

    const { error } = await admin
      .from("profiles")
      .update({ onboarding_completed: true })
      .eq("id", user.id);

    if (error) {
      console.error("[Onboarding POST] Complete failed:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Onboarding POST] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
