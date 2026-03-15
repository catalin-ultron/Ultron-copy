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

type RouteContext = { params: Promise<{ outputId: string }> };

// PATCH /api/approvals/[outputId] — approve or reject
export async function PATCH(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { outputId } = await context.params;
    const body = await req.json();
    const { action, note } = body as {
      action: "approved" | "rejected";
      note?: string;
    };

    if (!["approved", "rejected"].includes(action)) {
      return Response.json({ error: "Invalid action" }, { status: 400 });
    }

    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify ownership: output must belong to a deployment owned by this user
    const { data: output } = await db
      .from("deployment_outputs")
      .select("id, deployment_id, requires_approval, approval_status, title, deployments!inner(user_id)")
      .eq("id", outputId)
      .eq("deployments.user_id", user.id)
      .eq("requires_approval", true)
      .eq("approval_status", "pending")
      .single();

    if (!output) {
      return Response.json({ error: "Output not found or not pending" }, { status: 404 });
    }

    const now = new Date().toISOString();

    const { error: updateError } = await db
      .from("deployment_outputs")
      .update({
        approval_status: action,
        approved_by: "operator",
        approved_at: now,
        approval_note: note || null,
      })
      .eq("id", outputId);

    if (updateError) return Response.json({ error: updateError.message }, { status: 500 });

    // Log activity
    await db.from("deployment_activity").insert({
      user_id: user.id,
      deployment_id: output.deployment_id,
      actor_type: "operator",
      action: action === "approved" ? "output.approved" : "output.rejected",
      entity_type: "deployment_output",
      entity_id: outputId,
      detail: action === "approved"
        ? `Operator approved: ${(output as Record<string, unknown>).title || "output"}`
        : `Operator rejected: ${(output as Record<string, unknown>).title || "output"}${note ? ` — ${note}` : ""}`,
      metadata: {},
      client_visible: true,
    });

    return Response.json({ success: true, approval_status: action });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Approvals PATCH]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
