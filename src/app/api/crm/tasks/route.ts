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

export async function GET(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const dealId = searchParams.get("deal_id");
  if (!dealId) return NextResponse.json({ error: "Missing deal_id" }, { status: 400 });

  const admin = getAdmin();
  const { data, error } = await admin
    .from("crm_tasks")
    .select("*")
    .eq("deal_id", dealId)
    .eq("user_id", session.user.id)
    .order("due_date", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tasks: data });
}

export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { deal_id, title, description, due_date, priority } = body;

  if (!deal_id || !title) {
    return NextResponse.json({ error: "Missing required fields: deal_id, title" }, { status: 400 });
  }

  const admin = getAdmin();
  const { data, error } = await admin
    .from("crm_tasks")
    .insert({
      user_id: session.user.id,
      deal_id,
      title,
      description: description || null,
      due_date: due_date || null,
      priority: priority || "medium",
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ task: data });
}

export async function PATCH(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { id, completed, title, due_date, priority } = body;

  if (!id) return NextResponse.json({ error: "Missing required field: id" }, { status: 400 });

  const updates: Record<string, unknown> = {};
  if (completed !== undefined) updates.completed = completed;
  if (title !== undefined) updates.title = title;
  if (due_date !== undefined) updates.due_date = due_date;
  if (priority !== undefined) updates.priority = priority;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  const admin = getAdmin();
  const { data, error } = await admin
    .from("crm_tasks")
    .update(updates)
    .eq("id", id)
    .eq("user_id", session.user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ task: data });
}
