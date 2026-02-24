import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * GET /api/mc/content — UI reads content for the logged-in user.
 */
export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");
    if (!accessToken) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const anonClient = createClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error: authError } = await anonClient.auth.getUser(accessToken);
    if (authError || !user) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = createClient<any>(supabaseUrl, serviceRoleKey);
    const { data, error } = await admin
      .from("content")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return Response.json({ error: error.message }, { status: 500, headers: corsHeaders });
    }
    return Response.json({ items: data || [] }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[mc/content GET] Error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}

/**
 * POST /api/mc/content — Agent creates content via webhook auth.
 * Accepts flexible payloads: { agent, platform, content, title, ... }
 * Inserts into `content` table.
 */
export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    console.log(`[mc/content] hit by: ${body.agent || body.createdBy || "unknown"}, workspace: ${body.workspace_code}`);

    const agent = (body.agent || body.createdBy || "unknown") as string;
    const title = (body.title || `Content by ${agent}`) as string;
    const content = (body.content || body.description || body.body || "") as string;
    const platform = (body.platform || body.category || "general") as string;

    if (!content && !title) {
      return Response.json(
        { error: "content or title is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const { error: insertError } = await supabase.from("content").insert({
      user_id: userId,
      title,
      body: content,
      content_type: platform,
      status: "draft",
      metadata: {
        createdBy: agent,
        platform: body.platform || null,
        files: body.files || [],
      },
    });

    if (insertError) {
      console.error(`[mc/content] insert error:`, insertError.message);
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    console.log(`[mc/content] saved: "${title}" by ${agent} for user ${userId.substring(0, 8)}...`);
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[mc/content] Error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
