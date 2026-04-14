/**
 * Sharing library — generic shareable links for any resource
 * (ported from papermark, minimum viable).
 *
 * Resources supported: file | note | chat | agreement | deal | document | canvas | custom
 *
 * Features: password, expiration, email gate (OTP), allow/deny lists,
 * watermark, agreement/NDA gate, notifications, view analytics.
 *
 * Usage:
 *   const { slug, url } = await createShareLink(admin, {
 *     userId, resourceType: 'file', resourceId: fileId,
 *     password: 'secret', expiresInDays: 7
 *   });
 *
 *   const { ok, reason, link } = await validateAccess(admin, slug, {
 *     password: 'secret', email: 'viewer@acme.com', ip: '1.2.3.4'
 *   });
 *
 *   await recordView(admin, link.id, { email, ip, userAgent });
 */

import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// ── Types ─────────────────────────────────────────────────────────────────

export type ResourceType =
  | "file"
  | "note"
  | "chat"
  | "agreement"
  | "deal"
  | "document"
  | "canvas"
  | "custom";

export interface WatermarkConfig {
  text: string;
  opacity?: number; // 0..1
  rotation?: number; // degrees
  tile?: boolean;
  position?: "center" | "diagonal" | "corners";
}

export interface ShareLink {
  id: string;
  user_id: string;
  resource_type: ResourceType;
  resource_id: string;
  slug: string;
  name: string | null;
  password_hash: string | null;
  expires_at: string | null;
  email_protected: boolean;
  email_verified: boolean;
  allow_list: string[];
  deny_list: string[];
  allow_download: boolean;
  enable_notification: boolean;
  enable_watermark: boolean;
  watermark_config: WatermarkConfig | null;
  enable_agreement: boolean;
  agreement_id: string | null;
  max_views: number | null;
  view_count: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateShareLinkOpts {
  userId: string;
  resourceType: ResourceType;
  resourceId: string;
  name?: string;
  password?: string;
  expiresInDays?: number;
  expiresAt?: Date;
  emailProtected?: boolean;
  emailVerified?: boolean; // require OTP
  allowList?: string[];
  denyList?: string[];
  allowDownload?: boolean;
  enableNotification?: boolean;
  enableWatermark?: boolean;
  watermarkConfig?: WatermarkConfig;
  enableAgreement?: boolean;
  agreementId?: string;
  maxViews?: number;
  customSlug?: string;
}

export interface ValidateAccessInput {
  password?: string;
  email?: string;
  verificationCode?: string;
  ip?: string;
}

export interface ValidateAccessResult {
  ok: boolean;
  reason?:
    | "not_found"
    | "archived"
    | "expired"
    | "max_views_reached"
    | "password_required"
    | "password_wrong"
    | "email_required"
    | "email_denied"
    | "verification_required"
    | "verification_wrong"
    | "agreement_required";
  link?: ShareLink;
  requiresAgreement?: { agreementId: string };
}

export interface RecordViewInput {
  email?: string;
  name?: string;
  ip?: string;
  userAgent?: string;
  country?: string;
  city?: string;
  referer?: string;
  durationMs?: number;
  verified?: boolean;
}

// ── Helpers ───────────────────────────────────────────────────────────────

const SHARE_BASE_URL =
  process.env.SHARE_BASE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://ultron.nexity.network";

function sha256(input: string, salt = ""): string {
  return crypto.createHash("sha256").update(`${salt}${input}`).digest("hex");
}

function hashPassword(password: string): string {
  // Simple salted sha256 — stateless, no bcrypt dep. For higher security swap to bcrypt.
  const salt = process.env.SHARE_PASSWORD_SALT || "ultron-share-v1";
  return sha256(password, salt);
}

function hashIp(ip: string): string {
  const salt = process.env.SHARE_IP_SALT || "ultron-share-ip-v1";
  return sha256(ip, salt).slice(0, 32);
}

function generateSlug(len = 10): string {
  // URL-safe base62 — no ambiguous chars
  const alpha = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += alpha[bytes[i] % alpha.length];
  return out;
}

function emailMatchesList(email: string, list: string[]): boolean {
  if (!list || list.length === 0) return false;
  const lower = email.toLowerCase().trim();
  const domain = lower.includes("@") ? `@${lower.split("@")[1]}` : null;
  return list.some((entry) => {
    const e = entry.toLowerCase().trim();
    if (e === lower) return true;
    if (e.startsWith("@") && domain === e) return true;
    if (e.startsWith("*@") && domain === `@${e.slice(2)}`) return true;
    return false;
  });
}

function generateOtp(): string {
  // 6-digit numeric OTP
  const n = crypto.randomInt(0, 1_000_000);
  return String(n).padStart(6, "0");
}

// ── Core: Create ──────────────────────────────────────────────────────────

export async function createShareLink(
  admin: SupabaseClient,
  opts: CreateShareLinkOpts
): Promise<{ id: string; slug: string; url: string; link: ShareLink }> {
  const slug = opts.customSlug?.trim() || generateSlug();

  const expiresAt =
    opts.expiresAt ||
    (opts.expiresInDays
      ? new Date(Date.now() + opts.expiresInDays * 864e5)
      : null);

  const row = {
    user_id: opts.userId,
    resource_type: opts.resourceType,
    resource_id: opts.resourceId,
    slug,
    name: opts.name || null,
    password_hash: opts.password ? hashPassword(opts.password) : null,
    expires_at: expiresAt ? expiresAt.toISOString() : null,
    email_protected: !!opts.emailProtected,
    email_verified: !!opts.emailVerified,
    allow_list: opts.allowList || [],
    deny_list: opts.denyList || [],
    allow_download: opts.allowDownload ?? true,
    enable_notification: opts.enableNotification ?? true,
    enable_watermark: !!opts.enableWatermark,
    watermark_config: opts.watermarkConfig || null,
    enable_agreement: !!opts.enableAgreement,
    agreement_id: opts.agreementId || null,
    max_views: opts.maxViews || null,
  };

  const { data, error } = await admin
    .from("shared_links")
    .insert(row)
    .select("*")
    .single();

  if (error) {
    // Slug collision → retry once with new slug
    if (error.code === "23505" && !opts.customSlug) {
      return createShareLink(admin, { ...opts, customSlug: generateSlug(12) });
    }
    throw new Error(`Failed to create share link: ${error.message}`);
  }

  const link = data as ShareLink;
  return {
    id: link.id,
    slug: link.slug,
    url: `${SHARE_BASE_URL}/s/${link.slug}`,
    link,
  };
}

// ── Core: Read ────────────────────────────────────────────────────────────

export async function getShareLinkBySlug(
  admin: SupabaseClient,
  slug: string
): Promise<ShareLink | null> {
  const { data, error } = await admin
    .from("shared_links")
    .select("*")
    .eq("slug", slug)
    .eq("is_archived", false)
    .maybeSingle();
  if (error || !data) return null;
  return data as ShareLink;
}

export async function listUserLinks(
  admin: SupabaseClient,
  userId: string,
  opts: { resourceType?: ResourceType; resourceId?: string; includeArchived?: boolean } = {}
): Promise<ShareLink[]> {
  let q = admin
    .from("shared_links")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (!opts.includeArchived) q = q.eq("is_archived", false);
  if (opts.resourceType) q = q.eq("resource_type", opts.resourceType);
  if (opts.resourceId) q = q.eq("resource_id", opts.resourceId);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to list links: ${error.message}`);
  return (data || []) as ShareLink[];
}

// ── Core: Validate access ─────────────────────────────────────────────────

export async function validateAccess(
  admin: SupabaseClient,
  slug: string,
  input: ValidateAccessInput
): Promise<ValidateAccessResult> {
  const link = await getShareLinkBySlug(admin, slug);
  if (!link) return { ok: false, reason: "not_found" };
  if (link.is_archived) return { ok: false, reason: "archived", link };

  // Expiration
  if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
    return { ok: false, reason: "expired", link };
  }

  // Max views
  if (link.max_views != null && link.view_count >= link.max_views) {
    return { ok: false, reason: "max_views_reached", link };
  }

  // Password gate
  if (link.password_hash) {
    if (!input.password) return { ok: false, reason: "password_required", link };
    if (hashPassword(input.password) !== link.password_hash) {
      return { ok: false, reason: "password_wrong", link };
    }
  }

  // Email gate
  if (link.email_protected || link.deny_list.length > 0 || link.allow_list.length > 0) {
    if (!input.email) return { ok: false, reason: "email_required", link };
    const email = input.email.toLowerCase().trim();

    if (link.deny_list.length > 0 && emailMatchesList(email, link.deny_list)) {
      return { ok: false, reason: "email_denied", link };
    }
    if (link.allow_list.length > 0 && !emailMatchesList(email, link.allow_list)) {
      return { ok: false, reason: "email_denied", link };
    }

    // OTP verification gate (if enabled)
    if (link.email_verified) {
      if (!input.verificationCode) {
        return { ok: false, reason: "verification_required", link };
      }
      const { data: otp } = await admin
        .from("shared_link_verifications")
        .select("*")
        .eq("link_id", link.id)
        .eq("email", email)
        .is("verified_at", null)
        .gte("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!otp || sha256(input.verificationCode) !== otp.code_hash) {
        return { ok: false, reason: "verification_wrong", link };
      }

      // Mark verification consumed
      await admin
        .from("shared_link_verifications")
        .update({ verified_at: new Date().toISOString() })
        .eq("id", otp.id);
    }
  }

  // Agreement gate (caller checks separately if they have the signed agreement record)
  if (link.enable_agreement && link.agreement_id) {
    return {
      ok: true,
      link,
      requiresAgreement: { agreementId: link.agreement_id },
    };
  }

  return { ok: true, link };
}

// ── Core: OTP flow ────────────────────────────────────────────────────────

export async function requestEmailOtp(
  admin: SupabaseClient,
  linkId: string,
  email: string,
  ttlMinutes = 15
): Promise<{ code: string; expiresAt: Date }> {
  const code = generateOtp();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
  await admin.from("shared_link_verifications").insert({
    link_id: linkId,
    email: email.toLowerCase().trim(),
    code_hash: sha256(code),
    expires_at: expiresAt.toISOString(),
  });
  return { code, expiresAt };
}

// ── Core: Record view + analytics ─────────────────────────────────────────

export async function recordView(
  admin: SupabaseClient,
  link: ShareLink,
  input: RecordViewInput
): Promise<{ viewId: string }> {
  const { data, error } = await admin
    .from("shared_link_views")
    .insert({
      link_id: link.id,
      user_id: link.user_id,
      viewer_email: input.email?.toLowerCase().trim() || null,
      viewer_name: input.name || null,
      verified: !!input.verified,
      ip_hash: input.ip ? hashIp(input.ip) : null,
      user_agent: input.userAgent || null,
      country: input.country || null,
      city: input.city || null,
      referer: input.referer || null,
      duration_ms: input.durationMs || null,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Failed to record view: ${error.message}`);

