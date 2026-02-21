import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";

export const runtime = "nodejs";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }

    const body = await req.clone().json();
    const { action } = body;

    if (action === "add") {
      const { agent, text, tags, metadata } = body;
      if (!agent || !text) {
        return Response.json(
          { error: "agent and text are required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const { addMemory } = await import("@/lib/agentMemory");
      const memory = await addMemory(agent, text, tags || [], metadata || {});
      return Response.json({ ok: true, memory }, { headers: corsHeaders });
    }

    if (action === "search") {
      const { query, limit, agent, tags, threshold } = body;
      if (!query) {
        return Response.json(
          { error: "query is required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const { searchMemories } = await import("@/lib/agentMemory");
      const memories = await searchMemories(query, { limit, agent, tags, threshold });
      return Response.json({ ok: true, memories }, { headers: corsHeaders });
    }

    if (action === "recent") {
      const { days, limit, agent } = body;
      const { recentMemories } = await import("@/lib/agentMemory");
      const memories = await recentMemories({ days, limit, agent });
      return Response.json({ ok: true, memories }, { headers: corsHeaders });
    }

    if (action === "delete") {
      const { id } = body;
      if (!id) {
        return Response.json(
          { error: "id is required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const { deleteMemory } = await import("@/lib/agentMemory");
      await deleteMemory(id);
      return Response.json({ ok: true }, { headers: corsHeaders });
    }

    return Response.json(
      { error: "Invalid action. Use: add, search, recent, delete" },
      { status: 400, headers: corsHeaders }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC memory error:", msg);
    return Response.json({ error: msg }, { status: 500, headers: corsHeaders });
  }
}
