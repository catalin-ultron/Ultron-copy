import { NextResponse } from "next/server";
import { hasSupabaseServiceEnv } from "@/lib/supabaseRest";
import { runOpsHeartbeat } from "@/lib/opsKernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function POST(_request: Request) {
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
