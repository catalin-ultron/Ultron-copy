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
    const signers = recipients.filter((r: { role?: string }) => r.role === "signer");

    if (signers.length === 0) {
      return NextResponse.json({ error: "Add at least one signer before sending" }, { status: 400 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";
    let sent = 0;

    // Get sender display name
    const senderName =
      session.user.user_metadata?.full_name ||
      session.user.user_metadata?.name ||
      session.user.email?.split("@")[0] ||
      "Someone";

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
            subject: agreement.subject || `${senderName} has requested your signature`,
            htmlContent: buildSigningEmail({
              recipientName: signer.name || signer.email,
              documentTitle: agreement.title,
              senderName,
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

    // Also notify viewers (CC recipients)
    const viewers = recipients.filter((r: { role?: string }) => r.role === "viewer");
    for (const viewer of viewers) {
      try {
        await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": process.env.BREVO_API_KEY || "",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sender: { name: "Ultron", email: "noreply@51ultron.com" },
            to: [{ email: viewer.email, name: viewer.name || viewer.email }],
            subject: `${senderName} shared "${agreement.title}" with you`,
            htmlContent: buildViewerEmail({
              recipientName: viewer.name || viewer.email,
              documentTitle: agreement.title,
              senderName,
              senderEmail: session.user.email || "",
            }),
            tags: ["agreement", "viewer-notification"],
          }),
        });
      } catch {
        // Viewer emails are best-effort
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
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ── Email Templates ───────────────────────────────────────────────────────

function buildSigningEmail(p: {
  recipientName: string;
  documentTitle: string;
  senderName: string;
  senderEmail: string;
  signingUrl: string;
  message?: string;
}): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">

<!-- Header with icon -->
<div style="padding:32px 32px 0;text-align:center;">
<div style="width:56px;height:56px;border-radius:12px;background:#18181b;margin:0 auto 20px;display:inline-block;line-height:56px;">
<span style="color:#fff;font-size:20px;font-weight:700;">U</span>
</div>
</div>

<!-- Content -->
<div style="padding:0 32px 32px;">
<h1 style="margin:0 0 8px;font-size:20px;font-weight:600;color:#18181b;text-align:center;">Document Ready to Sign</h1>
<p style="margin:0 0 24px;font-size:14px;color:#71717a;text-align:center;line-height:1.5;">
<strong style="color:#3f3f46;">${p.senderName}</strong> (${p.senderEmail}) has sent you <strong style="color:#3f3f46;">&ldquo;${p.documentTitle}&rdquo;</strong> for your signature.
</p>

${p.message ? `
<div style="padding:16px;background:#f9fafb;border-radius:8px;margin-bottom:24px;font-size:14px;color:#3f3f46;border-left:3px solid #d4d4d8;line-height:1.5;">
<p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#a1a1aa;">Message from ${p.senderName}</p>
${p.message}
</div>
` : ""}

<div style="text-align:center;margin:24px 0;">
<a href="${p.signingUrl}" style="display:inline-block;padding:14px 40px;background:#18181b;color:#fff;font-size:15px;font-weight:600;text-decoration:none;border-radius:10px;letter-spacing:-0.01em;">Review &amp; Sign</a>
</div>

<div style="border-top:1px solid #f4f4f5;padding-top:20px;margin-top:24px;">
<table style="width:100%;font-size:12px;color:#a1a1aa;" cellpadding="0" cellspacing="0">
<tr><td style="padding:4px 0;">Document</td><td style="padding:4px 0;text-align:right;color:#71717a;">${p.documentTitle}</td></tr>
<tr><td style="padding:4px 0;">From</td><td style="padding:4px 0;text-align:right;color:#71717a;">${p.senderEmail}</td></tr>
<tr><td style="padding:4px 0;">To</td><td style="padding:4px 0;text-align:right;color:#71717a;">${p.recipientName}</td></tr>
</table>
</div>

<p style="margin:20px 0 0;font-size:11px;color:#d4d4d8;text-align:center;">This link is unique to you. Do not share it.</p>
</div>

<!-- Footer -->
<div style="padding:16px 32px;background:#fafafa;border-top:1px solid #f4f4f5;text-align:center;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Secured by <strong>Ultron</strong> &middot; Electronic signatures are legally binding</p>
</div>

</div>
</body></html>`;
}

function buildViewerEmail(p: {
  recipientName: string;
  documentTitle: string;
  senderName: string;
  senderEmail: string;
}): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;">
<div style="padding:32px;">
<h1 style="margin:0 0 8px;font-size:18px;font-weight:600;color:#18181b;">Document Shared With You</h1>
<p style="margin:0 0 16px;font-size:14px;color:#71717a;line-height:1.5;">
<strong style="color:#3f3f46;">${p.senderName}</strong> (${p.senderEmail}) has shared <strong style="color:#3f3f46;">&ldquo;${p.documentTitle}&rdquo;</strong> with you as a viewer. You will receive updates as the signing progresses.
</p>
<p style="margin:0;font-size:12px;color:#a1a1aa;">No action required from you.</p>
</div>
<div style="padding:12px 32px;background:#fafafa;border-top:1px solid #f4f4f5;">
<p style="margin:0;font-size:11px;color:#a1a1aa;">Powered by Ultron</p>
</div>
</div>
</body></html>`;
}
