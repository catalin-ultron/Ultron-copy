export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { validatePortalToken } from "@/lib/portal-auth";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const deployment = await validatePortalToken(token);

    if (!deployment) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    const db = createClient(supabaseUrl, supabaseServiceKey);

    const { data, error } = await db
      .from("deployment_outputs")
      .select("id, title, output_type, body, file_url, requires_approval, approval_status, approved_by, approved_at, approval_note, created_at")
      .eq("deployment_id", deployment.id)
      .eq("client_visible", true)
      .order("created_at", { ascending: false });

    if (error) return Response.json({ error: error.message }, { status: 500 });

    return Response.json({ outputs: data || [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Portal Outputs GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
