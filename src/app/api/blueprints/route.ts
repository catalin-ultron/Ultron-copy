export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function getUser(req: Request): Promise<User | null> {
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
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return user;
  return null;
}

export async function GET(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const db = createClient(supabaseUrl, supabaseServiceKey);
    const { data, error } = await db
      .from("blueprints")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ blueprints: data ?? [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Blueprints GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    // Plan gate: require Max tier
    const db = createClient(supabaseUrl, supabaseServiceKey);
    const { data: profile } = await db
      .from("profiles")
      .select("plan")
      .eq("id", user.id)
      .single();

    if (!profile || profile.plan === "free") {
      return Response.json(
        { error: "Blueprint creation requires a Max plan" },
        { status: 403 }
      );
    }

    const body = await req.json();

    const blueprint = {
      user_id: user.id,
      name: body.name || "Untitled Blueprint",
      description: body.description || "",
      icon: body.icon || null,
      color: body.color || null,
      mission: body.mission || "",
      role_behavior: body.role_behavior || "",
      enabled_tools: body.enabled_tools || [],
      knowledge: body.knowledge || [],
      schedule_defaults: body.schedule_defaults || {},
      output_rules: body.output_rules || "",
      approval_defaults: body.approval_defaults || "none",
      client_variables: body.client_variables || [],
      status: "active",
      deployment_count: 0,
    };

    const { data, error } = await db
      .from("blueprints")
      .insert(blueprint)
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ blueprint: data }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Blueprints POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
