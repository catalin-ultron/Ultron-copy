import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

// CORS: allow the configured app URL (works for both localhost dev and production)
const allowedOrigin = process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com";

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret, x-workspace-code, Authorization",
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type UntypedSupabaseClient = SupabaseClient<any, "public", any>;

export type McAuthResult =
  | { userId: string; supabase: UntypedSupabaseClient; body: Record<string, unknown> }
  | { error: string; status: number };

export async function authenticateMcRequest(req: Request): Promise<McAuthResult> {
  if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
    return { error: "Unauthorized", status: 401 };
  }

  const body = await req.json();
  const { workspace_code } = body;

  if (!workspace_code) {
    return { error: "workspace_code is required", status: 400 };
  }

  // Service role key bypasses RLS — safe because we authenticate via webhook secret
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase: UntypedSupabaseClient = createClient<any>(supabaseUrl, serviceRoleKey);

  const { data: profiles, error: dbError } = await supabase
    .from("profiles")
    .select("id")
    .eq("workspace_code", workspace_code)
    .limit(1);

  const profile = profiles?.[0];

  if (dbError || !profile) {
    return { error: "Invalid workspace code", status: 401 };
  }

  return { userId: profile.id, supabase, body };
}
