import { createClient } from "@supabase/supabase-js";
import { safeCompare } from "@/lib/security";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const webhookSecret = process.env.WEBHOOK_SECRET!;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/ops/seed-leads
 *
 * One-shot demo lead seeder for workspace UTR-8PH3JN.
 * Auth: x-webhook-secret header.
 */
export async function POST(req: Request) {
  if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

  // Look up user_id for UTR-8PH3JN
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("workspace_code", "UTR-8PH3JN")
    .single();

  if (!profile) {
    return Response.json({ error: "Workspace UTR-8PH3JN not found" }, { status: 404 });
  }

  const userId = profile.id;

  const leads = [
    {
      user_id: userId,
      name: "James Tan",
      email: "j.tan@globalfreight.sg",
      title: "Head of Operations",
      company: "GlobalFreight Pte Ltd",
      industry: "Logistics",
      location: "Singapore",
      score: 82,
      status: "new",
      source: "specter",
      notes: "Cross-border trade specialist. 200+ employees. Expanding into Vietnam and Indonesia.",
      research_summary: "GlobalFreight handles 15,000+ TEUs monthly across ASEAN. Pain points: manual customs documentation, lack of real-time shipment visibility, fragmented carrier management.",
      outreach_history: [],
      enrichment_data: {},
    },
    {
      user_id: userId,
      name: "Sarah Chen",
      email: "s.chen@asialink-sc.com",
      title: "VP Supply Chain",
      company: "AsiaLink Supply Chain",
      industry: "Logistics",
      location: "Singapore",
      score: 75,
      status: "new",
      source: "specter",
      notes: "End-to-end supply chain for FMCG brands. Strong in cold chain logistics.",
      research_summary: "AsiaLink manages supply chains for 40+ FMCG brands. Pain points: cold chain compliance tracking, multi-modal transport coordination, invoice reconciliation delays.",
      outreach_history: [],
      enrichment_data: {},
    },
    {
      user_id: userId,
      name: "Michael Wong",
      email: "m.wong@tradeflow.sg",
      title: "CEO",
      company: "TradeFlow Solutions",
      industry: "Trade Finance",
      location: "Singapore",
      score: 90,
      status: "contacted",
      source: "specter",
      notes: "Trade finance platform connecting importers with freight forwarders. Series A funded.",
      research_summary: "TradeFlow digitizes trade finance workflows. Pain points: manual letter of credit processing, compliance with new Singapore trade regulations, scaling their API integrations.",
      outreach_history: [],
      enrichment_data: {},
    },
    {
      user_id: userId,
      name: "David Lim",
      email: "d.lim@pacificbridge.com",
      title: "Director of Business Development",
      company: "PacificBridge Logistics",
      industry: "Logistics",
      location: "Singapore",
      score: 68,
      status: "new",
      source: "specter",
      notes: "Specializes in Singapore-China trade corridor. 50-100 employees.",
      research_summary: "PacificBridge focuses on the China-ASEAN corridor. Pain points: customs clearance delays at Tuas checkpoint, rising container costs, need for automated booking systems.",
      outreach_history: [],
      enrichment_data: {},
    },
    {
      user_id: userId,
      name: "Rachel Ng",
      email: "r.ng@meridiancargo.sg",
      title: "CFO",
      company: "MeridianCargo International",
      industry: "Freight Forwarding",
      location: "Singapore",
      score: 85,
      status: "qualified",
      source: "cortex",
      notes: "International freight forwarding. Publicly listed on SGX. 500+ employees.",
      research_summary: "MeridianCargo reported SGD 180M revenue. Pain points: margin compression from digital forwarders, legacy TMS migration, ESG reporting for Scope 3 emissions.",
      outreach_history: [],
      enrichment_data: {},
    },
  ];

  const { error } = await supabase.from("leads").insert(leads);

  if (error) {
    console.error("[seed-leads] Insert error:", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }

  console.log(`[seed-leads] Inserted ${leads.length} demo leads for UTR-8PH3JN (user ${userId.substring(0, 8)}...)`);
  return Response.json({ ok: true, inserted: leads.length });
}

/**
 * DELETE /api/ops/seed-leads
 *
 * Deletes the 5 seed demo leads by email.
 * Auth: x-webhook-secret header.
 */
export async function DELETE(req: Request) {
  if (!safeCompare(req.headers.get("x-webhook-secret"), webhookSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createClient<any>(supabaseUrl, serviceRoleKey);

  // Delete by company name (matches user's SQL) AND by email as fallback
  const SEED_COMPANIES = [
    "GlobalFreight Pte Ltd",
    "AsiaLink Supply Chain",
    "TradeFlow Solutions",
    "PacificBridge Logistics",
    "MeridianCargo International",
  ];

  const SEED_EMAILS = [
    "j.tan@globalfreight.sg",
    "s.chen@asialink-sc.com",
    "m.wong@tradeflow.sg",
    "d.lim@pacificbridge.com",
    "r.ng@meridiancargo.sg",
  ];

  const deleted: string[] = [];
  const errors: string[] = [];

  // Delete by company name first (catches all variations)
  for (const company of SEED_COMPANIES) {
    const { data, error } = await supabase
      .from("leads")
      .delete()
      .eq("company", company)
      .select("id, name");

    if (error) {
      errors.push(`company ${company}: ${error.message}`);
    } else if (data?.length) {
      deleted.push(...data.map((d: { name: string }) => `${d.name} (${company})`));
    }
  }

  // Also delete by email as fallback
  for (const email of SEED_EMAILS) {
    const { data, error } = await supabase
      .from("leads")
      .delete()
      .eq("email", email)
      .select("id, name");

    if (error) {
      errors.push(`${email}: ${error.message}`);
    } else if (data?.length) {
      deleted.push(...data.map((d: { name: string }) => d.name));
    }
  }

  console.log(`[seed-leads] Deleted ${deleted.length} seed leads:`, deleted.join(", "));
  return Response.json({ ok: true, deleted: deleted.length, names: deleted, errors });
}
