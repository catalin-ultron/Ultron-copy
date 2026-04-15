/**
 * Unsubscribe endpoint.
 *
 *   GET /api/email/unsubscribe/:token
 *
 * Token is verified via HMAC (see src/lib/email/unsubscribe-token.ts). A valid
 * token writes a row to email_suppressions so future marketing emails are
 * filtered out at send time. Transactional emails (invoices, agreements,
 * share OTPs) are never suppressed.
 */
export const dynamic = "force-dynamic";

import { createClient } from "@supabase/supabase-js";
import { verifyUnsubscribeToken } from "@/lib/email/unsubscribe-token";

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
  const result = verifyUnsubscribeToken(params.token);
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
