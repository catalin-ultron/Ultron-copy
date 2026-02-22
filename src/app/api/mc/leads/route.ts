import { authenticateMcRequest, corsHeaders } from "@/lib/mc-auth";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient, User } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/** Valid columns on the leads table — only these are inserted */
const LEAD_COLUMNS = [
  "name", "email", "title", "company", "company_domain",
  "linkedin_url", "company_size", "industry", "location",
  "score", "status", "research_summary", "enrichment_data",
  "outreach_history",
] as const;

function pickLeadFields(body: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const col of LEAD_COLUMNS) {
    if (body[col] !== undefined) row[col] = body[col];
  }
  return row;
}

async function getSessionAuth(req: Request): Promise<{ db: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return { db: client, user };
  return null;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * GET /api/mc/leads — UI reads leads for the logged-in user.
 * Uses service role key to bypass RLS.
 */
export async function GET(req: Request) {
  try {
    const auth = await getSessionAuth(req);
    if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const db = createClient(supabaseUrl, serviceRoleKey);
    const { data, error } = await db
      .from("leads")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ leads: data || [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Leads GET] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/mc/leads — Agent creates a new lead via webhook auth.
 * Only whitelisted lead columns are inserted.
 */
export async function POST(req: Request) {
  try {
    const auth = await authenticateMcRequest(req);
    if ("error" in auth) {
      return Response.json({ error: auth.error }, { status: auth.status, headers: corsHeaders });
    }
    const { userId, supabase, body } = auth;

    const { name } = body as { name: string };

    if (!name) {
      return Response.json(
        { error: "name is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const row = pickLeadFields(body);

    const { error: insertError } = await supabase.from("leads").insert({
      ...row,
      user_id: userId,
      name,
      score: (row.score as number) ?? 0,
      status: (row.status as string) ?? "new",
      outreach_history: (row.outreach_history as unknown[]) ?? [],
      enrichment_data: (row.enrichment_data as Record<string, unknown>) ?? {},
    });

    if (insertError) {
      console.error("[Leads POST] Insert error:", insertError.message);
      return Response.json(
        { error: insertError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("MC leads error:", msg);
    return Response.json({ error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
