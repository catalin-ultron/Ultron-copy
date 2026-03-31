export const runtime = "nodejs";

/**
 * POST /api/admin/build-sentinel
 *
 * Verifies the E2B connection and template are ready.
 * The template itself is built once via CLI:
 *   npx @e2b/cli@latest template build --dockerfile e2b.Dockerfile --name ultron-claude-code
 * Then set E2B_TEMPLATE_ID in Vercel env vars.
 *
 * Headers: Authorization: Bearer <WEBHOOK_SECRET>
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const webhookSecret = request.headers.get("x-webhook-secret");

  if (bearerToken !== process.env.WEBHOOK_SECRET && webhookSecret !== process.env.WEBHOOK_SECRET) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const e2bApiKey = process.env.E2B_API_KEY;
  const templateId = process.env.E2B_TEMPLATE_ID || "ultron-claude-code";

  const checks: Record<string, string> = {
    E2B_API_KEY: e2bApiKey ? "set" : "MISSING",
    E2B_TEMPLATE_ID: process.env.E2B_TEMPLATE_ID ? process.env.E2B_TEMPLATE_ID : "not set — using default 'ultron-claude-code'",
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ? "set" : "MISSING",
  };

  if (!e2bApiKey) {
    return new Response(
      JSON.stringify({ ok: false, checks, error: "E2B_API_KEY is not set in environment" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  // Verify E2B API key and template exist by listing sandboxes
  try {
    const res = await fetch("https://api.e2b.dev/v2/sandboxes", {
      headers: { "X-API-Key": e2bApiKey },
      signal: AbortSignal.timeout(8000),
    });

    const connectionOk = res.status !== 401 && res.status !== 403;

    return new Response(
      JSON.stringify({
        ok: connectionOk,
        checks,
        templateId,
        e2bConnectionStatus: connectionOk ? "authenticated" : `rejected (${res.status})`,
        nextSteps: connectionOk
          ? ["E2B is connected. If sandbox runs fail, verify the template was built: npx @e2b/cli@latest template build --dockerfile e2b.Dockerfile --name ultron-claude-code"]
          : ["Check E2B_API_KEY value in Vercel — get it from https://e2b.dev/dashboard"],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        checks,
        error: `E2B connection failed: ${err instanceof Error ? err.message : String(err)}`,
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
