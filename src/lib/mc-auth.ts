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

// ── In-memory rate limiter: 60 req/min per workspace ──────────────────────────
const rlMap = new Map<string, { count: number; resetAt: number }>();
const RL_LIMIT = 60;
const RL_WINDOW_MS = 60_000;
const RL_CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // clean up every 5 minutes
let rlLastCleanup = Date.now();

function checkRateLimit(workspaceCode: string): boolean {
  const now = Date.now();
  // Lazy cleanup every 5 minutes to prevent memory leak
  if (now - rlLastCleanup > RL_CLEANUP_INTERVAL_MS) {
    for (const [key, entry] of rlMap.entries()) {
      if (entry.resetAt < now) rlMap.delete(key);
    }
    rlLastCleanup = now;
  }
  const entry = rlMap.get(workspaceCode);
  if (!entry || entry.resetAt <= now) {
    rlMap.set(workspaceCode, { count: 1, resetAt: now + RL_WINDOW_MS });
    return true;
  }
  if (entry.count >= RL_LIMIT) return false;
  entry.count++;
  return true;
}
// ──────────────────────────────────────────────────────────────────────────────

export async function authenticateMcRequest(req: Request): Promise<McAuthResult> {
  if (req.headers.get("x-webhook-secret") !== webhookSecret) {
    return { error: "Unauthorized", status: 401 };
  }

  const body = await req.json();
  const { workspace_code } = body;
  console.log('[mc-auth] request authenticated, workspace:', body?.workspace_code, 'endpoint:', req.url);

  if (!workspace_code) {
    return { error: "workspace_code is required", status: 400 };
  }

  // Rate limit: 60 requests per workspace per minute
  if (!checkRateLimit(workspace_code)) {
    return { error: "Rate limit exceeded", status: 429 };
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
