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

export async function GET() {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getAdmin();

  // Fetch all leads for the user
  const { data: leads, error } = await admin
    .from("leads")
    .select("*")
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!leads || leads.length === 0) return NextResponse.json({ duplicates: [] });

  // Group by normalized email or name to find duplicates
  const emailGroups = new Map<string, typeof leads>();
  const nameGroups = new Map<string, typeof leads>();

  for (const lead of leads) {
    if (lead.email) {
      const key = lead.email.toLowerCase().trim();
      if (!emailGroups.has(key)) emailGroups.set(key, []);
      emailGroups.get(key)!.push(lead);
    }
    if (lead.name) {
      const key = lead.name.toLowerCase().trim();
      if (!nameGroups.has(key)) nameGroups.set(key, []);
      nameGroups.get(key)!.push(lead);
    }
  }

  // Collect duplicate groups (2+ leads sharing email or name)
  const seen = new Set<string>();
  const duplicates: { match_field: string; leads: typeof leads }[] = [];

  Array.from(emailGroups.entries()).forEach(([email, group]) => {
    if (group.length < 2) return;
    const ids = group.map((l: { id: string }) => l.id).sort().join(",");
    if (seen.has(ids)) return;
    seen.add(ids);
    duplicates.push({ match_field: `email: ${email}`, leads: group });
  });

  Array.from(nameGroups.entries()).forEach(([name, group]) => {
    if (group.length < 2) return;
    const ids = group.map((l: { id: string }) => l.id).sort().join(",");
    if (seen.has(ids)) return;
    seen.add(ids);
    duplicates.push({ match_field: `name: ${name}`, leads: group });
  });

  return NextResponse.json({ duplicates });
}

export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { keep_id, merge_ids } = body;

  if (!keep_id || !merge_ids || !Array.isArray(merge_ids) || merge_ids.length === 0) {
    return NextResponse.json({ error: "Missing required fields: keep_id, merge_ids (non-empty array)" }, { status: 400 });
  }

  const admin = getAdmin();

  // Fetch the lead to keep
  const { data: keepLead, error: keepError } = await admin
    .from("leads")
    .select("*")
    .eq("id", keep_id)
    .eq("user_id", session.user.id)
    .single();

  if (keepError || !keepLead) {
    return NextResponse.json({ error: "Lead to keep not found" }, { status: 404 });
  }

  // Fetch leads to merge
  const { data: mergeLeads, error: mergeError } = await admin
    .from("leads")
    .select("*")
    .in("id", merge_ids)
    .eq("user_id", session.user.id);

  if (mergeError) return NextResponse.json({ error: mergeError.message }, { status: 500 });
  if (!mergeLeads || mergeLeads.length === 0) {
    return NextResponse.json({ error: "No merge leads found" }, { status: 404 });
  }

  // Copy non-null fields from merged leads to the kept lead (first non-null wins)
  const updates: Record<string, unknown> = {};
  const skipFields = new Set(["id", "user_id", "created_at", "updated_at"]);

  for (const mergeLead of mergeLeads) {
    for (const [key, value] of Object.entries(mergeLead)) {
      if (skipFields.has(key)) continue;
      if (value != null && keepLead[key] == null && updates[key] == null) {
        updates[key] = value;
      }
    }
  }

  // Update the kept lead with merged fields
  if (Object.keys(updates).length > 0) {
    const { error: updateError } = await admin
      .from("leads")
      .update(updates)
      .eq("id", keep_id)
      .eq("user_id", session.user.id);

    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  // Reassign activities from merged leads to the kept lead
  await admin
    .from("crm_activities")
    .update({ lead_id: keep_id })
    .in("lead_id", merge_ids)
    .eq("user_id", session.user.id);

  // Delete merged leads
  const { error: deleteError } = await admin
    .from("leads")
    .delete()
    .in("id", merge_ids)
    .eq("user_id", session.user.id);

  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });

  // Log merge activity
  await admin
    .from("crm_activities")
    .insert({
      user_id: session.user.id,
      lead_id: keep_id,
      type: "merge",
      title: `Merged ${mergeLeads.length} duplicate lead(s)`,
      metadata: { merged_ids: merge_ids },
    });

  // Fetch updated lead
  const { data: updatedLead } = await admin
    .from("leads")
    .select("*")
    .eq("id", keep_id)
    .single();

  return NextResponse.json({ lead: updatedLead, merged_count: mergeLeads.length });
}
