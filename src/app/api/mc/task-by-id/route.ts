import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "edge";

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST(req: Request) {
  try {
    if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const { task_id } = await req.json();

    if (!task_id) {
      return Response.json({ error: "task_id is required" }, { status: 400, headers: corsHeaders });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

    const { data, error } = await supabase
      .from("mc_tasks")
      .select("id, title, status, assignee")
      .eq("id", task_id)
      .single();

    if (error || !data) {
      return Response.json({ error: "Task not found" }, { status: 404, headers: corsHeaders });
    }

    return Response.json({ task: data }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[task-by-id] Error:", msg);
    return Response.json({ error: msg }, { status: 500, headers: corsHeaders });
  }
}
