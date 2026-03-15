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

    // Fetch deployments
    const { data: deployments, error } = await db
      .from("deployments")
      .select("*")
      .eq("user_id", user.id)
      .neq("status", "archived")
      .order("created_at", { ascending: false });

    if (error) return Response.json({ error: error.message }, { status: 500 });

    // Fetch linked blueprints for display
    const blueprintIds = Array.from(new Set(
      (deployments ?? [])
        .map((d: Record<string, unknown>) => d.blueprint_id as string | null)
        .filter((id): id is string => Boolean(id))
    ));

    let blueprintMap: Record<string, Record<string, unknown>> = {};
    if (blueprintIds.length > 0) {
      const { data: blueprints } = await db
        .from("blueprints")
        .select("id, name, icon, color, mission")
        .in("id", blueprintIds);

      if (blueprints) {
        blueprintMap = Object.fromEntries(
          blueprints.map((b: Record<string, unknown>) => [b.id as string, b])
        );
      }
    }

    const enriched = (deployments ?? []).map((d: Record<string, unknown>) => ({
      ...d,
      blueprint: d.blueprint_id ? blueprintMap[d.blueprint_id as string] ?? null : null,
    }));

    return Response.json({ deployments: enriched });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployments GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Plan gate
    const { data: profile } = await db
      .from("profiles")
      .select("plan")
      .eq("id", user.id)
      .single();

    if (!profile || profile.plan === "free") {
      return Response.json(
        { error: "Deployment creation requires a Max plan" },
        { status: 403 }
      );
    }

    const body = await req.json();

    // Verify blueprint ownership if provided
    if (body.blueprint_id) {
      const { data: bp } = await db
        .from("blueprints")
        .select("id")
        .eq("id", body.blueprint_id)
        .eq("user_id", user.id)
        .eq("status", "active")
        .single();

      if (!bp) {
        return Response.json({ error: "Blueprint not found" }, { status: 404 });
      }
    }

    const deployment = {
      user_id: user.id,
      blueprint_id: body.blueprint_id || null,
      request_id: null,
      client_name: body.client_name || "Unnamed Client",
      client_email: body.client_email || null,
      client_company: body.client_company || null,
      variable_overrides: body.variable_overrides || {},
      tool_overrides: body.tool_overrides || null,
      approval_overrides: body.approval_overrides || null,
      schedule_overrides: body.schedule_overrides || null,
      status: "draft",
      credits_allocated: body.credits_allocated || 0,
      credits_used: 0,
      warning_threshold: body.warning_threshold || 20,
      payment_link_url: body.payment_link_url || null,
      payment_link_label: body.payment_link_label || "Add Credits",
    };

    const { data, error } = await db
      .from("deployments")
      .insert(deployment)
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });

    // Increment blueprint deployment count
    if (body.blueprint_id) {
      await db.rpc("increment_deployment_count", {
        blueprint_id: body.blueprint_id,
      }).then(({ error: rpcErr }) => {
        // Fallback: manual increment if RPC doesn't exist
        if (rpcErr) {
          return db
            .from("blueprints")
            .select("deployment_count")
            .eq("id", body.blueprint_id)
            .single()
            .then(({ data: bp }) => {
              if (bp) {
                return db
                  .from("blueprints")
                  .update({ deployment_count: (bp.deployment_count ?? 0) + 1 })
                  .eq("id", body.blueprint_id);
              }
            });
        }
      });
    }

    return Response.json({ deployment: data }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployments POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
