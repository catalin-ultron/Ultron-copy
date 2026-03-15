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
      .from("blueprints")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (error || !data) {
      return Response.json({ error: "Blueprint not found" }, { status: 404 });
    }

    return Response.json({ blueprint: data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Blueprint GET]", msg);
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
      .from("blueprints")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!existing) {
      return Response.json({ error: "Blueprint not found" }, { status: 404 });
    }

    const allowedFields = [
      "name", "description", "icon", "color", "mission", "role_behavior",
      "enabled_tools", "knowledge", "schedule_defaults", "output_rules",
      "approval_defaults", "client_variables",
    ];

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const field of allowedFields) {
      if (field in body) updates[field] = body[field];
    }

    const { data, error } = await db
      .from("blueprints")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ blueprint: data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Blueprint PATCH]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = createClient(supabaseUrl, supabaseServiceKey);

    const { data, error } = await db
      .from("blueprints")
      .update({ status: "archived", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .single();

    if (error || !data) {
      return Response.json({ error: "Blueprint not found" }, { status: 404 });
    }

    return Response.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Blueprint DELETE]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
