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
  const supabase = getSupabase();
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
