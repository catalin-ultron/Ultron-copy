export const dynamic = 'force-dynamic';

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { encrypt } from "@/lib/encryption";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const GOOGLE_SERVICES = [
  "gmail",
  "google_calendar",
  "google_drive",
  "google_docs",
  "google_sheets",
  "google_contacts",
];

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const userId = requestUrl.searchParams.get("state");

  if (!code || !userId) {
    console.error("[Google Callback] Missing code or state");
    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error");
  }

  try {
    const clientId = process.env.GOOGLE_WORKSPACE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID!;
    const clientSecret = process.env.GOOGLE_WORKSPACE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET!;

    // Exchange code for tokens
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: "https://app.51ultron.com/api/google/callback",
        grant_type: "authorization_code",
      }),
    });

    const tokens = await tokenResponse.json();

    if (!tokens.access_token) {
      console.error("[Google Callback] No access_token in response:", JSON.stringify(tokens));
      return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error");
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
    } catch (e) {
      console.error("[Google Callback] Failed to get userinfo:", e);
    }

    // Use service role to bypass RLS - this is a server-side callback with no user session
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Encrypt tokens
    let encryptedAccessToken: string;
    let encryptedRefreshToken: string | null = null;
    try {
      encryptedAccessToken = encrypt(tokens.access_token);
      encryptedRefreshToken = tokens.refresh_token ? encrypt(tokens.refresh_token) : null;
    } catch (encErr) {
      const encMsg = encErr instanceof Error ? encErr.message : String(encErr);
      console.error("[Google Callback] Encryption failed:", encMsg);
      return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error");
    }

    const tokenExpiry = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();

    // Upsert into google_tokens
    const { data: existingToken, error: fetchErr } = await db
      .from("google_tokens")
      .select("id")
      .eq("user_id", userId)
      .single();

    if (fetchErr && fetchErr.code !== "PGRST116") {
      console.error("[Google Callback] Error fetching existing token:", fetchErr.message);
    }

    if (existingToken) {
      const updateData: Record<string, unknown> = {
        access_token: encryptedAccessToken,
        token_expiry: tokenExpiry,
        scopes: tokens.scope || "",
        google_email: googleEmail,
        updated_at: new Date().toISOString(),
      };
      if (encryptedRefreshToken) {
        updateData.refresh_token = encryptedRefreshToken;
      }
      const { error: updateErr } = await db
        .from("google_tokens")
        .update(updateData)
        .eq("id", existingToken.id);
      if (updateErr) console.error("[Google Callback] Error updating google_tokens:", updateErr.message);
    } else {
      const { error: insertErr } = await db.from("google_tokens").insert({
        user_id: userId,
        access_token: encryptedAccessToken,
        refresh_token: encryptedRefreshToken || "",
        token_expiry: tokenExpiry,
        scopes: tokens.scope || "",
        google_email: googleEmail,
      });
      if (insertErr) console.error("[Google Callback] Error inserting google_tokens:", insertErr.message);
    }

    // Upsert integrations for each Google service
    for (const provider of GOOGLE_SERVICES) {
      const { data: existing } = await db
        .from("integrations")
        .select("id")
        .eq("user_id", userId)
        .eq("provider", provider)
        .single();

      if (existing) {
        const { error: upErr } = await db
          .from("integrations")
          .update({ status: "active", updated_at: new Date().toISOString() })
          .eq("id", existing.id);
        if (upErr) console.error(`[Google Callback] Error updating integration ${provider}:`, upErr.message);
      } else {
        const { error: inErr } = await db.from("integrations").insert({
          user_id: userId,
          provider,
          status: "active",
        });
        if (inErr) console.error(`[Google Callback] Error inserting integration ${provider}:`, inErr.message);
      }
    }

    console.log("[Google Callback] Connected Google Workspace for user:", userId, "email:", googleEmail);

    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=connected");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Callback] Error:", msg);
    return NextResponse.redirect("https://app.51ultron.com/dashboard/integrations?google=error");
  }
}
