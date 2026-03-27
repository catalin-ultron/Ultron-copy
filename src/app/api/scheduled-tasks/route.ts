import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

/** Compute next_run_at from frequency + time + day_of_week */
function computeNextRun(frequency: string, time: string, timezone: string, dayOfWeek?: number | null): string {
  const now = new Date();
  const [hours, minutes] = (time || "09:00").split(":").map(Number);

  // Build target date in UTC (approximate — timezone offset not applied server-side for simplicity)
  const target = new Date(now);
  target.setUTCHours(hours, minutes, 0, 0);

  switch (frequency) {
    case "hourly":
      target.setUTCHours(now.getUTCHours() + 1, minutes, 0, 0);
      break;
    case "daily":
      if (target <= now) target.setUTCDate(target.getUTCDate() + 1);
      break;
    case "weekly":
      if (dayOfWeek != null) {
        const currentDay = target.getUTCDay();
        let daysAhead = dayOfWeek - currentDay;
        if (daysAhead < 0 || (daysAhead === 0 && target <= now)) daysAhead += 7;
        target.setUTCDate(target.getUTCDate() + daysAhead);
      } else {
        if (target <= now) target.setUTCDate(target.getUTCDate() + 7);
      }
      break;
    case "monthly":
      if (target <= now) target.setUTCMonth(target.getUTCMonth() + 1);
      break;
    default:
      if (target <= now) target.setUTCDate(target.getUTCDate() + 1);
  }

  return target.toISOString();
}

/** GET — list all tasks for current user */
export async function GET() {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getAdmin();
  const { data, error } = await admin
    .from("scheduled_tasks")
    .select("*")
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tasks: data || [] });
}

/** POST — create a new scheduled task */
export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { name, prompt, department, frequency, time, timezone, day_of_week, integrations } = body;

  if (!name || !prompt) {
    return NextResponse.json({ error: "Name and prompt are required" }, { status: 400 });
  }

  const nextRun = computeNextRun(frequency || "daily", time || "09:00", timezone || "UTC", day_of_week);

  const admin = getAdmin();
  const { data, error } = await admin
    .from("scheduled_tasks")
    .insert({
      user_id: session.user.id,
      name,
      prompt,
      department: department || "general",
      frequency: frequency || "daily",
      time: time || "09:00",
      timezone: timezone || "UTC",
      day_of_week: day_of_week ?? null,
      enabled: true,
      next_run_at: nextRun,
      run_count: 0,
      integrations: integrations || [],
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ task: data });
}

/** PUT — update a scheduled task */
export async function PUT(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { id, ...updates } = body;
  if (!id) return NextResponse.json({ error: "Missing task id" }, { status: 400 });

  // Recompute next_run_at if schedule changed
  if (updates.frequency || updates.time || updates.day_of_week !== undefined) {
    const freq = updates.frequency || "daily";
    const t = updates.time || "09:00";
    const tz = updates.timezone || "UTC";
    const dow = updates.day_of_week ?? null;
    updates.next_run_at = computeNextRun(freq, t, tz, dow);
  }

  const admin = getAdmin();
  const { data, error } = await admin
    .from("scheduled_tasks")
    .update(updates)
    .eq("id", id)
    .eq("user_id", session.user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ task: data });
}

/** DELETE — remove a scheduled task */
export async function DELETE(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const admin = getAdmin();
  const { error } = await admin
    .from("scheduled_tasks")
    .delete()
    .eq("id", id)
    .eq("user_id", session.user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
