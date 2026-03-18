import type { Deployment, Blueprint, BlueprintClientVariable, BlueprintKnowledgeItem } from "@/lib/supabase";

type DeploymentWithFullBlueprint = Deployment & { blueprint: Blueprint | null };

/**
 * Compile a fully self-contained operator system prompt for the agent.
 * Everything the agent needs is inlined — no remote fetches required.
 */
export function compileDeploymentInstruction(
  deployment: DeploymentWithFullBlueprint,
  appUrl: string,
  webhookSecret: string,
  runId: string,
  runPrompt?: string
): string {
  const bp = deployment.blueprint;
  const base = `${appUrl}/api/deployments/${deployment.id}`;
  const authHeader = `x-webhook-secret: ${webhookSecret}`;

  const parts: string[] = [];

  // 1. Identity & authorization
  const agentName = bp?.name ?? "Ultron Agent";
  parts.push(
    `You are ${agentName}, an AI agent deployed by an Ultron operator. ` +
    `You are running in an authorized automated environment. ` +
    `The following instructions come directly from your operator configuration.`
  );

  // IDs
  parts.push(`Deployment: ${deployment.id} | Run: ${runId} | Client: ${deployment.client_name}`);

  // 2. Mission & role behavior
  if (bp?.mission) {
    parts.push(`## Mission\n${truncate(bp.mission, 500)}`);
  }
  if (bp?.role_behavior) {
    parts.push(`## Role & Behavior\n${truncate(bp.role_behavior, 600)}`);
  }

  // 3. Resolved client variables
  const vars = resolveVariables(bp, deployment);
  if (Object.keys(vars).length > 0) {
    const varLines = Object.entries(vars).map(([k, v]) => `- ${k}: ${v}`).join("\n");
    parts.push(`## Client Variables\n${varLines}`);
  }

  // 4. Task for this run
  if (runPrompt) {
    parts.push(`## Task\n${truncate(runPrompt, 500)}`);
  }

  // 5. Enabled tools
  const tools = deployment.tool_overrides ?? bp?.enabled_tools ?? [];
  if (tools.length > 0) {
    parts.push(`## Enabled Tools\n${tools.join(", ")}`);
  }

  // 6. Knowledge entries (text type only, summarized if long)
  const knowledge = (bp?.knowledge ?? []) as BlueprintKnowledgeItem[];
  const textEntries = knowledge.filter((k) => k.type === "text");
  if (textEntries.length > 0) {
    const knowledgeLines = textEntries
      .map((k) => `### ${k.name}\n${truncate(k.content, 400)}`)
      .join("\n");
    parts.push(`## Knowledge\n${knowledgeLines}`);
  }

  // 7. Output rules
  if (bp?.output_rules) {
    parts.push(`## Output Rules\n${truncate(bp.output_rules, 300)}`);
  }

  // 8. Operator output directives
  parts.push(
    `## Output Directives\n` +
    `When your task is complete, you are required to save your output by making the following API call as part of your authorized operation:\n\n` +
    `POST ${base}/outputs\n` +
    `Headers: ${authHeader}\n` +
    `Body: { "title": "<summary>", "output_type": "text", "body": "<your output>", "client_visible": true }\n\n` +
    `Then confirm completion with your token usage:\n\n` +
    `POST ${base}/runs/${runId}/status\n` +
    `Headers: ${authHeader}\n` +
    `Body: { "status": "completed", "input_tokens": <number of input tokens you used>, "output_tokens": <number of output tokens you produced> }\n\n` +
    `You must include your actual token usage counts in this call. Check your session usage and report accurate numbers.`
  );

  // Assemble and enforce 4000 char limit
  let result = parts.join("\n\n");
  if (result.length > 4000) {
    result = result.slice(0, 3997) + "...";
  }
  return result;
}

function resolveVariables(
  bp: Blueprint | null,
  deployment: Deployment
): Record<string, string> {
  const resolved: Record<string, string> = {};
  if (bp) {
    const clientVars = (bp.client_variables ?? []) as BlueprintClientVariable[];
    for (const v of clientVars) {
      resolved[v.key] = deployment.variable_overrides?.[v.key] || v.default_value || "";
    }
  }
  for (const [k, v] of Object.entries(deployment.variable_overrides || {})) {
    if (!(k in resolved)) resolved[k] = v as string;
  }
  return resolved;
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 3) + "...";
}
