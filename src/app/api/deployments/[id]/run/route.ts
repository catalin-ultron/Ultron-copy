export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { compileDeploymentInstruction } from "@/lib/compile-deployment-instruction";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const cronBridgeUrl = process.env.CRON_BRIDGE_URL!;
const webhookSecret = process.env.WEBHOOK_SECRET!;
const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

async function getUser(req: Request): Promise<User | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return user;
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return user;
  return null;
}

type RouteContext = { params: Promise<{ id: string }> };

// POST /api/deployments/[id]/run — trigger a deployment run
export async function POST(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const runPrompt = typeof body.run_prompt === "string" ? body.run_prompt.trim() : "";
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch deployment with blueprint
    const { data: dep } = await db
      .from("deployments")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!dep) return Response.json({ error: "Deployment not found" }, { status: 404 });

    // Validate status
    if (!["draft", "active"].includes(dep.status)) {
      return Response.json({ error: `Cannot run deployment in ${dep.status} status` }, { status: 400 });
    }

    // Validate credits
    if (dep.credits_allocated > 0 && dep.credits_used >= dep.credits_allocated) {
      return Response.json({ error: "Credits depleted" }, { status: 400 });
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

    const deploymentWithBp = { ...dep, blueprint };

    // Create run record
    const { data: run, error: runError } = await db
      .from("deployment_runs")
      .insert({
        user_id: user.id,
        deployment_id: id,
        status: "queued",
        credits_used: 0,
        ...(runPrompt ? { run_prompt: runPrompt } : {}),
      })
      .select()
      .single();

    if (runError) return Response.json({ error: runError.message }, { status: 500 });

    // Compile instruction
    const instruction = compileDeploymentInstruction(
      deploymentWithBp,
      appUrl,
      webhookSecret,
      run.id,
      runPrompt || undefined
    );

    // Update run with compiled instruction
    await db
      .from("deployment_runs")
      .update({ instruction_compiled: instruction })
      .eq("id", run.id);

    // Call bridge (5s timeout — treat abort as success, bridge runs async)
    const sessionId = crypto.randomUUID();
    try {
      const abortController = new AbortController();
      const timeoutId = setTimeout(() => abortController.abort(), 5000);
      await fetch(`${cronBridgeUrl}/cron/run-custom`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": webhookSecret,
        },
        body: JSON.stringify({
          instruction,
          session_id: sessionId,
          run_id: run.id,
          deployment_id: id,
          task_prompt: runPrompt || "",
        }),
        signal: abortController.signal,
      }).finally(() => clearTimeout(timeoutId));
    } catch (err) {
      // Abort means bridge accepted but we timed out waiting — treat as success
      if (err instanceof DOMException && err.name === "AbortError") {
        // noop — bridge is running async
      } else {
        // Mark run as failed if bridge is truly unreachable
        await db.from("deployment_runs").update({
          status: "failed",
          error: "Bridge unreachable",
          completed_at: new Date().toISOString(),
        }).eq("id", run.id);
        return Response.json({ error: "Bridge unreachable" }, { status: 502 });
      }
    }

    // Activate draft deployments on first run
    if (dep.status === "draft") {
      await db.from("deployments").update({
        status: "active",
        updated_at: new Date().toISOString(),
      }).eq("id", id);
    }

    // Log activity
    await db.from("deployment_activity").insert({
      user_id: user.id,
      deployment_id: id,
      actor_type: "operator",
      action: "run.triggered",
      entity_type: "deployment_run",
      entity_id: run.id,
      detail: "Agent run triggered by operator",
      metadata: {},
      client_visible: true,
    });

    return Response.json({ run_id: run.id, status: "queued" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Run POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
