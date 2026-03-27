import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/webhooks/tiktok
 *
 * TikTok webhook endpoint for receiving platform events
 * (video status updates, account changes, etc.)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    console.log("[TikTok Webhook] Received event:", JSON.stringify(body).slice(0, 500));

    // TODO: Handle specific TikTok webhook events
    // - video.publish.complete
    // - account.deauthorize

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[TikTok Webhook] Error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// TikTok sends a GET request to verify the webhook URL
export async function GET() {
  return NextResponse.json({ status: "ok" });
}
