import type { Deployment, Blueprint } from "@/lib/supabase";

type DeploymentWithFullBlueprint = Deployment & { blueprint: Blueprint | null };

/**
 * Compile a pointer instruction that tells the agent to fetch its full context
 * from the agent-context endpoint. Keeps the dispatched payload tiny.
 */
export function compileDeploymentInstruction(
  deployment: DeploymentWithFullBlueprint,
  appUrl: string,
  webhookSecret: string,
  runId: string
): string {
  const base = `${appUrl}/api/deployments/${deployment.id}`;

  return [
    "You are a deployment agent for Ultron.",
    `Your deployment ID is: ${deployment.id}`,
    `Your run ID is: ${runId}`,
    `Your API base is: ${appUrl}`,
    `Your auth header is: x-webhook-secret: ${webhookSecret}`,
    "",
    "Fetch your full instructions:",
    `GET ${base}/agent-context`,
    `Headers: x-webhook-secret: ${webhookSecret}`,
    "",
    "Read those instructions completely then execute your task.",
  ].join("\n");
}
