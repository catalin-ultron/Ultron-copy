import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/admin/build-sentinel
 *
 * Triggers a one-time E2B template build from e2b.Dockerfile.
 * Uses the E2B SDK to create/update the custom template that has
 * Claude Code CLI pre-installed from our fork.
 *
 * Headers: x-webhook-secret (admin auth)
 */
export async function POST(request: Request) {
  const webhookSecret = request.headers.get("x-webhook-secret");
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (webhookSecret !== process.env.WEBHOOK_SECRET && bearerToken !== process.env.WEBHOOK_SECRET) {
    return new Response("Unauthorized", { status: 401 });
  }

  const e2bApiKey = process.env.E2B_API_KEY;
  if (!e2bApiKey) {
    return new Response(
      JSON.stringify({ error: "E2B_API_KEY not configured" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  // ── Persist build record ──────────────────────────────────────────────────

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  const buildId = crypto.randomUUID();

  await supabase.from("mc_action_logs").insert({
    agent: "admin",
    action: "e2b_template_build",
    category: "code",
    status: "pending",
    prediction: buildId,
    outcome: null,
  });

  // ── Kick off E2B template build ───────────────────────────────────────────

  try {
    // Use the E2B REST API to trigger template build
    const buildRes = await fetch("https://api.e2b.dev/templates", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${e2bApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        alias: "ultron-claude-code",
        dockerfile: `FROM e2bdev/code-interpreter:latest
RUN apt-get update -qq && apt-get install -y -qq git
RUN git clone --depth 1 https://github.com/nexitynetwork/claude-code /opt/claude-code
WORKDIR /opt/claude-code
RUN npm ci --silent
RUN npm run build
RUN npm link`,
        startCmd: "echo ready",
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!buildRes.ok) {
      const errText = await buildRes.text();
      console.error("[build-sentinel] E2B API error:", buildRes.status, errText);

      await supabase
        .from("mc_action_logs")
        .update({ status: "failure", outcome: errText })
        .eq("prediction", buildId);

      return new Response(
        JSON.stringify({ error: "E2B template build failed", detail: errText }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const buildData = await buildRes.json();
    const templateId = buildData.templateID || buildData.id || buildData.alias;

    await supabase
      .from("mc_action_logs")
      .update({
        status: "success",
        outcome: JSON.stringify({ templateId, buildId: buildData.buildID }),
      })
      .eq("prediction", buildId);

    console.log("[build-sentinel] Template build started:", templateId);

    return new Response(
      JSON.stringify({
        ok: true,
        templateId,
        buildId: buildData.buildID,
        status: buildData.status || "building",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("[build-sentinel] Error:", errMsg);

    await supabase
      .from("mc_action_logs")
      .update({ status: "failure", outcome: errMsg })
      .eq("prediction", buildId);

    return new Response(
      JSON.stringify({ error: errMsg }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
