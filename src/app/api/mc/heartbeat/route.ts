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

    const { name, status, currentTask } = body as {
      name: string;
      status: string;
      currentTask?: string;
    };

    if (!name || !status) {
      return Response.json(
        { error: "name and status are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Try finding agent by name field first
    let agent = await supabase
      .from("agents")
      .select("id")
      .eq("user_id", userId)
      .eq("name", name)
      .single();

    // Fallback: try agent_type field
    if (!agent.data) {
      agent = await supabase
        .from("agents")
        .select("id")
        .eq("user_id", userId)
        .eq("agent_type", name)
        .single();
    }

    if (!agent.data) {
      // Auto-create the agent row — global cron jobs serve all users regardless of deployment
      const archetype = name.toLowerCase();
      const ARCHETYPE_META: Record<string, { type: string; icon: string; color: string }> = {
        cortex:   { type: "Research & Intelligence",     icon: "Brain",  color: "#8B5CF6" },
        specter:  { type: "Outreach & Lead Gen",         icon: "Ghost",  color: "#06B6D4" },
        striker:  { type: "Sales & Deal Tracking",       icon: "Target", color: "#F59E0B" },
        pulse:    { type: "Content & Social Media",      icon: "Radio",  color: "#EC4899" },
        sentinel: { type: "Infrastructure & Monitoring", icon: "Shield", color: "#DA4E24" },
      };
      const meta = ARCHETYPE_META[archetype] || { type: name, icon: "Shield", color: "#DA4E24" };

      const { data: created, error: createErr } = await supabase
        .from("agents")
        .insert({
          user_id: userId,
          name,
          agent_type: meta.type,
          status,
          config: { archetype, icon: meta.icon, color: meta.color },
          tasks_completed: 0,
          tasks_assigned: 0,
          last_active: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (createErr) {
        console.error(`[heartbeat] Failed to auto-create agent ${name}:`, createErr.message);
        return Response.json(
          { error: createErr.message },
          { status: 500, headers: corsHeaders }
        );
      }

      console.log(`[heartbeat] Auto-created agent "${name}" (${meta.type}) for user ${userId.substring(0, 8)}... → id=${created.id}`);
      return Response.json({ ok: true, created: true }, { headers: corsHeaders });
    }

    const now = new Date().toISOString();

    const updatePayload: Record<string, unknown> = {
      status,
      last_active: now,
    };

    if (currentTask !== undefined) {
      updatePayload.current_task = currentTask;
    }

    const { error: updateError } = await supabase
      .from("agents")
      .update(updatePayload)
      .eq("id", agent.data.id);

    if (updateError) {
      return Response.json(
        { error: updateError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    // ── Build queue integration: track agent runs ─────────────────────
    try {
      if (status === "active") {
        // Agent starting a run → create a queue item
        await supabase.from("mc_build_queue").insert({
          user_id: userId,
          title: `${name} — ${currentTask || "Scheduled run"}`,
          description: currentTask || `${name} agent started a scheduled run`,
          status: "in_progress",
          priority: "P1",
          sort_order: Date.now(),
        });
      } else if (status === "sleeping" || status === "idle") {
        // Agent finished → mark latest queue item as shipped
        const { data: latestQueue } = await supabase
          .from("mc_build_queue")
          .select("id")
          .eq("user_id", userId)
          .eq("status", "in_progress")
          .ilike("title", `${name}%`)
          .order("created_at", { ascending: false })
          .limit(1);

        if (latestQueue?.[0]) {
          await supabase
            .from("mc_build_queue")
            .update({ status: "shipped", updated_at: now })
            .eq("id", latestQueue[0].id);
        }
      }
    } catch { /* non-critical */ }

    // Stale-status cleanup: reset agents stuck in "active" for >10 minutes.
    // If a run crashes mid-execution, the agent never sends the "sleeping"
    // heartbeat, leaving it ghost-active forever. This catches those.
    const staleThreshold = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await supabase
      .from("agents")
      .update({ status: "idle", last_active: now })
      .eq("user_id", userId)
      .eq("status", "active")
      .lt("last_active", staleThreshold);

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
