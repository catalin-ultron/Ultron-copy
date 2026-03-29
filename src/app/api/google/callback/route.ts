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
  const startTime = Date.now();
  const requestUrl = new URL(request.url);
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${requestUrl.protocol}//${requestUrl.host}`;
  const code = requestUrl.searchParams.get("code");
  const stateParam = requestUrl.searchParams.get("state");
  const errorParam = requestUrl.searchParams.get("error");

  console.log("[Google Callback] GET request — code present:", !!code, "code length:", code?.length ?? 0, "state present:", !!stateParam, "error:", errorParam || "(none)");

  if (errorParam) {
    console.error("[Google Callback] Google returned error:", errorParam, "error_description:", requestUrl.searchParams.get("error_description") || "(none)");
    return NextResponse.redirect(`${baseUrl}/dashboard/integrations?google=error&reason=${encodeURIComponent(errorParam)}`);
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
      console.log("[Google Callback] State decoded — user:", userId?.substring(0, 8) || "(none)", "service:", service, "returnTo:", returnTo);
    } catch {
      // Legacy: state is just the userId
      userId = stateParam;
      console.log("[Google Callback] State decoded (legacy) — user:", userId?.substring(0, 8) || "(none)");
    }
  }

  if (!code || !userId) {
    console.error("[Google Callback] Missing code or userId — code:", !!code, "userId:", !!userId);
    return NextResponse.redirect(`${baseUrl}/dashboard/integrations?google=error&reason=missing_params`);
  }

  try {
    const clientId = process.env.GOOGLE_WORKSPACE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID!;
    const clientSecret = process.env.GOOGLE_WORKSPACE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET!;

    console.log("[Google Callback] Env check — SUPABASE_URL present:", !!supabaseUrl, "SERVICE_KEY present:", !!supabaseServiceKey, "CLIENT_ID present:", !!clientId, "CLIENT_SECRET present:", !!clientSecret, "APP_URL:", baseUrl);

    if (!clientId || !clientSecret) {
      console.error("[Google Callback] Missing Google credentials — CLIENT_ID:", !!clientId, "CLIENT_SECRET:", !!clientSecret);
      return NextResponse.redirect(`${baseUrl}/dashboard/integrations?google=error&reason=missing_credentials`);
    }

    // Exchange code for tokens
    const redirectUri = `${baseUrl}/api/google/callback`;
    console.log("[Google Callback] Token exchange — URL: https://oauth2.googleapis.com/token, redirect_uri:", redirectUri);
    const tokenExchangeStart = Date.now();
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
    console.log("[Google Callback] Token response — status:", tokenResponse.status, "has access_token:", !!tokens.access_token, "has refresh_token:", !!tokens.refresh_token, "expires_in:", tokens.expires_in || "(none)", "scope count:", (tokens.scope || "").split(" ").filter(Boolean).length, "error:", tokens.error || "(none)", "duration:", Date.now() - tokenExchangeStart, "ms");

    if (!tokens.access_token) {
      console.error("[Google Callback] No access_token — error:", tokens.error, "description:", tokens.error_description);
      return NextResponse.redirect(
        `${baseUrl}/dashboard/integrations?google=error&reason=${encodeURIComponent(tokens.error_description || tokens.error || "no_access_token")}`
      );
    }

    // Get the user's Google email
    let googleEmail: string | null = null;
    try {
      const userinfoStart = Date.now();
      const userinfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (userinfoRes.ok) {
        const userinfo = await userinfoRes.json();
        googleEmail = userinfo.email || null;
        console.log("[Google Callback] Google email resolved:", googleEmail, "duration:", Date.now() - userinfoStart, "ms");
      } else {
        console.warn("[Google Callback] Userinfo fetch failed — status:", userinfoRes.status);
      }
    } catch (infoErr) {
      console.warn("[Google Callback] Userinfo fetch EXCEPTION:", infoErr instanceof Error ? infoErr.message : String(infoErr));
    }

    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Encrypt tokens
    let encryptedAccessToken: string;
    let encryptedRefreshToken: string | null = null;
    try {
      console.log("[Google Callback] Encrypting tokens — access_token length:", tokens.access_token.length, "refresh_token present:", !!tokens.refresh_token);
      encryptedAccessToken = encrypt(tokens.access_token);
      encryptedRefreshToken = tokens.refresh_token ? encrypt(tokens.refresh_token) : null;
      console.log("[Google Callback] Encryption success — encrypted access length:", encryptedAccessToken.length, "encrypted refresh length:", encryptedRefreshToken?.length ?? 0);
    } catch (encErr) {
      console.error("[Google Callback] Encryption FAILED:", encErr instanceof Error ? encErr.message : String(encErr));
      return NextResponse.redirect(`${baseUrl}/dashboard/integrations?google=error&reason=encryption_failed`);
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

    console.log("[Google Callback] Upserting google_tokens — user:", userId.substring(0, 8), "scopes:", scopeArray.length, "expiry:", tokenExpiry, "email:", googleEmail);
    const upsertStart = Date.now();
    const { error: upsertErr } = await db
      .from("google_tokens")
      .upsert(tokenData, { onConflict: "user_id" });

    if (upsertErr) {
      console.error("[Google Callback] google_tokens upsert FAILED:", upsertErr.message, "code:", upsertErr.code, "duration:", Date.now() - upsertStart, "ms");
    } else {
      console.log("[Google Callback] google_tokens upsert success — duration:", Date.now() - upsertStart, "ms");
    }

    // Clean up duplicate rows
    const { data: allRows } = await db
      .from("google_tokens")
      .select("id, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (allRows && allRows.length > 1) {
      const idsToDelete = allRows.slice(1).map((r: { id: string }) => r.id);
      console.log("[Google Callback] Cleaning up", idsToDelete.length, "duplicate google_token rows for user:", userId.substring(0, 8));
      await db.from("google_tokens").delete().in("id", idsToDelete);
    }

    // ── Detect granted scopes and register integrations ─────────────────────
    const grantedProviders = new Set<string>();
    for (const scope of scopeArray) {
      const provider = SCOPE_TO_PROVIDER[scope];
      if (provider) grantedProviders.add(provider);
    }

    console.log("[Google Callback] Granted scopes mapped to providers:", Array.from(grantedProviders).join(", ") || "(none)", "from", scopeArray.length, "total scopes");

    if (grantedProviders.size > 0) {
      const integrationRows = Array.from(grantedProviders).map((provider) => ({
        user_id: userId,
        provider,
        status: "active",
        metadata: { connected_via: "google_oauth", google_email: googleEmail },
        updated_at: new Date().toISOString(),
      }));
      const intUpsertStart = Date.now();
      const { error: intErr } = await db
        .from("integrations")
        .upsert(integrationRows, { onConflict: "user_id,provider" });

      if (intErr) {
        console.error("[Google Callback] integrations upsert FAILED:", intErr.message, "code:", intErr.code, "duration:", Date.now() - intUpsertStart, "ms");
      } else {
        console.log("[Google Callback] Registered integrations:", Array.from(grantedProviders).join(", "), "duration:", Date.now() - intUpsertStart, "ms");
      }
    }

    console.log("[Google Callback] SUCCESS — service:", service, "user:", userId.substring(0, 8), "email:", googleEmail, "scopes:", scopeArray.length, "integrations:", grantedProviders.size, "total duration:", Date.now() - startTime, "ms");

    // Redirect with the service that was connected
    const connectedParam = grantedProviders.size > 0
      ? `connected=${Array.from(grantedProviders).join(",")}`
      : "connected=google";

    const separator = returnTo.includes("?") ? "&" : "?";
    return NextResponse.redirect(`${baseUrl}${returnTo}${separator}${connectedParam}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Callback] EXCEPTION:", msg, "user:", userId?.substring(0, 8) || "(none)", "duration:", Date.now() - startTime, "ms");
    const separator = returnTo.includes("?") ? "&" : "?";
    return NextResponse.redirect(`${baseUrl}${returnTo}${separator}google=error&reason=` + encodeURIComponent(msg));
  }
}
