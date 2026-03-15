export const dynamic = "force-dynamic";

import { validatePortalToken } from "@/lib/portal-auth";
import type { PortalData } from "@/lib/supabase";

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

    const portal: PortalData = {
      client_name: deployment.client_name,
      client_company: deployment.client_company,
      status: deployment.status,
      credits_allocated: deployment.credits_allocated,
      credits_used: deployment.credits_used,
      warning_threshold: deployment.warning_threshold,
      payment_link_url: deployment.payment_link_url,
      payment_link_label: deployment.payment_link_label,
      depleted_at: deployment.depleted_at,
    };

    return Response.json({ portal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Portal GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
