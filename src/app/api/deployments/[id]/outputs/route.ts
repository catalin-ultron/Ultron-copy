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

// GET /api/deployments/[id]/outputs — list all outputs for this deployment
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
      .from("deployment_outputs")
      .select("*")
      .eq("deployment_id", id)
      .order("created_at", { ascending: false });

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ outputs: data || [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment Outputs GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// POST /api/deployments/[id]/outputs — create new output
export async function POST(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json();
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify deployment ownership
    const { data: dep } = await db
      .from("deployments")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!dep) return Response.json({ error: "Deployment not found" }, { status: 404 });

    const { title, output_type, body: outputBody, requires_approval, client_visible } = body;

    if (!title?.trim()) {
      return Response.json({ error: "Title is required" }, { status: 400 });
    }

    const { data: output, error } = await db
      .from("deployment_outputs")
      .insert({
        user_id: user.id,
        deployment_id: id,
        title: title.trim(),
        output_type: output_type || "text",
        body: outputBody?.trim() || null,
        requires_approval: requires_approval || false,
        approval_status: requires_approval ? "pending" : "none",
        client_visible: client_visible !== false,
        metadata: {},
      })
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });

    // Log activity
    await db.from("deployment_activity").insert({
      user_id: user.id,
      deployment_id: id,
      actor_type: "operator",
      action: "output.created",
      entity_type: "deployment_output",
      entity_id: output.id,
      detail: title.trim(),
      metadata: {},
      client_visible: client_visible !== false,
    });

    return Response.json({ output });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment Outputs POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
