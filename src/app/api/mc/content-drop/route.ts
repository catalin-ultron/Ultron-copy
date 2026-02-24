import { createClient } from "@supabase/supabase-js";
import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * GET /api/mc/content-drop
 * Reads content drops for the authenticated user (session auth).
 * Uses service role key to bypass RLS.
 */
export async function GET(req: Request) {
  try {
    // Session auth: Bearer token or cookie
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.replace("Bearer ", "");

    if (!accessToken) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    // Verify the token to get user ID
    const anonClient = createClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error: authError } = await anonClient.auth.getUser(accessToken);

    if (authError || !user) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    // Use service role to bypass RLS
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
    console.error("Content drop GET error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    const { title, description, category, createdBy, files } = body as {
      title: string;
      description: string;
      category: string;
      createdBy: string;
      files?: string[];
    };

    console.log(`[mc/content-drop] hit by: ${createdBy || "unknown"}, workspace: ${body.workspace_code}, title: "${title}"`);

    if (!title || !description || !category || !createdBy) {
      return Response.json(
        { error: "title, description, category, and createdBy are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const { error: insertError } = await supabase.from("content").insert({
      user_id: userId,
      title,
      body: description,
      content_type: category,
      status: "draft",
      metadata: {
        createdBy,
        files: files ?? [],
      },
    });

    if (insertError) {
      console.error(`[mc/content-drop] insert error:`, insertError.message);
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    console.log(`[mc/content-drop] saved: "${title}" by ${createdBy} for user ${userId.substring(0, 8)}...`);
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
