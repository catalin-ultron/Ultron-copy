export const runtime = "nodejs";

/**
 * GET /api/admin/build-sentinel/status?templateId=xxx
 *
 * Polls E2B for the build status of our custom template.
 *
 * Headers: x-webhook-secret (admin auth)
 */
export async function GET(request: Request) {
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

  const { searchParams } = new URL(request.url);
  const templateId = searchParams.get("templateId") || "ultron-claude-code";

  try {
    const res = await fetch(`https://api.e2b.dev/templates/${templateId}`, {
      headers: { Authorization: `Bearer ${e2bApiKey}` },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text();
      return new Response(
        JSON.stringify({ error: `E2B API returned ${res.status}`, detail: errText }),
        { status: res.status, headers: { "Content-Type": "application/json" } }
      );
    }

    const data = await res.json();

    return new Response(
      JSON.stringify({
        templateId: data.templateID || data.id,
        alias: data.alias,
        status: data.status || "unknown",
        buildID: data.buildID,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
