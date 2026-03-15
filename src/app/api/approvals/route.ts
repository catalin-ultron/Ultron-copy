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

// GET /api/approvals — all pending approval outputs across operator's deployments
export async function GET(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const db = createClient(supabaseUrl, supabaseServiceKey);

    const { data, error } = await db
      .from("deployment_outputs")
      .select("*, deployments!inner(client_name, client_company)")
      .eq("deployments.user_id", user.id)
      .eq("requires_approval", true)
      .eq("approval_status", "pending")
      .order("created_at", { ascending: false });

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ approvals: data || [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Approvals GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
