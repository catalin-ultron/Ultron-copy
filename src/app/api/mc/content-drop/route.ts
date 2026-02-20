import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "edge";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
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
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
