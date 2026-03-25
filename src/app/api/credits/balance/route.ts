export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function getUser(req: Request): Promise<User | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return user;
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return user;
  return null;
}

export async function GET(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    // Use service role to read credit_balance — anon key may be blocked by RLS
    const admin = createClient(supabaseUrl, supabaseServiceKey);
    const { data: profile, error } = await admin
      .from("profiles")
      .select("credit_balance")
      .eq("id", user.id)
      .single();

    console.log("[Credits Balance] user:", user.id, "profile:", JSON.stringify(profile), "error:", JSON.stringify(error), "serviceKey:", supabaseServiceKey ? "SET" : "MISSING");

    if (error) {
      return Response.json({ error: error.message, _debug: { userId: user.id, dbError: error.code } }, { status: 500 });
    }

    const balance = parseFloat(String(profile?.credit_balance ?? 0));

    return Response.json({
      balance,
      currency: "USD",
      _debug: { userId: user.id, rawBalance: profile?.credit_balance, hasServiceKey: !!supabaseServiceKey },
    }, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Credits Balance] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
