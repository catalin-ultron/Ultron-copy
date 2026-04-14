import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// GET /api/agreements/sign?token=xxx — get agreement info for signing (public, no auth)
export async function GET(req: NextRequest) {
  try {
    const token = new URL(req.url).searchParams.get("token");
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });

    const admin = getAdmin();

    const { data: recipient } = await admin
      .from("agreement_recipients")
      .select("*")
      .eq("token", token)
      .single();

    if (!recipient) {
      return NextResponse.json({ error: "Invalid or expired signing link" }, { status: 404 });
    }

    const { data: agreement } = await admin
      .from("agreements")
      .select("id, title, file_name, file_path, file_size, status")
      .eq("id", recipient.agreement_id)
      .single();

    if (!agreement || agreement.status !== "pending") {
      return NextResponse.json({ error: "Agreement is not available for signing" }, { status: 400 });
    }

    // Mark as opened on first view
    if (recipient.read_status === "not_opened") {
      await admin
        .from("agreement_recipients")
        .update({ read_status: "opened" })
        .eq("id", recipient.id);

      await admin.from("agreement_audit_logs").insert({
        agreement_id: agreement.id,
        event_type: "OPENED",
        data: { recipient_email: recipient.email },
        actor_email: recipient.email,
        actor_name: recipient.name,
      });
    }

    // Get fields assigned to this recipient
    const { data: fields } = await admin
      .from("agreement_fields")
      .select("*")
      .eq("agreement_id", agreement.id)
      .eq("recipient_id", recipient.id);

    return NextResponse.json({
      agreement: {
        id: agreement.id,
        title: agreement.title,
        file_name: agreement.file_name,
        file_path: agreement.file_path,
        file_size: agreement.file_size,
      },
      recipient: {
        id: recipient.id,
        name: recipient.name,
        email: recipient.email,
        role: recipient.role,
        signing_status: recipient.signing_status,
      },
      fields: fields || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/agreements/sign — submit signatures (public, token-based auth)
export async function POST(req: NextRequest) {
  try {
    const { token, signatures } = await req.json();
    if (!token || !signatures || !Array.isArray(signatures)) {
      return NextResponse.json({ error: "token and signatures[] required" }, { status: 400 });
    }

    const admin = getAdmin();

    // Verify recipient token
    const { data: recipient } = await admin
      .from("agreement_recipients")
      .select("*")
      .eq("token", token)
      .single();

    if (!recipient) return NextResponse.json({ error: "Invalid token" }, { status: 404 });
    if (recipient.signing_status === "signed") {
      return NextResponse.json({ error: "Already signed" }, { status: 400 });
    }

    const { data: agreement } = await admin
      .from("agreements")
      .select("id, status, title")
      .eq("id", recipient.agreement_id)
      .single();

    if (!agreement || agreement.status !== "pending") {
      return NextResponse.json({ error: "Agreement not available for signing" }, { status: 400 });
    }

    // Save each signature
    for (const sig of signatures) {
      if (!sig.field_id) continue;

      await admin.from("agreement_signatures").upsert({
        field_id: sig.field_id,
        recipient_id: recipient.id,
        signature_image: sig.signature_image || null,
        typed_signature: sig.typed_signature || null,
      });

      await admin
        .from("agreement_fields")
        .update({ inserted: true })
        .eq("id", sig.field_id);
    }

    // Mark recipient as signed
    await admin
      .from("agreement_recipients")
      .update({
        signing_status: "signed",
        signed_at: new Date().toISOString(),
      })
      .eq("id", recipient.id);

    // Audit log
    await admin.from("agreement_audit_logs").insert({
      agreement_id: agreement.id,
      event_type: "SIGNED",
      data: {
        recipient_email: recipient.email,
        recipient_name: recipient.name,
        fields_signed: signatures.length,
      },
      actor_email: recipient.email,
      actor_name: recipient.name,
      ip_address: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "",
      user_agent: req.headers.get("user-agent") || "",
    });

    // Check if all signers have signed → auto-complete
    const { data: allRecipients } = await admin
      .from("agreement_recipients")
      .select("role, signing_status")
      .eq("agreement_id", agreement.id);

    const signers = (allRecipients || []).filter((r: any) => r.role === "signer");
    const allSigned = signers.length > 0 && signers.every((r: any) => r.signing_status === "signed");

    if (allSigned) {
      await admin
        .from("agreements")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", agreement.id);

      await admin.from("agreement_audit_logs").insert({
        agreement_id: agreement.id,
        event_type: "COMPLETED",
        data: { total_signers: signers.length },
      });

      // TODO: Seal PDF with @libpdf/core certificate (Phase 2)
      // TODO: Send completion email to all parties (Phase 2)
    }

    return NextResponse.json({
      ok: true,
      completed: allSigned,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
