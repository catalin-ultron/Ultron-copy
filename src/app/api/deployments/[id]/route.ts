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

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = createClient(supabaseUrl, supabaseServiceKey);

    const { data, error } = await db
      .from("deployments")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (error || !data) {
      return Response.json({ error: "Deployment not found" }, { status: 404 });
    }

    // Fetch linked blueprint
    let blueprint = null;
    if (data.blueprint_id) {
      const { data: bp } = await db
        .from("blueprints")
        .select("id, name, icon, color, mission")
        .eq("id", data.blueprint_id)
        .single();
      blueprint = bp;
    }

    return Response.json({ deployment: { ...data, blueprint } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json();
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify ownership
    const { data: existing } = await db
      .from("deployments")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!existing) {
      return Response.json({ error: "Deployment not found" }, { status: 404 });
    }

    const allowedFields = [
      "blueprint_id",
      "client_name", "client_email", "client_company",
      "variable_overrides", "tool_overrides", "approval_overrides",
      "schedule_overrides", "status", "credits_allocated",
      "warning_threshold", "payment_link_url", "payment_link_label",
      "share_token_active",
    ];

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const field of allowedFields) {
      if (field in body) updates[field] = body[field];
    }

    const { data, error } = await db
      .from("deployments")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ deployment: data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment PATCH]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
