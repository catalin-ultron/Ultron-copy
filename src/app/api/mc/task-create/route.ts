import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";
import { fireAgentByName } from "@/lib/cron-config";

/**
 * Sanitize a task title or description field.
 * Strips characters that could be used for shell injection while preserving
 * normal punctuation. Max 500 characters.
 */
function sanitizeTaskField(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value
    .slice(0, maxLength)
    .replace(/`/g, "")             // strip backticks
    .replace(/\$\([^)]*\)/g, "")   // strip $() command substitution
    .replace(/\|/g, "")            // strip pipe
    .replace(/[<>]/g, "")          // strip angle brackets
    .trim();
}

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

    // ── Plan / credit gate ────────────────────────────────────────────
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan, credit_balance")
      .eq("id", userId)
      .single();

    const plan = (profile?.plan as string) || "free";
    const creditBalance = profile?.credit_balance ?? 0;

    if (plan === "free") {
      const { count } = await supabase
        .from("mc_tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      if ((count || 0) >= 5) {
        return Response.json(
          { error: "Free plan limit reached (5 tasks). Upgrade to Pro to continue.", code: "FREE_LIMIT" },
          { status: 402, headers: corsHeaders }
        );
      }
    } else if (creditBalance <= 0) {
      return Response.json(
        { error: "AI credits exhausted. Top up in Settings to continue.", code: "NO_CREDITS" },
        { status: 402, headers: corsHeaders }
      );
    }

    // ── Create task ──────────────────────────────────────────────────
    const { title, status, assignee, priority, description } = body as {
      title: string;
      status: string;
      assignee: string;
      priority: string;
      description?: string;
    };

    if (!title || !status || !assignee || !priority) {
      return Response.json(
        { error: "title, status, assignee, and priority are required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const { error: insertError } = await supabase.from("mc_tasks").insert({
      user_id: userId,
      title: sanitizeTaskField(title),
      status,
      assignee,
      priority,
      description: description != null ? sanitizeTaskField(description) : null,
    });

    if (insertError) {
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    // Fire the assigned agent immediately so it picks up the new task now
    if (assignee) {
      console.log('[fire] Firing agent:', assignee, 'from source: taskboard');
      fireAgentByName(assignee).catch((err) =>
        console.warn("[task-create] fireAgentByName failed:", err)
      );
    }

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
