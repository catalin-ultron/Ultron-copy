import { NextResponse } from "next/server";
import { hasSupabaseServiceEnv } from "@/lib/supabaseRest";
import {
  buildStandupSummary,
  parseStandupWindowHours,
  resolveSummaryFormat,
} from "@/lib/opsSummaries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!hasSupabaseServiceEnv()) {
    return NextResponse.json({
      ok: false,
      error: "Supabase not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    }, { status: 503 });
  }

  try {
    const hours = parseStandupWindowHours(request);
    const result = await buildStandupSummary(hours);
    const format = resolveSummaryFormat(request);

    if (format === "text") {
      return new Response(result.text, {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Standup error:", msg);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
