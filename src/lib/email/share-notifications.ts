/**
 * Email notifications for shared links:
 *  - OTP codes for email-gated links
 *  - View notifications to the link owner
 *
 * Uses Brevo transactional email (already wired via provider.ts).
 */

import { sendViaBrevo } from "./provider";
import type { ShareLink } from "@/lib/sharing";

const FROM = process.env.SHARE_NOTIFICATIONS_FROM || "noreply@nexity.network";
const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Ultron";

export async function sendShareLinkOtp(params: {
  to: string;
  code: string;
  linkName: string;
  expiresAt: Date;
}) {
  const ttlMin = Math.max(
    1,
    Math.round((params.expiresAt.getTime() - Date.now()) / 60000)
  );
  return sendViaBrevo({
    to: params.to,
    from: FROM,
    subject: `Your ${APP_NAME} verification code: ${params.code}`,
    html: `
      <div style="font-family:system-ui,sans-serif;max-width:500px;margin:auto;padding:24px">
        <h2 style="margin:0 0 16px">Verify your email</h2>
        <p>You're accessing <strong>${escapeHtml(params.linkName)}</strong>. Enter this code to continue:</p>
        <div style="font-size:32px;font-weight:bold;letter-spacing:4px;text-align:center;
                    padding:20px;background:#f4f4f5;border-radius:8px;margin:20px 0">
          ${params.code}
        </div>
        <p style="color:#666;font-size:13px">This code expires in ${ttlMin} minute${ttlMin === 1 ? "" : "s"}. If you didn't request this, ignore this email.</p>
      </div>
    `,
    text: `Your verification code: ${params.code}\nExpires in ${ttlMin} minutes.`,
    tags: ["share-otp"],
  });
}

export async function sendShareLinkViewedNotification(params: {
  link: ShareLink;
  viewerEmail: string | null;
  viewerName: string | null;
  viewId: string;
}) {
  // Resolve owner email from Supabase auth
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const { data: userRes } = await admin.auth.admin.getUserById(
    params.link.user_id
  );
  const ownerEmail = userRes?.user?.email;
  if (!ownerEmail) return;

  const linkName = params.link.name || `${params.link.resource_type} share`;
  const viewer =
    params.viewerName || params.viewerEmail || "Someone (anonymous)";
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || "https://ultron.nexity.network";
  const dashboardUrl = `${baseUrl}/dashboard?share=${params.link.id}`;

  return sendViaBrevo({
    to: ownerEmail,
    from: FROM,
    subject: `${viewer} viewed "${linkName}"`,
    html: `
      <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px">
        <h2 style="margin:0 0 12px">Your shared link was viewed</h2>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:6px 0;color:#666">Link:</td><td><strong>${escapeHtml(linkName)}</strong></td></tr>
          <tr><td style="padding:6px 0;color:#666">Resource:</td><td>${params.link.resource_type}</td></tr>
          <tr><td style="padding:6px 0;color:#666">Viewer:</td><td>${escapeHtml(viewer)}</td></tr>
          <tr><td style="padding:6px 0;color:#666">Time:</td><td>${new Date().toISOString()}</td></tr>
        </table>
        <a href="${dashboardUrl}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;border-radius:6px;text-decoration:none">View analytics</a>
        <p style="color:#999;font-size:12px;margin-top:24px">To disable these notifications, toggle "notify on view" in the share settings.</p>
      </div>
    `,
    text: `${viewer} viewed your shared "${linkName}" (${params.link.resource_type}) at ${new Date().toISOString()}.`,
    tags: ["share-view-notification"],
  });
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
