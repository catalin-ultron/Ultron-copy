import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const cookieStore = cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      }
    );

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === "add") {
      const { agent, text, tags = [], metadata = {} } = body;
      if (!text) {
        return Response.json({ error: "text is required" }, { status: 400 });
      }
      try {
        const { addMemory } = await import("@/lib/agentMemory");
        const memory = await addMemory(agent || "ULTRON", text, tags, metadata, session.user.id);
        return Response.json({ ok: true, memory });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return Response.json({ error: msg }, { status: 500 });
      }
    }

    if (action === "recent") {
      const { days = 30, limit = 100, agent } = body;
      try {
        const { recentMemories } = await import("@/lib/agentMemory");
        const memories = await recentMemories({ days, limit, agent, userId: session.user.id });
        return Response.json({ ok: true, memories });
      } catch {
        return Response.json({ ok: true, memories: [] });
      }
    }

    if (action === "search") {
      const { query, limit, agent, tags, threshold } = body;
      if (!query) {
        return Response.json({ error: "query is required" }, { status: 400 });
      }
      try {
        const { searchMemories } = await import("@/lib/agentMemory");
        const memories = await searchMemories(query, { limit, agent, tags, threshold, userId: session.user.id });
        return Response.json({ ok: true, memories });
      } catch {
        return Response.json({ ok: true, memories: [] });
      }
    }

    if (action === "delete") {
      const { id } = body;
      if (!id) {
        return Response.json({ error: "id is required" }, { status: 400 });
      }
      try {
        const { deleteMemory } = await import("@/lib/agentMemory");
        await deleteMemory(id, session.user.id);
        return Response.json({ ok: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return Response.json({ error: msg }, { status: 500 });
      }
    }

    return Response.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return Response.json({ error: msg }, { status: 500 });
  }
}
