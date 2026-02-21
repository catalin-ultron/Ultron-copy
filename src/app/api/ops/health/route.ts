import { NextResponse } from "next/server";
import { hasSupabaseServiceEnv } from "@/lib/supabaseRest";
import { checkOpsDbHealth } from "@/lib/opsSummaries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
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