  // Increment view counter (best-effort; race-safe via RPC would be ideal)
  await admin
    .from("shared_links")
    .update({ view_count: link.view_count + 1 })
    .eq("id", link.id);

  return { viewId: data.id };
}

export async function markDownloaded(
  admin: SupabaseClient,
  viewId: string
): Promise<void> {
  await admin
    .from("shared_link_views")
    .update({ downloaded_at: new Date().toISOString() })
    .eq("id", viewId);
}

// ── Core: CRUD rest ───────────────────────────────────────────────────────

export async function updateShareLink(
  admin: SupabaseClient,
  linkId: string,
  userId: string,
  patch: Partial<CreateShareLinkOpts> & { isArchived?: boolean }
): Promise<ShareLink> {
  const updates: Record<string, unknown> = {};
  if (patch.name !== undefined) updates.name = patch.name;
  if (patch.password !== undefined)
    updates.password_hash = patch.password ? hashPassword(patch.password) : null;
  if (patch.expiresAt !== undefined)
    updates.expires_at = patch.expiresAt ? patch.expiresAt.toISOString() : null;
  else if (patch.expiresInDays !== undefined)
    updates.expires_at = new Date(
      Date.now() + patch.expiresInDays * 864e5
    ).toISOString();
  if (patch.emailProtected !== undefined)
    updates.email_protected = patch.emailProtected;
  if (patch.emailVerified !== undefined)
    updates.email_verified = patch.emailVerified;
  if (patch.allowList !== undefined) updates.allow_list = patch.allowList;
  if (patch.denyList !== undefined) updates.deny_list = patch.denyList;
  if (patch.allowDownload !== undefined)
    updates.allow_download = patch.allowDownload;
  if (patch.enableNotification !== undefined)
    updates.enable_notification = patch.enableNotification;
  if (patch.enableWatermark !== undefined)
    updates.enable_watermark = patch.enableWatermark;
  if (patch.watermarkConfig !== undefined)
    updates.watermark_config = patch.watermarkConfig;
  if (patch.enableAgreement !== undefined)
    updates.enable_agreement = patch.enableAgreement;
  if (patch.agreementId !== undefined)
    updates.agreement_id = patch.agreementId;
  if (patch.maxViews !== undefined) updates.max_views = patch.maxViews;
  if (patch.isArchived !== undefined) updates.is_archived = patch.isArchived;

  const { data, error } = await admin
    .from("shared_links")
    .update(updates)
    .eq("id", linkId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update link: ${error.message}`);
  return data as ShareLink;
}

export async function revokeShareLink(
  admin: SupabaseClient,
  linkId: string,
  userId: string
): Promise<void> {
  const { error } = await admin
    .from("shared_links")
    .update({ is_archived: true })
    .eq("id", linkId)
    .eq("user_id", userId);
  if (error) throw new Error(`Failed to revoke link: ${error.message}`);
}

export async function deleteShareLink(
  admin: SupabaseClient,
  linkId: string,
  userId: string
): Promise<void> {
  const { error } = await admin
    .from("shared_links")
    .delete()
    .eq("id", linkId)
    .eq("user_id", userId);
  if (error) throw new Error(`Failed to delete link: ${error.message}`);
}

// ── Core: Analytics ───────────────────────────────────────────────────────

export interface LinkStats {
  totalViews: number;
  uniqueViewers: number;
  totalDownloads: number;
  recentViews: Array<{
    email: string | null;
    name: string | null;
    viewedAt: string;
    country: string | null;
    durationMs: number | null;
  }>;
}

export async function getLinkStats(
  admin: SupabaseClient,
  linkId: string,
  userId: string
): Promise<LinkStats> {
  // Ownership check
  const { data: link } = await admin
    .from("shared_links")
    .select("id")
    .eq("id", linkId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!link) throw new Error("Link not found");

  const { data: views } = await admin
    .from("shared_link_views")
    .select("viewer_email, viewer_name, viewed_at, country, duration_ms, downloaded_at")
    .eq("link_id", linkId)
    .order("viewed_at", { ascending: false })
    .limit(100);

  const v = views || [];
  const uniqueEmails = new Set(
    v.map((x) => x.viewer_email).filter((e): e is string => !!e)
  );
  const downloads = v.filter((x) => x.downloaded_at).length;

  return {
    totalViews: v.length,
    uniqueViewers: uniqueEmails.size || v.length,
    totalDownloads: downloads,
    recentViews: v.slice(0, 20).map((x) => ({
      email: x.viewer_email,
      name: x.viewer_name,
      viewedAt: x.viewed_at,
      country: x.country,
      durationMs: x.duration_ms,
    })),
  };
}
