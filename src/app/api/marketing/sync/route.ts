/**
 * POST /api/marketing/sync
 * Sync all Supabase users to Customer.io for marketing campaigns.
 * Protected by admin secret.
 */

import { NextRequest, NextResponse } from "next/server";
import { syncAllUsers } from "@/lib/customerio";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  // Simple admin auth — use CRON_SECRET or a dedicated marketing secret
  const authHeader = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET || process.env.MARKETING_ADMIN_SECRET;
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await syncAllUsers();
    return NextResponse.json({
      ok: true,
      synced: result.synced,
      errors: result.errors.length > 0 ? result.errors : undefined,
    });
  } catch (err) {
    console.error("[marketing/sync] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 }
    );
  }
}
