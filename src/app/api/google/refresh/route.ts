export const dynamic = 'force-dynamic';

import { refreshGoogleToken } from "@/lib/google";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const userId = body.user_id;

    if (!userId) {
      return Response.json({ error: "user_id required" }, { status: 400 });
    }

    const accessToken = await refreshGoogleToken(userId);
    if (!accessToken) {
      return Response.json({ error: "Failed to refresh token" }, { status: 500 });
    }

    return Response.json({ access_token: accessToken });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Google Refresh] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
