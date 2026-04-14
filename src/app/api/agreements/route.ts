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

// GET /api/agreements — list user's agreements with recipients
export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const admin = getAdmin();
    const dealId = new URL(req.url).searchParams.get("deal_id");

    let query = admin
      .from("agreements")
      .select("*, agreement_recipients(*)")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false });

    if (dealId) query = query.eq("deal_id", dealId);

    const { data: agreements, error } = await query;

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ agreements: agreements || [] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/agreements — create new agreement
export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const { title, file_name, file_path, file_size, recipients, deal_id } = body;

    if (!title || !file_name) {
      return NextResponse.json({ error: "title and file_name are required" }, { status: 400 });
    }

    const admin = getAdmin();

    const { data: agreement, error: agError } = await admin
      .from("agreements")
      .insert({
        user_id: session.user.id,
        title,
        file_name,
        file_path: file_path || null,
        file_size: file_size || 0,
        deal_id: deal_id || null,
        status: "draft",
      })
      .select()
      .single();

    if (agError) return NextResponse.json({ error: agError.message }, { status: 500 });

    if (recipients && recipients.length > 0) {
      const recipientRows = recipients.map((r: { email?: string; name?: string; role?: string; signing_order?: number }, i: number) => ({
        agreement_id: agreement.id,
        email: (r.email || "").toLowerCase().trim(),
        name: r.name || "",
        role: r.role || "signer",
        signing_order: r.signing_order ?? i,
      }));

      const { error: recError } = await admin
        .from("agreement_recipients")
        .insert(recipientRows);

      if (recError) {
        await admin.from("agreements").delete().eq("id", agreement.id);
        return NextResponse.json({ error: recError.message }, { status: 500 });
      }
    }

    await admin.from("agreement_audit_logs").insert({
      agreement_id: agreement.id,
      event_type: "CREATED",
      data: { title },
      actor_email: session.user.email,
      user_id: session.user.id,
    });

    const { data: full } = await admin
      .from("agreements")
      .select("*, agreement_recipients(*)")
      .eq("id", agreement.id)
      .single();

    return NextResponse.json({ agreement: full }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/agreements — update agreement
export async function PATCH(req: NextRequest) {
  try {
    const supabase = getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const { id, ...updates } = body;
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const admin = getAdmin();

    const { data: existing } = await admin
      .from("agreements")
      .select("id, user_id")
      .eq("id", id)
      .single();

    if (!existing || existing.user_id !== session.user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const allowed: Record<string, unknown> = {};
    const keys = ["title", "status", "subject", "message", "signing_order", "redirect_url", "deal_id"];
    for (const key of keys) {
      if (updates[key] !== undefined) allowed[key] = updates[key];
    }
    if (updates.status === "completed") allowed.completed_at = new Date().toISOString();

    const { data: updated, error } = await admin
      .from("agreements")
      .update(allowed)
      .eq("id", id)
      .select("*, agreement_recipients(*)")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await admin.from("agreement_audit_logs").insert({
      agreement_id: id,
      event_type: "UPDATED",
      data: { updates: allowed },
      actor_email: session.user.email,
      user_id: session.user.id,
    });

    return NextResponse.json({ agreement: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/agreements?id=xxx
export async function DELETE(req: NextRequest) {
  try {
    const supabase = getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const admin = getAdmin();
    const { error } = await admin
      .from("agreements")
      .delete()
      .eq("id", id)
      .eq("user_id", session.user.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
