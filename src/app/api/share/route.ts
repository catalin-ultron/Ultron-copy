export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  createShareLink,
  listUserLinks,
  type ResourceType,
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

// GET /api/share — list user's share links
export async function GET(req: Request) {
  const userId = await getUser(req);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const resourceType = url.searchParams.get("resource_type") as ResourceType | null;
  const resourceId = url.searchParams.get("resource_id");
  const includeArchived = url.searchParams.get("include_archived") === "true";

  try {
    const links = await listUserLinks(admin(), userId, {
      resourceType: resourceType || undefined,
      resourceId: resourceId || undefined,
      includeArchived,
    });
    return Response.json({ links });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to list" },
      { status: 500 }
    );
  }
}

// POST /api/share — create a new share link
export async function POST(req: Request) {
  const userId = await getUser(req);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    if (!body.resource_type || !body.resource_id) {
      return Response.json(
        { error: "resource_type and resource_id are required" },
        { status: 400 }
      );
    }

    const result = await createShareLink(admin(), {
      userId,
      resourceType: body.resource_type,
      resourceId: String(body.resource_id),
      name: body.name,
      password: body.password,
      expiresInDays: body.expires_in_days,
      expiresAt: body.expires_at ? new Date(body.expires_at) : undefined,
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
      customSlug: body.custom_slug,
    });

    return Response.json({
      id: result.id,
      slug: result.slug,
      url: result.url,
      link: result.link,
    });
  } catch (err) {
    console.error("[Share] Create error:", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to create" },
      { status: 500 }
    );
  }
}
