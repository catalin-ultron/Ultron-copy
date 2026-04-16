import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } }
  );
}

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// POST /api/agreements/recipients — add recipient to agreement
export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { agreement_id, name, email, role } = await req.json();
    if (!agreement_id || !email) {
      return NextResponse.json({ error: "agreement_id and email required" }, { status: 400 });
    }

    const admin = getAdmin();

    const { data: agreement } = await admin
      .from("agreements")
      .select("id, user_id")
      .eq("id", agreement_id)
      .eq("user_id", session.user.id)
      .single();

    if (!agreement) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data: recipient, error } = await admin
      .from("agreement_recipients")
      .insert({
        agreement_id,
        name: (name || "").trim(),
        email: (email || "").toLowerCase().trim(),
        role: role || "signer",
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await admin.from("agreement_audit_logs").insert({
      agreement_id,
      event_type: "RECIPIENT_ADDED",
      data: { email, name, role: role || "signer" },
      actor_email: session.user.email,
      user_id: session.user.id,
    });

    return NextResponse.json({ recipient }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/agreements/recipients?id=xxx&agreement_id=yyy — remove recipient
export async function DELETE(req: NextRequest) {
  try {
    const supabase = getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const params = new URL(req.url).searchParams;
    const id = params.get("id");
    const agreement_id = params.get("agreement_id");
    if (!id || !agreement_id) {
      return NextResponse.json({ error: "id and agreement_id required" }, { status: 400 });
    }

    const admin = getAdmin();

    const { data: agreement } = await admin
      .from("agreements")
      .select("id, user_id")
      .eq("id", agreement_id)
      .eq("user_id", session.user.id)
      .single();

    if (!agreement) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { error } = await admin
      .from("agreement_recipients")
      .delete()
      .eq("id", id)
      .eq("agreement_id", agreement_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await admin.from("agreement_audit_logs").insert({
      agreement_id,
      event_type: "RECIPIENT_REMOVED",
      data: { recipient_id: id },
      actor_email: session.user.email,
      user_id: session.user.id,
    });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
