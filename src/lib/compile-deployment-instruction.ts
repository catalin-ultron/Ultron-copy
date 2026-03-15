import type { Deployment, Blueprint, BlueprintClientVariable } from "@/lib/supabase";

type DeploymentWithFullBlueprint = Deployment & { blueprint: Blueprint | null };

/**
 * Compile a lean instruction string for Claude Code from a deployment + blueprint.
 * Target: under 3000 chars. No verbose explanations.
 */
export function compileDeploymentInstruction(
  deployment: DeploymentWithFullBlueprint,
  appUrl: string,
  webhookSecret: string,
  runId: string
): string {
  const bp = deployment.blueprint;
  const lines: string[] = [];

  // Identity
  if (bp) {
    lines.push(`# Agent: ${bp.name}`);
    lines.push(`Mission: ${bp.mission}`);
    if (bp.role_behavior) lines.push(`Behavior: ${bp.role_behavior}`);
  }

  // Client context
  lines.push(`\nClient: ${deployment.client_name}${deployment.client_company ? ` (${deployment.client_company})` : ""}`);

  // Resolve variables: blueprint defaults merged with deployment overrides
  if (bp) {
    const bpFull = bp as unknown as Record<string, unknown>;
    const clientVars = bpFull.client_variables as BlueprintClientVariable[] | undefined;
    if (clientVars && clientVars.length > 0) {
      const resolved: Record<string, string> = {};
      for (const v of clientVars) {
        resolved[v.key] = deployment.variable_overrides?.[v.key] || v.default_value || "";
      }
      // Also include any overrides not in blueprint definition
      for (const [k, v] of Object.entries(deployment.variable_overrides || {})) {
        if (!(k in resolved)) resolved[k] = v;
      }
      if (Object.keys(resolved).length > 0) {
        lines.push(`\nVariables:`);
        for (const [k, v] of Object.entries(resolved)) {
          if (v) lines.push(`  ${k}: ${v}`);
        }
      }
    }
  }

  // Tools
  const tools = deployment.tool_overrides || (bp as unknown as Record<string, unknown>)?.enabled_tools as string[] | undefined;
  if (tools && tools.length > 0) {
    lines.push(`\nEnabled tools: ${tools.join(", ")}`);
  }

  // Knowledge
  if (bp) {
    const bpFull = bp as unknown as Record<string, unknown>;
    const knowledge = bpFull.knowledge as Array<{ type: string; name: string; content: string }> | undefined;
    if (knowledge && knowledge.length > 0) {
      lines.push(`\nKnowledge:`);
      for (const item of knowledge) {
        if (item.type === "text") {
          lines.push(`[${item.name}]: ${item.content}`);
        } else {
          lines.push(`[${item.name}] (${item.type}): ${item.content}`);
        }
      }
    }
  }

  // Output rules
  if (bp) {
    const bpFull = bp as unknown as Record<string, unknown>;
    const outputRules = bpFull.output_rules as string | undefined;
    if (outputRules) {
      lines.push(`\nOutput rules: ${outputRules}`);
    }
  }

  // Approval level
  const approvalLevel = deployment.approval_overrides ||
    (bp as unknown as Record<string, unknown>)?.approval_defaults as string | undefined || "none";
  lines.push(`\nApproval level: ${approvalLevel}`);

  // API endpoints
  const base = `${appUrl}/api/deployments/${deployment.id}`;
  const headers = `x-webhook-secret: ${webhookSecret}`;

  lines.push(`\n# API Endpoints (use these to report results)`);
  lines.push(`All requests use header: ${headers}`);

  lines.push(`\nSave output:`);
  lines.push(`POST ${base}/outputs`);
  lines.push(`Body: { "title": "...", "output_type": "text|report|email_draft|spreadsheet|file|other", "body": "...", "requires_approval": false, "client_visible": true }`);

  lines.push(`\nLog activity:`);
  lines.push(`POST ${base}/activity`);
  lines.push(`Body: { "action": "...", "detail": "...", "actor_type": "agent", "client_visible": true }`);

  lines.push(`\nUpdate run status when done:`);
  lines.push(`POST ${base}/runs/${runId}/status`);
  lines.push(`Body: { "status": "completed" } or { "status": "failed", "error": "..." }`);

  return lines.join("\n");
}
