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

export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { sequence_id, lead_ids } = body;

  if (!sequence_id || !lead_ids || !Array.isArray(lead_ids) || lead_ids.length === 0) {
    return NextResponse.json({ error: "Missing required fields: sequence_id, lead_ids (non-empty array)" }, { status: 400 });
  }

  const admin = getAdmin();

  // Verify the sequence belongs to this user
  const { data: sequence, error: seqError } = await admin
    .from("crm_sequences")
    .select("id")
    .eq("id", sequence_id)
    .eq("user_id", session.user.id)
    .single();

  if (seqError || !sequence) {
    return NextResponse.json({ error: "Sequence not found" }, { status: 404 });
  }

  // Create enrollment records for each lead
  // Set next_send_at to now so the cron processor picks them up immediately
  const enrollments = lead_ids.map((lead_id: string) => ({
    user_id: session.user.id,
    sequence_id,
    lead_id,
    status: "active",
    current_step: 0,
    next_send_at: new Date().toISOString(),
  }));

  const { data, error } = await admin
    .from("crm_sequence_enrollments")
    .insert(enrollments)
    .select();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ enrollments: data });
}
