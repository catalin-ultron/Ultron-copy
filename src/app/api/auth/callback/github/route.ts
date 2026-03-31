/**
 * GET /api/auth/callback/github
 *
 * GitHub OAuth callback. Exchanges the authorization code for an access token,
 * encrypts it, and stores it in the integrations table.
 * Then closes the popup with a postMessage to the parent window.
 */

import { createClient } from "@supabase/supabase-js";
import { encrypt } from "@/lib/encryption";

export const dynamic = "force-dynamic";

function popupHtml(success: boolean, error?: string) {
  const message = success
    ? JSON.stringify({ type: "ultron:oauth-success", provider: "github" })
    : JSON.stringify({ type: "ultron:oauth-error", provider: "github", error: error || "Unknown error" });

  return new Response(
    `<!DOCTYPE html><html><body><script>
      window.opener?.postMessage(${JSON.stringify(message)}, "*");
      window.close();
    </script><p>${success ? "GitHub connected! You can close this window." : `Error: ${error}`}</p></body></html>`,
    { headers: { "Content-Type": "text/html" } }
  );
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return popupHtml(false, error);
  }

  if (!code || !stateParam) {
    return popupHtml(false, "Missing code or state parameter");
  }

  // Decode state — { userId }
  let userId: string;
  try {
    const state = JSON.parse(Buffer.from(stateParam, "base64url").toString());
    userId = state.userId;
    if (!userId) throw new Error("No userId in state");
  } catch {
    return popupHtml(false, "Invalid state parameter");
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return popupHtml(false, "GitHub OAuth not configured — set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET");
  }

  // Exchange code for access token
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code }),
    signal: AbortSignal.timeout(10000),
  });

  if (!tokenRes.ok) {
    return popupHtml(false, `GitHub token exchange failed (${tokenRes.status})`);
  }

  const tokenData = await tokenRes.json();
  if (tokenData.error) {
    return popupHtml(false, tokenData.error_description || tokenData.error);
  }

  const accessToken: string = tokenData.access_token;
  if (!accessToken) {
    return popupHtml(false, "No access token returned by GitHub");
  }

  // Fetch GitHub username for metadata
  let login = "";
  try {
    const userRes = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${accessToken}`, "User-Agent": "Ultron" },
      signal: AbortSignal.timeout(5000),
    });
    if (userRes.ok) {
      const userData = await userRes.json();
      login = userData.login || "";
    }
  } catch { /* non-fatal */ }

  // Encrypt and upsert into integrations table
  try {
    const encryptedToken = encrypt(accessToken);
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const now = new Date().toISOString();
    const metadata = {
      scope: tokenData.scope || "",
      github_login: login,
      connected_via: "oauth",
    };

    const { data: existing } = await supabase
      .from("integrations")
      .select("id")
      .eq("user_id", userId)
      .eq("provider", "github")
      .single();

    if (existing) {
      await supabase
        .from("integrations")
        .update({ api_key_encrypted: encryptedToken, status: "active", metadata, updated_at: now })
        .eq("id", existing.id);
    } else {
      await supabase
        .from("integrations")
        .insert({ user_id: userId, provider: "github", api_key_encrypted: encryptedToken, status: "active", metadata, created_at: now, updated_at: now });
    }

    console.log(`[GitHub OAuth] Connected — user: ${userId.slice(0, 8)}, login: ${login}`);
    return popupHtml(true);
  } catch (err) {
    console.error("[GitHub OAuth] Failed to save token:", err);
    return popupHtml(false, "Failed to save credentials");
  }
}
