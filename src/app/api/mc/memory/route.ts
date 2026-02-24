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

    // auth.body already has the parsed JSON — req body stream was consumed
    // by authenticateMcRequest, so req.clone().json() would fail.
    const body = auth.body;
    const { action } = body as { action: string };

    if (action === "add") {
      const agent = body.agent as string | undefined;
      const text = body.text as string | undefined;
      const tags = body.tags as string[] | undefined;
      const metadata = body.metadata as Record<string, unknown> | undefined;
      if (!agent || !text) {
        return Response.json(
          { error: "agent and text are required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const { addMemory } = await import("@/lib/agentMemory");
      const memory = await addMemory(agent, text, tags || [], metadata || {}, auth.userId);
      return Response.json({ ok: true, memory }, { headers: corsHeaders });
    }

    if (action === "search") {
      const { query, limit, agent, tags, threshold } = body as Record<string, unknown>;
      if (!query) {
        return Response.json(
          { error: "query is required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const { searchMemories } = await import("@/lib/agentMemory");
      const memories = await searchMemories(query as string, {
        limit: limit as number | undefined,
        agent: agent as string | undefined,
        tags: tags as string[] | undefined,
        threshold: threshold as number | undefined,
        userId: auth.userId,
      });
      return Response.json({ ok: true, memories }, { headers: corsHeaders });
    }

    if (action === "recent") {
      const { recentMemories } = await import("@/lib/agentMemory");
      const memories = await recentMemories({
        days: body.days as number | undefined,
        limit: body.limit as number | undefined,
        agent: body.agent as string | undefined,
        userId: auth.userId,
      });
      return Response.json({ ok: true, memories }, { headers: corsHeaders });
    }

    if (action === "delete") {
      const id = body.id as string | undefined;
      if (!id) {
        return Response.json(
          { error: "id is required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const { deleteMemory } = await import("@/lib/agentMemory");
      await deleteMemory(id, auth.userId);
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
