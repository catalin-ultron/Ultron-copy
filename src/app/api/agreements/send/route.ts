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

// POST /api/agreements/send — send agreement for signing (DRAFT → PENDING)
export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { agreement_id } = await req.json();
    if (!agreement_id) return NextResponse.json({ error: "agreement_id required" }, { status: 400 });

    const admin = getAdmin();

    const { data: agreement, error: agErr } = await admin
      .from("agreements")
      .select("*, agreement_recipients(*)")
      .eq("id", agreement_id)
      .eq("user_id", session.user.id)
      .single();

    if (agErr || !agreement) {
      return NextResponse.json({ error: "Agreement not found" }, { status: 404 });
    }

    if (agreement.status !== "draft") {
      return NextResponse.json({ error: "Only draft agreements can be sent" }, { status: 400 });
    }

    const recipients = agreement.agreement_recipients || [];
    const signers = recipients.filter((r: any) => r.role === "signer");

    if (signers.length === 0) {
      return NextResponse.json({ error: "Add at least one signer before sending" }, { status: 400 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
    let sent = 0;

    // Send signing invitation to each signer
    for (const signer of signers) {
      const signingUrl = `${appUrl}/sign/${signer.token}`;

      try {
        const emailRes = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": process.env.BREVO_API_KEY || "",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sender: { name: "Ultron", email: "noreply@51ultron.com" },
            to: [{ email: signer.email, name: signer.name || signer.email }],
            subject: agreement.subject || `Please sign: ${agreement.title}`,
            htmlContent: buildSigningEmail({
              recipientName: signer.name || signer.email,
              documentTitle: agreement.title,
              senderEmail: session.user.email || "",
              signingUrl,
              message: agreement.message,
            }),
            tags: ["agreement", "signing-request"],
          }),
        });

        if (emailRes.ok) {
          sent++;
          await admin
            .from("agreement_recipients")
            .update({ send_status: "sent" })
            .eq("id", signer.id);
        }
      } catch {
        // Continue with other signers
      }
    }

    // Transition to PENDING
    await admin
      .from("agreements")
      .update({ status: "pending" })
      .eq("id", agreement_id);

    await admin.from("agreement_audit_logs").insert({
      agreement_id,
      event_type: "SENT",
      data: { total_signers: signers.length, emails_sent: sent },
      actor_email: session.user.email,
      user_id: session.user.id,
    });

    return NextResponse.json({ ok: true, sent, total: signers.length });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

function buildSigningEmail(p: {
  recipientName: string;
  documentTitle: string;
  senderEmail: string;
  signingUrl: string;
  message?: string;
}): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">
<div style="padding:32px 32px 24px;">
<h1 style="margin:0 0 8px;font-size:20px;font-weight:600;color:#18181b;">Document Ready to Sign</h1>
<p style="margin:0 0 24px;font-size:14px;color:#71717a;">
${p.senderEmail} has sent you <strong>&ldquo;${p.documentTitle}&rdquo;</strong> for your signature.
</p>
${p.message ? `<div style="padding:16px;background:#f9fafb;border-radius:8px;margin-bottom:24px;font-size:14px;color:#3f3f46;border-left:3px solid #d4d4d8;">${p.message}</div>` : ""}
<a href="${p.signingUrl}" style="display:inline-block;padding:12px 32px;background:#18181b;color:#fff;font-size:14px;font-weight:500;text-decoration:none;border-radius:8px;">Review &amp; Sign</a>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">This link is unique to you. Do not share it with others.</p>
</div>
<div style="padding:16px 32px;background:#fafafa;border-top:1px solid #f4f4f5;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Powered by Ultron</p>
</div>
</div>
</body></html>`;
}
