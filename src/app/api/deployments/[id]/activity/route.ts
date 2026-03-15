export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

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

// GET /api/deployments/[id]/activity — list all activity for this deployment
export async function GET(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify deployment ownership
    const { data: dep } = await db
      .from("deployments")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!dep) return Response.json({ error: "Deployment not found" }, { status: 404 });

    const { data, error } = await db
      .from("deployment_activity")
      .select("*")
      .eq("deployment_id", id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ activity: data || [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment Activity GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// POST /api/deployments/[id]/activity — log activity (session auth OR webhook auth)
export async function POST(req: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Try webhook auth first (agent callback)
    const secret = req.headers.get("x-webhook-secret");
    const isWebhook = secret === webhookSecret;

    let userId: string;

    if (isWebhook) {
      const { data: dep } = await db
        .from("deployments")
        .select("id, user_id")
        .eq("id", id)
        .single();
      if (!dep) return Response.json({ error: "Deployment not found" }, { status: 404 });
      userId = dep.user_id;
    } else {
      const user = await getUser(req);
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

      const { data: dep } = await db
        .from("deployments")
        .select("id")
        .eq("id", id)
        .eq("user_id", user.id)
        .single();
      if (!dep) return Response.json({ error: "Deployment not found" }, { status: 404 });
      userId = user.id;
    }

    const body = await req.json();
    const { action, detail, actor_type, client_visible, entity_type, entity_id } = body;

    if (!action?.trim() || !detail?.trim()) {
      return Response.json({ error: "action and detail are required" }, { status: 400 });
    }

    const { data, error } = await db
      .from("deployment_activity")
      .insert({
        user_id: userId,
        deployment_id: id,
        actor_type: actor_type || (isWebhook ? "agent" : "operator"),
        action: action.trim(),
        entity_type: entity_type || null,
        entity_id: entity_id || null,
        detail: detail.trim(),
        metadata: {},
        client_visible: client_visible !== false,
      })
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ activity: data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment Activity POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
