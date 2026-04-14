export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  updateShareLink,
  revokeShareLink,
  deleteShareLink,
  getLinkStats,
} from "@/lib/sharing";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function getUser(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");
  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return user.id;
  }
  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return user.id;
  return null;
}

function admin() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

// GET /api/share/[id] — get share link + stats
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUser(req);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const sb = admin();
  try {
    const { data: link } = await sb
      .from("shared_links")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!link) return Response.json({ error: "Not found" }, { status: 404 });

    const stats = await getLinkStats(sb, id, userId);
    return Response.json({ link, stats });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed" },
      { status: 500 }
    );
  }
}

// PATCH /api/share/[id] — update settings
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUser(req);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  try {
    const body = await req.json();
    const updated = await updateShareLink(admin(), id, userId, {
      name: body.name,
      password: body.password,
      expiresAt: body.expires_at ? new Date(body.expires_at) : undefined,
      expiresInDays: body.expires_in_days,
      emailProtected: body.email_protected,
      emailVerified: body.email_verified,
      allowList: body.allow_list,
      denyList: body.deny_list,
      allowDownload: body.allow_download,
      enableNotification: body.enable_notification,
      enableWatermark: body.enable_watermark,
      watermarkConfig: body.watermark_config,
      enableAgreement: body.enable_agreement,
      agreementId: body.agreement_id,
      maxViews: body.max_views,
      isArchived: body.is_archived,
    });
    return Response.json({ link: updated });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed" },
      { status: 500 }
    );
  }
}

// DELETE /api/share/[id] — revoke (soft) or ?hard=true (permanent)
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUser(req);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const hard = new URL(req.url).searchParams.get("hard") === "true";

  try {
    if (hard) await deleteShareLink(admin(), id, userId);
    else await revokeShareLink(admin(), id, userId);
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed" },
      { status: 500 }
    );
  }
}
