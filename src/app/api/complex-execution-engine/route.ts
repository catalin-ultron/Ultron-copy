export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

import { createClient } from "@supabase/supabase-js";
import { runSandbox } from "@/lib/e2b-sandbox";
import type { McpServerConfig } from "@/lib/e2b-sandbox";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/complex-execution-engine
 *
 * SSE endpoint that spins up an E2B cloud sandbox with Claude Code CLI,
 * executes a task, and streams structured events back. This is called
 * internally by the chat tool loop — not directly by the UI.
 *
 * Body: { task, workspace_code, mcp_servers? }
 * Headers: x-webhook-secret
 */
export async function POST(request: Request) {
  const secret = request.headers.get("x-webhook-secret");
  if (secret !== process.env.WEBHOOK_SECRET) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await request.json();
  const { task, workspace_code, mcp_servers } = body as {
    task: string;
    workspace_code?: string;
    mcp_servers?: Record<string, McpServerConfig>;
  };

  if (!task) {
    return new Response(JSON.stringify({ error: "task is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // ── Resolve user and API key ──────────────────────────────────────────────

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let anthropicApiKey = process.env.ANTHROPIC_API_KEY || "";

  // If workspace_code provided, try to get user-specific key from integrations
  if (workspace_code) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("workspace_code", workspace_code)
      .single();

    if (profile) {
      const { data: integration } = await supabase
        .from("user_integrations")
        .select("encrypted_key")
        .eq("user_id", profile.id)
        .eq("provider", "anthropic")
        .single();

      if (integration?.encrypted_key) {
        const { decrypt } = await import("@/lib/encryption");
        anthropicApiKey = decrypt(integration.encrypted_key);
      }
    }
  }

  if (!anthropicApiKey) {
    return new Response(JSON.stringify({ error: "No Anthropic API key configured" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // ── Stream sandbox events as SSE ──────────────────────────────────────────

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of runSandbox({
          task,
          anthropicApiKey,
          mcpServers: mcp_servers,
        })) {
          const payload = JSON.stringify(event);
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));

          // Close on terminal events
          if (event.type === "done" || event.type === "error") {
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
            return;
          }
        }

        // Generator exhausted without done/error — close gracefully
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "error", content: errMsg, ts: Date.now() })}\n\n`
          )
        );
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
