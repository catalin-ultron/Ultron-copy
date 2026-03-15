export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { validatePortalToken } from "@/lib/portal-auth";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const deployment = await validatePortalToken(token);

    if (!deployment) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    const body = await req.json();
    const { output_id, action, note } = body as {
      output_id: string;
      action: "approved" | "rejected";
      note?: string;
    };

    if (!output_id || !["approved", "rejected"].includes(action)) {
      return Response.json({ error: "Invalid request" }, { status: 400 });
    }

    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify the output belongs to this deployment and is client-visible
    const { data: output } = await db
      .from("deployment_outputs")
      .select("id, requires_approval, approval_status")
      .eq("id", output_id)
      .eq("deployment_id", deployment.id)
      .eq("client_visible", true)
      .single();

    if (!output) {
      return Response.json({ error: "Output not found" }, { status: 404 });
    }

    if (!output.requires_approval || output.approval_status !== "pending") {
      return Response.json({ error: "Output is not pending approval" }, { status: 400 });
    }

    const now = new Date().toISOString();

    // Update the output
    const { error: updateError } = await db
      .from("deployment_outputs")
      .update({
        approval_status: action,
        approved_by: "client",
        approved_at: now,
        approval_note: note || null,
      })
      .eq("id", output_id);

    if (updateError) {
      return Response.json({ error: updateError.message }, { status: 500 });
    }

    // Log activity
    await db.from("deployment_activity").insert({
      user_id: deployment.user_id,
      deployment_id: deployment.id,
      actor_type: "client",
      action: action === "approved" ? "output.approved" : "output.rejected",
      entity_type: "deployment_output",
      entity_id: output_id,
      detail: action === "approved"
        ? "Client approved output"
        : `Client rejected output${note ? `: ${note}` : ""}`,
      metadata: {},
      client_visible: true,
    });

    return Response.json({ success: true, approval_status: action });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Portal Approve POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
