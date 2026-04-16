/**
 * HMAC-signed unsubscribe tokens.
 *
 * Format: <base64url(user_id:category)>.<base64url(hmac_sha256)>
 *
 * Keep this file isolated from the route handler — Next.js App Router only
 * allows specific exports from route.ts (HTTP methods + reserved names).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET = process.env.WEBHOOK_SECRET || "";

export type UnsubscribeCategory = "marketing" | "all";

export function signUnsubscribeToken(
  userId: string,
  category: UnsubscribeCategory = "marketing"
): string {
  const payload = Buffer.from(`${userId}:${category}`).toString("base64url");
  const sig = createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): {
  ok: boolean;
  userId?: string;
  category?: string;
} {
  if (!SECRET || !token.includes(".")) return { ok: false };
  const [payload, sig] = token.split(".");
  const expected = createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return { ok: false };
    if (!timingSafeEqual(a, b)) return { ok: false };
  } catch {
    return { ok: false };
  }
  const decoded = Buffer.from(payload, "base64url").toString("utf-8");
  const [userId, category] = decoded.split(":");
  if (!userId) return { ok: false };
  return { ok: true, userId, category: category || "marketing" };
}
