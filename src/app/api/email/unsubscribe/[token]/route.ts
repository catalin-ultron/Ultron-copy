/**
 * Unsubscribe endpoint.
 *
 *   GET /api/email/unsubscribe/:token
 *
 * The token is an HMAC over `{user_id}:{category}` signed with WEBHOOK_SECRET.
 * Presenting a valid token writes a row to email_suppressions so future
 * marketing emails are filtered out at send time. Transactional emails
 * (invoices, agreements, share OTPs) are never suppressed.
 *
 * Tokens are opaque and include the user id + category, so the unsubscribe
 * link is bearer-grade but scoped: someone who intercepts it can only
 * unsubscribe that specific user from that specific category.
 */
export const dynamic = "force-dynamic";

import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const SECRET = process.env.WEBHOOK_SECRET || "";

export function signUnsubscribeToken(
  userId: string,
  category: "marketing" | "all" = "marketing"
): string {
  const payload = Buffer.from(`${userId}:${category}`).toString("base64url");
  const sig = createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verify(token: string): {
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

function renderPage(title: string, body: string): Response {
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
    <style>
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#f4f4f5;color:#0a0a0a;margin:0;padding:0;display:flex;align-items:center;justify-content:center;min-height:100vh}
      main{background:#fff;border-radius:12px;padding:40px 32px;max-width:520px;text-align:center;box-shadow:0 1px 2px rgba(0,0,0,.04)}
      h1{margin:0 0 12px;font-size:24px}
      p{color:#27272a;line-height:1.5}
      a{color:#0a0a0a}
    </style></head><body><main>${body}</main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

export async function GET(
  _req: Request,
  { params }: { params: { token: string } }
) {
  const result = verify(params.token);
  if (!result.ok) {
    return renderPage(
      "Invalid link",
      `<h1>This link is invalid or has expired.</h1>
       <p>If you meant to unsubscribe, please use the link from the latest Ultron email you received.</p>`
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return renderPage(
      "Server error",
      `<h1>Something went wrong.</h1><p>Please try again in a few minutes.</p>`
    );
  }

  const db = createClient(url, key);
  await db.from("email_suppressions").upsert(
    {
      user_id: result.userId,
      category: result.category,
      source: "user_unsubscribe",
    },
    { onConflict: "user_id,category" }
  );

  return renderPage(
    "Unsubscribed",
    `<h1>You are unsubscribed.</h1>
     <p>You will no longer receive ${result.category === "all" ? "any" : result.category} emails from Ultron.</p>
     <p>Transactional emails (receipts, agreements, account security) will still reach you, as required.</p>
     <p style="margin-top:24px;color:#71717a;font-size:13px">Changed your mind? <a href="https://app.51ultron.com/settings/notifications">Re-enable from settings</a>.</p>`
  );
}
