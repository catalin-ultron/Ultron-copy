export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { encrypt } from "@/lib/encryption";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Map Google scopes to integration providers
const SCOPE_TO_PROVIDER: Record<string, string> = {
  "https://www.googleapis.com/auth/gmail.send": "gmail",
  "https://www.googleapis.com/auth/gmail.readonly": "gmail",
  "https://www.googleapis.com/auth/calendar": "google_calendar",
  "https://www.googleapis.com/auth/calendar.events": "google_calendar",
  "https://www.googleapis.com/auth/drive.readonly": "google_drive",
  "https://www.googleapis.com/auth/contacts.readonly": "google_contacts",
};

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const stateParam = requestUrl.searchParams.get("state");
  const errorParam = requestUrl.searchParams.get("error");

  if (errorParam) {
    console.error("[Google Callback] Google returned error:", errorParam);
    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=" + encodeURIComponent(errorParam));
  }

  // Decode state — supports both new JSON format and legacy plain userId
  let userId: string | null = null;
  let service: string = "base";
  let returnTo: string = "/dashboard/integrations";
  if (stateParam) {
    try {
      const decoded = JSON.parse(Buffer.from(stateParam, "base64url").toString());
      userId = decoded.userId;
      service = decoded.service || "base";
      if (decoded.returnTo) returnTo = decoded.returnTo;
    } catch {
      // Legacy: state is just the userId
      userId = stateParam;
    }
  }

  if (!code || !userId) {
    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=missing_params");
  }

  try {
    const clientId = process.env.GOOGLE_WORKSPACE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID!;
    const clientSecret = process.env.GOOGLE_WORKSPACE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET!;

    if (!clientId || !clientSecret) {
      return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=missing_credentials");
    }

    // Exchange code for tokens
    const redirectUri = "https://app.51ultron.com/api/google/callback";
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokens = await tokenResponse.json();

    if (!tokens.access_token) {
      console.error("[Google Callback] No access_token:", tokens.error_description || tokens.error);
      return NextResponse.redirect(
        "https://app.51ultron.com/dashboard/integrations?google=error&reason=" +
          encodeURIComponent(tokens.error_description || tokens.error || "no_access_token")
      );
    }

    // Get the user's Google email
    let googleEmail: string | null = null;
    try {
      const userinfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (userinfoRes.ok) {
        const userinfo = await userinfoRes.json();
        googleEmail = userinfo.email || null;
      }
    } catch { /* ignore */ }

    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Encrypt tokens
    let encryptedAccessToken: string;
    let encryptedRefreshToken: string | null = null;
    try {
      encryptedAccessToken = encrypt(tokens.access_token);
      encryptedRefreshToken = tokens.refresh_token ? encrypt(tokens.refresh_token) : null;
    } catch {
      return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=encryption_failed");
    }

    const tokenExpiry = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();
    const scopeArray = (tokens.scope || "").split(" ").filter(Boolean);

    // Upsert into google_tokens
    const tokenData: Record<string, unknown> = {
      user_id: userId,
      access_token: encryptedAccessToken,
      token_expiry: tokenExpiry,
      scopes: scopeArray,
      google_email: googleEmail,
      updated_at: new Date().toISOString(),
    };
    if (encryptedRefreshToken) {
      tokenData.refresh_token = encryptedRefreshToken;
    }

    const { error: upsertErr } = await db
      .from("google_tokens")
      .upsert(tokenData, { onConflict: "user_id" });

    if (upsertErr) {
      console.error("[Google Callback] google_tokens upsert error:", upsertErr.message);
    }

    // Clean up duplicate rows
    const { data: allRows } = await db
      .from("google_tokens")
      .select("id, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (allRows && allRows.length > 1) {
      const idsToDelete = allRows.slice(1).map((r: { id: string }) => r.id);
      await db.from("google_tokens").delete().in("id", idsToDelete);
    }

    // ── Detect granted scopes and register integrations ─────────────────────
    const grantedProviders = new Set<string>();
    for (const scope of scopeArray) {
      const provider = SCOPE_TO_PROVIDER[scope];
      if (provider) grantedProviders.add(provider);
    }

    if (grantedProviders.size > 0) {
      const integrationRows = Array.from(grantedProviders).map((provider) => ({
        user_id: userId,
        provider,
        status: "active",
        metadata: { connected_via: "google_oauth", google_email: googleEmail },
        updated_at: new Date().toISOString(),
      }));
      const { error: intErr } = await db
        .from("integrations")
        .upsert(integrationRows, { onConflict: "user_id,provider" });

      if (intErr) {
        console.error("[Google Callback] integrations upsert error:", intErr.message);
      }
      console.log("[Google Callback] Registered integrations:", Array.from(grantedProviders).join(", "));
    }

    console.log("[Google Callback] SUCCESS — service:", service, "scopes:", scopeArray.length, "integrations:", grantedProviders.size);

    // Redirect with the service that was connected
    const connectedParam = grantedProviders.size > 0
      ? `connected=${Array.from(grantedProviders).join(",")}`
      : "connected=google";

    const separator = returnTo.includes("?") ? "&" : "?";
    return NextResponse.redirect(`https://app.51ultron.com${returnTo}${separator}${connectedParam}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Callback] EXCEPTION:", msg);
    const separator = returnTo.includes("?") ? "&" : "?";
    return NextResponse.redirect(`https://app.51ultron.com${returnTo}${separator}google=error&reason=` + encodeURIComponent(msg));
  }
}
