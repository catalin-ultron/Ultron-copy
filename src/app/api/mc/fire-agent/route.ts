import { createClient } from "@supabase/supabase-js";
import { ARCHETYPES, fireAgentCronJobs } from "@/lib/cron-config";

export const runtime = "edge";

/**
 * POST /api/mc/fire-agent
 * Fires a single agent cron job immediately. Called from client-side
 * after Quick Task creation so agents pick up new tasks instantly.
 * Auth: Supabase session cookie.
 */
export async function POST(req: Request) {
  try {
    const { assignee } = (await req.json()) as { assignee?: string };
    if (!assignee) {
      return Response.json({ error: "assignee required" }, { status: 400 });
    }

    // Verify user is authenticated via Supabase cookie
    const cookie = req.headers.get("cookie") || "";
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { global: { headers: { cookie } } }
    );
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const archetype = assignee.toLowerCase();
    if (ARCHETYPES[archetype]) {
      fireAgentCronJobs([archetype]);
    }

    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
