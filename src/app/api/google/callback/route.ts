export const dynamic = 'force-dynamic';

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { encrypt } from "@/lib/encryption";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Only create integration entries for services we actually have scopes for
const GOOGLE_SERVICES = [
  "gmail",
  "google_calendar",
];

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const userId = requestUrl.searchParams.get("state");
  const errorParam = requestUrl.searchParams.get("error");

  console.log("[Google Callback] === Callback received ===");
  console.log("[Google Callback] Has code:", !!code);
  console.log("[Google Callback] Has state (userId):", !!userId, userId ? `(${userId.substring(0, 8)}...)` : "");
  console.log("[Google Callback] Error param:", errorParam || "none");

  // Google may return an error param if user denied consent or something went wrong
  if (errorParam) {
    console.error("[Google Callback] Google returned error:", errorParam);
    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=" + encodeURIComponent(errorParam));
  }

  if (!code || !userId) {
    console.error("[Google Callback] Missing code or state. code:", !!code, "state:", !!userId);
    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=missing_params");
  }

  try {
    const clientId = process.env.GOOGLE_WORKSPACE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID!;
    const clientSecret = process.env.GOOGLE_WORKSPACE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET!;

    // Log env var presence (never values)
    const clientIdSource = process.env.GOOGLE_WORKSPACE_CLIENT_ID ? "GOOGLE_WORKSPACE_CLIENT_ID" : process.env.GOOGLE_CLIENT_ID ? "GOOGLE_CLIENT_ID" : "MISSING";
    const clientSecretSource = process.env.GOOGLE_WORKSPACE_CLIENT_SECRET ? "GOOGLE_WORKSPACE_CLIENT_SECRET" : process.env.GOOGLE_CLIENT_SECRET ? "GOOGLE_CLIENT_SECRET" : "MISSING";
    console.log("[Google Callback] Client ID source:", clientIdSource);
    console.log("[Google Callback] Client Secret source:", clientSecretSource);
    console.log("[Google Callback] Client ID (first 10 chars):", clientId?.substring(0, 10) + "...");
    console.log("[Google Callback] ENCRYPTION_SECRET set:", !!process.env.ENCRYPTION_SECRET);
    console.log("[Google Callback] SUPABASE_SERVICE_ROLE_KEY set:", !!supabaseServiceKey);

    if (!clientId || !clientSecret) {
      console.error("[Google Callback] FAILED: Missing credentials. clientId:", !!clientId, "clientSecret:", !!clientSecret);
      return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=missing_credentials");
    }

    // Exchange code for tokens
    const redirectUri = "https://app.51ultron.com/api/google/callback";
    console.log("[Google Callback] Exchanging code for tokens...");
    console.log("[Google Callback] Redirect URI:", redirectUri);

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

    console.log("[Google Callback] Token exchange HTTP status:", tokenResponse.status);
    console.log("[Google Callback] Has access_token:", !!tokens.access_token);
    console.log("[Google Callback] Has refresh_token:", !!tokens.refresh_token);
    console.log("[Google Callback] Token type:", tokens.token_type || "none");
    console.log("[Google Callback] Expires in:", tokens.expires_in || "none");
    console.log("[Google Callback] Scope:", tokens.scope || "none");

    if (!tokens.access_token) {
      console.error("[Google Callback] FAILED: No access_token.");
      console.error("[Google Callback] Error:", tokens.error || "unknown");
      console.error("[Google Callback] Error description:", tokens.error_description || "none");
      console.error("[Google Callback] Full response keys:", Object.keys(tokens).join(", "));
      return NextResponse.redirect(
        "https://app.51ultron.com/dashboard/integrations?google=error&reason=" +
          encodeURIComponent(tokens.error_description || tokens.error || "no_access_token")
      );
    }

    // Get the user's Google email
    let googleEmail: string | null = null;
    try {
      console.log("[Google Callback] Fetching userinfo...");
      const userinfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      console.log("[Google Callback] Userinfo HTTP status:", userinfoRes.status);
      if (userinfoRes.ok) {
        const userinfo = await userinfoRes.json();
        googleEmail = userinfo.email || null;
        console.log("[Google Callback] Google email:", googleEmail);
      } else {
        console.error("[Google Callback] Userinfo failed:", userinfoRes.status, await userinfoRes.text().catch(() => ""));
      }
    } catch (e) {
      console.error("[Google Callback] Userinfo exception:", e instanceof Error ? e.message : String(e));
    }

    // Use service role to bypass RLS - this is a server-side callback with no user session
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Encrypt tokens
    let encryptedAccessToken: string;
    let encryptedRefreshToken: string | null = null;
    try {
      console.log("[Google Callback] Encrypting tokens...");
      encryptedAccessToken = encrypt(tokens.access_token);
      encryptedRefreshToken = tokens.refresh_token ? encrypt(tokens.refresh_token) : null;
      console.log("[Google Callback] Encryption successful");
    } catch (encErr) {
      const encMsg = encErr instanceof Error ? encErr.message : String(encErr);
      console.error("[Google Callback] ENCRYPTION FAILED:", encMsg);
      console.error("[Google Callback] Check that ENCRYPTION_SECRET is set correctly on Vercel");
      return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=encryption_failed");
    }

    const tokenExpiry = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();

    // Upsert into google_tokens
    // Use .limit(1) instead of .single() — .single() causes PGRST116 when
    // duplicate rows exist, which silently falls through to INSERT, creating
    // MORE duplicates in a vicious cycle. .limit(1) always works.
    console.log("[Google Callback] Checking existing google_tokens...");
    const { data: existingRows, error: fetchErr } = await db
      .from("google_tokens")
      .select("id")
      .eq("user_id", userId)
      .limit(1);

    if (fetchErr) {
      console.error("[Google Callback] Error fetching existing token:", fetchErr.message, "code:", fetchErr.code);
    }

    const existingToken = existingRows?.[0] ?? null;
    console.log("[Google Callback] Existing rows found:", existingRows?.length ?? 0);

    // Google returns scope as a space-separated string; DB column is text[]
    const scopeArray = (tokens.scope || "").split(" ").filter(Boolean);

    if (existingToken) {
      console.log("[Google Callback] Updating existing google_tokens row:", existingToken.id);
      const updateData: Record<string, unknown> = {
        access_token: encryptedAccessToken,
        token_expiry: tokenExpiry,
        scopes: scopeArray,
        google_email: googleEmail,
        updated_at: new Date().toISOString(),
      };
      if (encryptedRefreshToken) {
        updateData.refresh_token = encryptedRefreshToken;
      }
      // Update ALL rows for this user (in case duplicates exist)
      const { error: updateErr } = await db
        .from("google_tokens")
        .update(updateData)
        .eq("user_id", userId);
      if (updateErr) {
        console.error("[Google Callback] DB update error:", updateErr.message, "code:", updateErr.code);
      } else {
        console.log("[Google Callback] google_tokens updated OK");
      }

      // Clean up duplicates — keep only the most recently updated row
      const { data: allRows } = await db
        .from("google_tokens")
        .select("id, updated_at")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false });
      if (allRows && allRows.length > 1) {
        const idsToDelete = allRows.slice(1).map((r: { id: string }) => r.id);
        console.log(`[Google Callback] Cleaning up ${idsToDelete.length} duplicate token rows`);
        await db.from("google_tokens").delete().in("id", idsToDelete);
      }
    } else {
      console.log("[Google Callback] Inserting new google_tokens row");
      const { error: insertErr } = await db.from("google_tokens").insert({
        user_id: userId,
        access_token: encryptedAccessToken,
        refresh_token: encryptedRefreshToken || "",
        token_expiry: tokenExpiry,
        scopes: scopeArray,
        google_email: googleEmail,
      });
      if (insertErr) {
        console.error("[Google Callback] DB insert error:", insertErr.message, "code:", insertErr.code);
      } else {
        console.log("[Google Callback] google_tokens inserted OK");
      }
    }

    // Upsert integrations for each Google service
    console.log("[Google Callback] Upserting", GOOGLE_SERVICES.length, "integration rows...");
    for (const provider of GOOGLE_SERVICES) {
      const { data: existingRows2 } = await db
        .from("integrations")
        .select("id")
        .eq("user_id", userId)
        .eq("provider", provider)
        .limit(1);

      const existing = existingRows2?.[0] ?? null;

      if (existing) {
        const { error: upErr } = await db
          .from("integrations")
          .update({ status: "active", updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("provider", provider);
        if (upErr) console.error(`[Google Callback] Error updating ${provider}:`, upErr.message);
      } else {
        const { error: inErr } = await db.from("integrations").insert({
          user_id: userId,
          provider,
          status: "active",
        });
        if (inErr) console.error(`[Google Callback] Error inserting ${provider}:`, inErr.message);
      }
    }

    console.log("[Google Callback] === SUCCESS === user:", userId.substring(0, 8) + "...", "email:", googleEmail);

    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=connected");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.error("[Google Callback] EXCEPTION:", msg);
    if (stack) console.error("[Google Callback] Stack:", stack);
    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error&reason=" + encodeURIComponent(msg));
  }
}
