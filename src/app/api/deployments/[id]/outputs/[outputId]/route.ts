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

type RouteContext = { params: Promise<{ id: string; outputId: string }> };

// PATCH /api/deployments/[id]/outputs/[outputId] — update output
export async function PATCH(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id, outputId } = await context.params;
    const body = await req.json();
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify ownership chain
    const { data: output } = await db
      .from("deployment_outputs")
      .select("id, deployments!inner(user_id)")
      .eq("id", outputId)
      .eq("deployment_id", id)
      .eq("deployments.user_id", user.id)
      .single();

    if (!output) return Response.json({ error: "Output not found" }, { status: 404 });

    const allowedFields = ["title", "output_type", "body", "requires_approval", "client_visible"];
    const updates: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (field in body) updates[field] = body[field];
    }

    if (Object.keys(updates).length === 0) {
      return Response.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const { data, error } = await db
      .from("deployment_outputs")
      .update(updates)
      .eq("id", outputId)
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ output: data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment Output PATCH]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// DELETE /api/deployments/[id]/outputs/[outputId] — delete output
export async function DELETE(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id, outputId } = await context.params;
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify ownership chain
    const { data: output } = await db
      .from("deployment_outputs")
      .select("id, deployments!inner(user_id)")
      .eq("id", outputId)
      .eq("deployment_id", id)
      .eq("deployments.user_id", user.id)
      .single();

    if (!output) return Response.json({ error: "Output not found" }, { status: 404 });

    const { error } = await db
      .from("deployment_outputs")
      .delete()
      .eq("id", outputId);

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Deployment Output DELETE]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
