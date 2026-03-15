export const dynamic = "force-dynamic";

import { randomBytes, createHash } from "crypto";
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

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: RouteContext) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = createClient(supabaseUrl, supabaseServiceKey);

    // Verify ownership
    const { data: existing } = await db
      .from("deployments")
      .select("id, share_token_active")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!existing) {
      return Response.json({ error: "Deployment not found" }, { status: 404 });
    }

    // Generate cryptographically random token
    const token = randomBytes(32).toString("hex");
    const hash = createHash("sha256").update(token).digest("hex");

    const { error } = await db
      .from("deployments")
      .update({
        share_token: token,
        share_token_hash: hash,
        share_token_active: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) return Response.json({ error: error.message }, { status: 500 });

    const shareUrl = `https://app.51ultron.com/portal/${token}`;

    return Response.json({ share_url: shareUrl, token, active: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Share POST]", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
