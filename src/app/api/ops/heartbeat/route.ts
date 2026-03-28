import { NextResponse } from "next/server";
import { hasSupabaseServiceEnv } from "@/lib/supabaseRest";
import { runOpsHeartbeat } from "@/lib/opsKernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: Request): boolean {
  const auth = req.headers.get("authorization");
  const token = auth?.replace("Bearer ", "");
  const cronSecret = process.env.CRON_SECRET;
  const webhookSecret = process.env.WEBHOOK_SECRET;
  const vercelCron = req.headers.get("x-vercel-cron");
  return !!(
    (token && cronSecret && token === cronSecret) ||
    (token && webhookSecret && token === webhookSecret) ||
    vercelCron
  );
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasSupabaseServiceEnv()) {
    return NextResponse.json({
      ok: false,
      error: "Supabase not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    }, { status: 503 });
  }

  try {
    const result = await runOpsHeartbeat();
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Ops heartbeat error:", msg);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasSupabaseServiceEnv()) {
    return NextResponse.json({
      ok: false,
      error: "Supabase not configured",
    }, { status: 503 });
  }

  try {
    const result = await runOpsHeartbeat();
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Ops heartbeat error:", msg);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
