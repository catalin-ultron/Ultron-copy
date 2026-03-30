/**
 * POST /api/marketing/broadcast
 * Trigger a Customer.io broadcast campaign.
 * Protected by admin secret.
 *
 * Body: { broadcastId: number, data?: object, emails?: string[] }
 */

import { NextRequest, NextResponse } from "next/server";
import { triggerBroadcast } from "@/lib/customerio";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET || process.env.MARKETING_ADMIN_SECRET;
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { broadcastId, data, emails } = body;

    if (!broadcastId || typeof broadcastId !== "number") {
      return NextResponse.json({ error: "broadcastId (number) is required" }, { status: 400 });
    }

    const result = await triggerBroadcast({ broadcastId, data, emails });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[marketing/broadcast] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Broadcast failed" },
      { status: 500 }
    );
  }
}
