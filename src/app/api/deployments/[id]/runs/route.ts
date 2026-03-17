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

// GET /api/deployments/[id]/runs — list runs for this deployment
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
      .from("deployment_runs")
      .select("id, status, run_prompt, started_at, completed_at, error, credits_used, created_at")
      .eq("deployment_id", id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ runs: data || [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Runs GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
