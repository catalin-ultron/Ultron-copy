export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getConnection } from "@/lib/composio";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;
  const provider = url.searchParams.get("provider") || "";
  const returnTo = url.searchParams.get("returnTo") || "/dashboard/chat";
  const status = url.searchParams.get("status");
  const connectedAccountId = url.searchParams.get("connectedAccountId")
    || url.searchParams.get("connected_account_id");
  const errorParam = url.searchParams.get("error");

  const separator = returnTo.includes("?") ? "&" : "?";

  if (errorParam || status === "failed") {
    console.warn("[Composio Callback] OAuth failed:", { errorParam, status });
    return NextResponse.redirect(
      `${appUrl}${returnTo}${separator}composio=error&provider=${encodeURIComponent(provider)}`
    );
  }

  if (!connectedAccountId) {
    console.warn("[Composio Callback] Missing connectedAccountId");
    return NextResponse.redirect(
      `${appUrl}${returnTo}${separator}composio=error&reason=missing_id`
    );
  }

  try {
    const conn = await getConnection(connectedAccountId);
    if (conn.status !== "ACTIVE" && conn.status !== "INITIATED") {
      console.warn("[Composio Callback] Connection not active:", conn.status);
      return NextResponse.redirect(
        `${appUrl}${returnTo}${separator}composio=error&reason=not_active`
      );
    }

    const workspaceCode = conn.userId;
    if (!workspaceCode) {
      console.warn("[Composio Callback] No userId on connection");
      return NextResponse.redirect(
        `${appUrl}${returnTo}${separator}composio=error&reason=no_user`
      );
    }

    const db = createClient(supabaseUrl, supabaseServiceKey);

    const { data: profile } = await db
      .from("profiles")
      .select("id")
      .eq("workspace_code", workspaceCode)
      .single();
    if (!profile) {
      console.warn("[Composio Callback] No profile for workspace_code:", workspaceCode);
      return NextResponse.redirect(
        `${appUrl}${returnTo}${separator}composio=error&reason=profile_not_found`
      );
    }

    const metadata = {
      connected_via: "composio",
      composio_connected_account_id: connectedAccountId,
    };

    const { error: intErr } = await db.from("integrations").upsert({
      user_id: profile.id,
      provider,
      status: "active",
      metadata,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,provider" });

    if (intErr) {
      console.error("[Composio Callback] integrations upsert failed:", intErr.message);
    }

    // For channel providers (instagram / facebook / youtube) also upsert to
    // social_accounts so the Channels panel shows "Live" and social-publish
    // can detect Composio-backed connections to route posts correctly.
    const CHANNEL_PROVIDERS = new Set(["instagram", "facebook", "youtube"]);
    if (CHANNEL_PROVIDERS.has(provider)) {
      // social_accounts unique index is on (user_id, provider, provider_account_id).
      // Use the sentinel "composio" so reconnects update the same row instead
      // of inserting duplicates.
      const { error: saErr } = await db.from("social_accounts").upsert({
        user_id: profile.id,
        provider,
        provider_account_id: "composio",
        access_token: `composio:${connectedAccountId}`,
        status: "active",
        metadata,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,provider,provider_account_id" });
      if (saErr) {
        console.error("[Composio Callback] social_accounts upsert failed:", saErr.message);
      }
    }

    console.log("[Composio Callback] SUCCESS", {
      provider,
      user: profile.id.slice(0, 8),
      connectedAccountId,
    });

    return NextResponse.redirect(
      `${appUrl}${returnTo}${separator}composio=connected&provider=${encodeURIComponent(provider)}`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Composio Callback] EXCEPTION:", msg);
    return NextResponse.redirect(
      `${appUrl}${returnTo}${separator}composio=error&reason=${encodeURIComponent(msg)}`
    );
  }
}
