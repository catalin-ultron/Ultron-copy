import { NextResponse } from "next/server";
import { hasSupabaseServiceEnv } from "@/lib/supabaseRest";
import {
  buildStandupSummary,
  parseStandupWindowHours,
  resolveSummaryFormat,
} from "@/lib/opsSummaries";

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

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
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
