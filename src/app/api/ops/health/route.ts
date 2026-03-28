import { NextResponse } from "next/server";
import { hasSupabaseServiceEnv } from "@/lib/supabaseRest";
import { checkOpsDbHealth } from "@/lib/opsSummaries";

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
      ok: true,
      status: "degraded",
      reason: "Supabase not configured",
      timestamp: new Date().toISOString(),
    });
  }

  try {
    const result = await checkOpsDbHealth();
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({
      ok: false,
      status: "error",
      error: msg,
      timestamp: new Date().toISOString(),
    }, { status: 500 });
  }
}
