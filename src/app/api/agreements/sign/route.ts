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

    if (!agreement) {
      return NextResponse.json({ error: "Agreement not found" }, { status: 404 });
    }
    if (agreement.status === "completed") {
      return NextResponse.json({ error: "This agreement has already been completed. All parties have signed." }, { status: 400 });
    }
    if (agreement.status === "draft") {
      return NextResponse.json({ error: "This agreement has not been sent for signing yet. The sender needs to send it first." }, { status: 400 });
    }
    if (agreement.status !== "pending") {
      return NextResponse.json({ error: `Agreement is not available for signing (status: ${agreement.status})` }, { status: 400 });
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
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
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
      .select("id, status, title, user_id, redirect_url")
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

    // If no fields exist, store signature on the recipient record directly
    if (signatures.length > 0 && !signatures[0].field_id) {
      await admin
        .from("agreement_recipients")
        .update({
          signature_data: JSON.stringify({
            signature_image: signatures[0].signature_image,
            typed_signature: signatures[0].typed_signature,
          }),
        })
        .eq("id", recipient.id);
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
      .select("id, name, email, role, signing_status")
      .eq("agreement_id", agreement.id);

    const signers = (allRecipients || []).filter((r: { role?: string }) => r.role === "signer");
    const allSigned = signers.length > 0 && signers.every((r: { signing_status?: string }) => r.signing_status === "signed");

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

      // Send completion email to all recipients
      try {
        const allParties = allRecipients || [];
        const { data: owner } = await admin.auth.admin.getUserById(agreement.user_id);
        const ownerEmail = owner?.user?.email;
        const ownerName = owner?.user?.user_metadata?.full_name || owner?.user?.user_metadata?.name || ownerEmail?.split("@")[0] || "Document Owner";

        const emailRecipients = [
          ...(ownerEmail ? [{ email: ownerEmail, name: ownerName }] : []),
          ...allParties.map((r: { email: string; name?: string }) => ({ email: r.email, name: r.name || r.email })),
        ];

        const seen = new Set<string>();
        const uniqueRecipients = emailRecipients.filter((r) => {
          if (seen.has(r.email)) return false;
          seen.add(r.email);
          return true;
        });

        for (const r of uniqueRecipients) {
          try {
            await fetch("https://api.brevo.com/v3/smtp/email", {
              method: "POST",
              headers: {
                "api-key": process.env.BREVO_API_KEY || "",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                sender: { name: "Ultron", email: "noreply@51ultron.com" },
                to: [{ email: r.email, name: r.name }],
                subject: `"${agreement.title}" — All parties have signed`,
                htmlContent: buildCompletionEmail({
                  recipientName: r.name,
                  documentTitle: agreement.title,
                  totalSigners: signers.length,
                }),
                tags: ["agreement", "completed"],
              }),
            });
          } catch {
            // Best-effort
          }
        }
      } catch {
        // Completion emails are best-effort
      }
    }

    // Notify document owner that this signer has signed (unless all done)
    if (!allSigned) {
      try {
        const { data: owner } = await admin.auth.admin.getUserById(agreement.user_id);
        const ownerEmail = owner?.user?.email;
        if (ownerEmail) {
          await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: {
              "api-key": process.env.BREVO_API_KEY || "",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              sender: { name: "Ultron", email: "noreply@51ultron.com" },
              to: [{ email: ownerEmail }],
              subject: `${recipient.name || recipient.email} signed "${agreement.title}"`,
              htmlContent: buildSignedNotificationEmail({
                signerName: recipient.name || recipient.email,
                signerEmail: recipient.email,
                documentTitle: agreement.title,
                signedCount: signers.filter((r: { signing_status?: string }) => r.signing_status === "signed").length,
                totalSigners: signers.length,
              }),
              tags: ["agreement", "signer-notification"],
            }),
          });
        }
      } catch {
        // Best-effort
      }
    }

    return NextResponse.json({
      ok: true,
      completed: allSigned,
      redirect_url: allSigned ? agreement.redirect_url : undefined,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ── Email Templates ───────────────────────────────────────────────────────

function buildCompletionEmail(p: {
  recipientName: string;
  documentTitle: string;
  totalSigners: number;
}): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">
<div style="padding:32px;text-align:center;">
<div style="width:56px;height:56px;border-radius:50%;background:#dcfce7;margin:0 auto 20px;line-height:56px;font-size:24px;color:#16a34a;">&#10003;</div>
<h1 style="margin:0 0 8px;font-size:20px;font-weight:600;color:#18181b;">Agreement Complete</h1>
<p style="margin:0 0 16px;font-size:14px;color:#71717a;line-height:1.5;">
All ${p.totalSigners} ${p.totalSigners === 1 ? "party has" : "parties have"} signed <strong style="color:#3f3f46;">&ldquo;${p.documentTitle}&rdquo;</strong>. The agreement is now legally binding.
</p>
<p style="margin:0;font-size:12px;color:#a1a1aa;">A copy has been saved to your Ultron account.</p>
</div>
<div style="padding:12px 32px;background:#fafafa;border-top:1px solid #f4f4f5;text-align:center;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Secured by <strong>Ultron</strong></p>
</div>
</div>
</body></html>`;
}

function buildSignedNotificationEmail(p: {
  signerName: string;
  signerEmail: string;
  documentTitle: string;
  signedCount: number;
  totalSigners: number;
}): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">
<div style="padding:32px;">
<h1 style="margin:0 0 8px;font-size:18px;font-weight:600;color:#18181b;">Signature Received</h1>
<p style="margin:0 0 16px;font-size:14px;color:#71717a;line-height:1.5;">
<strong style="color:#3f3f46;">${p.signerName}</strong> (${p.signerEmail}) has signed <strong style="color:#3f3f46;">&ldquo;${p.documentTitle}&rdquo;</strong>.
</p>
<div style="padding:12px 16px;background:#f9fafb;border-radius:8px;margin-bottom:16px;">
<table style="width:100%;" cellpadding="0" cellspacing="0">
<tr><td style="font-size:13px;color:#3f3f46;">Progress</td><td style="font-size:13px;font-weight:600;color:#18181b;text-align:right;">${p.signedCount} / ${p.totalSigners} signed</td></tr>
</table>
</div>
<p style="margin:0;font-size:12px;color:#a1a1aa;">${p.totalSigners - p.signedCount} ${p.totalSigners - p.signedCount === 1 ? "signer remains" : "signers remain"}.</p>
</div>
<div style="padding:12px 32px;background:#fafafa;border-top:1px solid #f4f4f5;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Powered by Ultron</p>
</div>
</div>
</body></html>`;
}
