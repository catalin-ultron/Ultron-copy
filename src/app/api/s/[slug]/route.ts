export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import {
  getShareLinkBySlug,
  validateAccess,
  recordView,
  requestEmailOtp,
} from "@/lib/sharing";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function admin() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

function getClientIp(req: Request): string | undefined {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || undefined;
}

// GET /api/s/[slug] — public metadata (shows what gates are required; no resource data yet)
export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const link = await getShareLinkBySlug(admin(), slug);
  if (!link) return Response.json({ error: "Not found" }, { status: 404 });

  // Public view — return only what's needed to render the unlock UI
  return Response.json({
    slug: link.slug,
    name: link.name,
    resourceType: link.resource_type,
    requiresPassword: !!link.password_hash,
    requiresEmail: link.email_protected || link.allow_list.length > 0,
    requiresOtp: link.email_verified,
    requiresAgreement: link.enable_agreement,
    agreementId: link.enable_agreement ? link.agreement_id : null,
    allowDownload: link.allow_download,
    watermark: link.enable_watermark ? link.watermark_config : null,
    expiresAt: link.expires_at,
    isExpired: link.expires_at
      ? new Date(link.expires_at).getTime() < Date.now()
      : false,
    maxViewsReached:
      link.max_views != null && link.view_count >= link.max_views,
  });
}

// POST /api/s/[slug] — attempt access (password/email/OTP) + record the view on success
// Body: { action?: "access" | "request_otp", password?, email?, name?, code? }
export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const action = (body.action as string) || "access";

  const sb = admin();

  // Flow: request OTP (only used when email_verified is on)
  if (action === "request_otp") {
    const email = (body.email as string)?.toLowerCase().trim();
    if (!email)
      return Response.json({ error: "email required" }, { status: 400 });

    const link = await getShareLinkBySlug(sb, slug);
    if (!link) return Response.json({ error: "Not found" }, { status: 404 });
    if (!link.email_verified) {
      return Response.json(
        { error: "OTP not required for this link" },
        { status: 400 }
      );
    }

    const { code, expiresAt } = await requestEmailOtp(sb, link.id, email);

    // Dispatch the OTP via our email transport (Brevo or whatever is wired).
    // Fire-and-forget — we don't want to fail the request if the email fails.
    try {
      const { sendShareLinkOtp } = await import("@/lib/email/share-notifications");
      await sendShareLinkOtp({
        to: email,
        code,
        linkName: link.name || "a shared document",
        expiresAt,
      });
    } catch (err) {
      console.error("[Share OTP] Failed to send email:", err);
    }

    return Response.json({ ok: true, expiresAt: expiresAt.toISOString() });
  }

  // Flow: access (with password/email/code) — returns resource if all gates pass
  const result = await validateAccess(sb, slug, {
    password: body.password as string | undefined,
    email: body.email as string | undefined,
    verificationCode: body.code as string | undefined,
    ip: getClientIp(req),
  });

  if (!result.ok || !result.link) {
    return Response.json(
      { ok: false, reason: result.reason, requiresAgreement: result.requiresAgreement },
      { status: result.reason === "not_found" ? 404 : 403 }
    );
  }

  // Record the view (non-blocking)
  const ip = getClientIp(req);
  recordView(sb, result.link, {
    email: body.email as string | undefined,
    name: body.name as string | undefined,
    ip,
    userAgent: req.headers.get("user-agent") || undefined,
    country: req.headers.get("x-vercel-ip-country") || undefined,
    city: req.headers.get("x-vercel-ip-city") || undefined,
    referer: req.headers.get("referer") || undefined,
    verified: true,
  })
    .then(async ({ viewId }) => {
      // Owner notification (fire-and-forget)
      if (result.link!.enable_notification) {
        try {
          const { sendShareLinkViewedNotification } = await import(
            "@/lib/email/share-notifications"
          );
          await sendShareLinkViewedNotification({
            link: result.link!,
            viewerEmail: (body.email as string) || null,
            viewerName: (body.name as string) || null,
            viewId,
          });
        } catch (err) {
          console.error("[Share] Notification failed:", err);
        }
      }
    })
    .catch((err) => console.error("[Share] recordView failed:", err));

  // Fetch the underlying resource data based on type
  const resource = await fetchResource(sb, result.link);

  return Response.json({
    ok: true,
    link: {
      slug: result.link.slug,
      name: result.link.name,
      resourceType: result.link.resource_type,
      allowDownload: result.link.allow_download,
      watermark: result.link.enable_watermark ? result.link.watermark_config : null,
    },
    resource,
  });
}

// Polymorphic resource fetcher
async function fetchResource(
  sb: ReturnType<typeof admin>,
  link: { resource_type: string; resource_id: string; user_id: string }
): Promise<Record<string, unknown> | null> {
  try {
    switch (link.resource_type) {
      case "file": {
        const { data } = await sb
          .from("brain_files")
          .select("id, file_name, file_type, file_size, storage_path")
          .eq("id", link.resource_id)
          .eq("user_id", link.user_id)
          .maybeSingle();
        if (!data) return null;
        const { data: signed } = await sb.storage
          .from("brain-files")
          .createSignedUrl(data.storage_path, 60 * 60);
        return {
          name: data.file_name,
          type: data.file_type,
          size: data.file_size,
          downloadUrl: signed?.signedUrl || null,
        };
      }
      case "note": {
        const { data } = await sb
          .from("agent_memories")
          .select("id, content, created_at")
          .eq("id", link.resource_id)
          .eq("user_id", link.user_id)
          .maybeSingle();
        return data
          ? { content: data.content, createdAt: data.created_at }
          : null;
      }
      case "chat": {
        const { data } = await sb
          .from("chat_sessions")
          .select("id, title, messages, created_at")
          .eq("id", link.resource_id)
          .eq("user_id", link.user_id)
          .maybeSingle();
        return data
          ? {
              title: data.title,
              messages: data.messages,
              createdAt: data.created_at,
            }
          : null;
      }
      case "agreement": {
        const { data } = await sb
          .from("agreements")
          .select("id, title, file_name, status")
          .eq("id", link.resource_id)
          .maybeSingle();
        return data
          ? { title: data.title, fileName: data.file_name, status: data.status }
          : null;
      }
      case "deal": {
        const { data } = await sb
          .from("deals")
          .select("id, name, stage, value, notes")
          .eq("id", link.resource_id)
          .eq("user_id", link.user_id)
          .maybeSingle();
        return data;
      }
      default:
        // 'custom' / 'canvas' / 'document' — caller can fetch on the viewing page
        return { id: link.resource_id, type: link.resource_type };
    }
  } catch (err) {
    console.error("[Share] fetchResource error:", err);
    return null;
  }
}
