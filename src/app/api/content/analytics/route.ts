import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

export async function GET(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Analytics] GET request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Analytics] GET auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Analytics] GET user:", session.user.id.slice(0, 8));

  const { searchParams } = new URL(req.url);
  const days = parseInt(searchParams.get("days") || "30");
  console.log("[Content Analytics] GET params:", { days });

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  console.log("[Content Analytics] GET cutoff date:", cutoff.toISOString());

  const queryStart = Date.now();
  const [postAnalytics, accountAnalytics] = await Promise.all([
    supabase
      .from("post_analytics")
      .select("*")
      .eq("user_id", session.user.id)
      .gte("measured_at", cutoff.toISOString())
      .order("measured_at", { ascending: false }),
    supabase
      .from("account_analytics")
      .select("*")
      .eq("user_id", session.user.id)
      .gte("date", cutoff.toISOString().split("T")[0])
      .order("date", { ascending: false }),
  ]);

  if (postAnalytics.error) {
    console.error("[Content Analytics] GET post_analytics query error:", postAnalytics.error.message, "code:", postAnalytics.error.code, "details:", postAnalytics.error.details, "queryDuration:", Date.now() - queryStart, "ms");
  }
  if (accountAnalytics.error) {
    console.error("[Content Analytics] GET account_analytics query error:", accountAnalytics.error.message, "code:", accountAnalytics.error.code, "details:", accountAnalytics.error.details, "queryDuration:", Date.now() - queryStart, "ms");
  }

  console.log("[Content Analytics] GET success — postAnalytics:", postAnalytics.data?.length ?? 0, "rows, accountAnalytics:", accountAnalytics.data?.length ?? 0, "rows, queryDuration:", Date.now() - queryStart, "ms", "totalDuration:", Date.now() - start, "ms");

  return NextResponse.json({
    postAnalytics: postAnalytics.data || [],
    accountAnalytics: accountAnalytics.data || [],
  });
}
