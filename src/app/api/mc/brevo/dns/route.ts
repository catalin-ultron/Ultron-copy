/**
 * POST /api/mc/brevo/dns
 *
 * Cloudflare DNS automation for Brevo domain verification.
 * Looks up the domain's Cloudflare zone, then creates the required DNS records.
 *
 * Actions:
 *   auto_setup — Automatically add Brevo DNS records to Cloudflare
 *   check_zone — Check if a domain is on Cloudflare (returns zone ID or null)
 */

import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";
import { findCloudflareZone, addCloudflareDnsRecords } from "@/lib/email/provider";

export const runtime = "nodejs";
export const maxDuration = 55;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret, Authorization",
};

function getDb() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

async function resolveUserId(workspaceCode: string): Promise<string | null> {
  const { data } = await getDb()
    .from("profiles")
    .select("id")
    .eq("workspace_code", workspaceCode)
    .single();
  return data?.id ?? null;
}

async function resolveUserFromBearer(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const { data } = await getDb().auth.getUser(auth.slice(7));
  return data.user?.id ?? null;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { workspace_code, action, params } = body as {
      workspace_code?: string;
      action: string;
      params?: Record<string, unknown>;
    };

    // Auth: Bearer token (dashboard) OR webhook secret (agents)
    let userId: string | null = null;
    if (req.headers.get("authorization")) {
      userId = await resolveUserFromBearer(req);
    } else if (safeCompare(req.headers.get("x-webhook-secret"), webhookSecret) && workspace_code) {
      userId = await resolveUserId(workspace_code);
    }

    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    if (!action) {
      return Response.json(
        { error: "action is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const domain = (params?.domain as string)?.toLowerCase().trim();
    if (!domain) {
      return Response.json(
        { ok: false, error: "params.domain is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    console.log(`[MC Brevo DNS] ${action} for domain ${domain}`);

    if (action === "check_zone") {
      const zoneId = await findCloudflareZone(domain);
      return Response.json(
        { ok: true, data: { domain, cloudflare: !!zoneId, zone_id: zoneId } },
        { headers: corsHeaders }
      );
    }

    if (action === "auto_setup") {
      // 1. Verify the user owns this domain in brevo_domains
      const db = createClient(supabaseUrl, supabaseServiceKey);
      const { data: domainRow } = await db
        .from("brevo_domains")
        .select("dns_records")
        .eq("user_id", userId)
        .eq("domain", domain)
        .single();

      if (!domainRow) {
        return Response.json(
          { ok: false, error: "Domain not found. Register it first via /api/mc/brevo/domain" },
          { headers: corsHeaders }
        );
      }

      // 2. Find Cloudflare zone
      const zoneId = await findCloudflareZone(domain);
      if (!zoneId) {
        return Response.json(
          { ok: false, error: `Domain ${domain} is not on Cloudflare. Add DNS records manually.` },
          { headers: corsHeaders }
        );
      }

      // 3. Parse the stored DNS records from Brevo
      const dnsRecords = domainRow.dns_records as Array<{
        type: string;
        host_name: string;
        value: string;
      }>;

      if (!dnsRecords || dnsRecords.length === 0) {
        return Response.json(
          { ok: false, error: "No DNS records found. Re-register the domain in Brevo." },
          { headers: corsHeaders }
        );
      }

      // 4. Create records in Cloudflare
      const cfRecords = dnsRecords.map((r) => ({
        type: r.type,
        name: r.host_name,
        content: r.value,
        ttl: 3600,
        proxied: false,
      }));

      const result = await addCloudflareDnsRecords(zoneId, cfRecords);

      return Response.json(
        {
          ok: result.ok,
          data: {
            domain,
            zone_id: zoneId,
            records_created: result.created,
            total_records: cfRecords.length,
            errors: result.errors,
          },
        },
        { headers: corsHeaders }
      );
    }

    return Response.json(
      { ok: false, error: `Unknown action: ${action}. Valid: auto_setup, check_zone` },
      { status: 400, headers: corsHeaders }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[MC Brevo DNS] Error:", msg);
    return Response.json({ ok: false, error: "Server error" }, { status: 500, headers: corsHeaders });
  }
}
