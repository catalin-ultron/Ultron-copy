import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret",
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type UntypedSupabaseClient = SupabaseClient<any, "public", any>;

export type McAuthResult =
  | { userId: string; supabase: UntypedSupabaseClient; body: Record<string, unknown> }
  | { error: string; status: number };

export async function authenticateMcRequest(req: Request): Promise<McAuthResult> {
  if (req.headers.get("x-webhook-secret") !== webhookSecret) {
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

  // Raw fetch to bypass any supabase-js quirks
  const res = await fetch(
    `${supabaseUrl}/rest/v1/profiles?workspace_code=eq.${encodeURIComponent(workspace_code)}&select=id&limit=1`,
    {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    },
  );
  const rows = await res.json();

  if (!res.ok || !Array.isArray(rows) || rows.length === 0) {
    return {
      error: "Invalid workspace code",
      status: 401,
      _diag: { httpStatus: res.status, rows, ws: workspace_code },
    } as McAuthResult;
  }

  return { userId: rows[0].id, supabase, body };
}
