import { NextRequest, NextResponse } from "next/server";
import { createRouteHandlerClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";

export async function GET(req: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies });
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const days = parseInt(searchParams.get("days") || "30");

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);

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

  return NextResponse.json({
    postAnalytics: postAnalytics.data || [],
    accountAnalytics: accountAnalytics.data || [],
  });
}
