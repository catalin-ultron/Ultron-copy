export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import type { BlueprintClientVariable } from "@/lib/supabase";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;
const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

type RouteContext = { params: Promise<{ id: string }> };

// GET /api/deployments/[id]/agent-context — full context for agent execution
export async function GET(req: Request, context: RouteContext) {
  try {
    // Webhook auth only
    const secret = req.headers.get("x-webhook-secret");
    if (secret !== webhookSecret) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const url = new URL(req.url);
    const runId = url.searchParams.get("run_id");
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch deployment
    const { data: dep } = await db
      .from("deployments")
      .select("*")
      .eq("id", id)
      .single();

    if (!dep) {
      return Response.json({ error: "Deployment not found" }, { status: 404 });
    }

    // Fetch run_prompt from the specific run (or latest run)
    let runPrompt: string | null = null;
    if (runId) {
      const { data: run } = await db
        .from("deployment_runs")
        .select("run_prompt")
        .eq("id", runId)
        .eq("deployment_id", id)
        .single();
      runPrompt = run?.run_prompt || null;
    } else {
      const { data: latestRun } = await db
        .from("deployment_runs")
        .select("run_prompt")
        .eq("deployment_id", id)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      runPrompt = latestRun?.run_prompt || null;
    }

    // Fetch blueprint if linked
    let blueprint = null;
    if (dep.blueprint_id) {
      const { data: bp } = await db
        .from("blueprints")
        .select("*")
        .eq("id", dep.blueprint_id)
        .single();
      blueprint = bp;
    }

    // Resolve client variables: blueprint defaults merged with deployment overrides
    const resolvedVariables: Record<string, string> = {};
    if (blueprint) {
      const clientVars = (blueprint.client_variables || []) as BlueprintClientVariable[];
      for (const v of clientVars) {
        resolvedVariables[v.key] = dep.variable_overrides?.[v.key] || v.default_value || "";
      }
    }
    // Include any overrides not in blueprint definition
    for (const [k, v] of Object.entries(dep.variable_overrides || {})) {
      if (!(k in resolvedVariables)) resolvedVariables[k] = v as string;
    }

    // Build response
    const base = `${appUrl}/api/deployments/${dep.id}`;

    return Response.json({
      deployment: {
        id: dep.id,
        status: dep.status,
        credits_allocated: dep.credits_allocated,
        credits_used: dep.credits_used,
        credits_remaining: dep.credits_allocated > 0
          ? Math.max(0, dep.credits_allocated - dep.credits_used)
          : null,
        client_name: dep.client_name,
        client_company: dep.client_company,
      },
      run_prompt: runPrompt,
      blueprint: blueprint
        ? {
            name: blueprint.name,
            mission: blueprint.mission,
            role_behavior: blueprint.role_behavior || null,
            enabled_tools: blueprint.enabled_tools || [],
            knowledge: blueprint.knowledge || [],
            output_rules: blueprint.output_rules || null,
            approval_defaults: blueprint.approval_defaults || "none",
          }
        : null,
      resolved_variables: resolvedVariables,
      tool_overrides: dep.tool_overrides || null,
      approval_overrides: dep.approval_overrides || null,
      api: {
        auth_header: `x-webhook-secret: ${webhookSecret}`,
        save_output: {
          method: "POST",
          url: `${base}/outputs`,
          body: {
            title: "string",
            output_type: "text|report|email_draft|spreadsheet|file|other",
            body: "string",
            requires_approval: "boolean (default false)",
            client_visible: "boolean (default true)",
          },
        },
        log_activity: {
          method: "POST",
          url: `${base}/activity`,
          body: {
            action: "string",
            detail: "string",
            actor_type: "agent",
            client_visible: "boolean (default true)",
          },
        },
        update_run_status: {
          method: "POST",
          url_template: `${base}/runs/{runId}/status`,
          body: '{ "status": "completed" } or { "status": "failed", "error": "..." }',
        },
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Agent Context GET]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
