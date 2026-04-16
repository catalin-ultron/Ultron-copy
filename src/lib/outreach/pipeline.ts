/**
 * Outreach Pipeline Engine
 *
 * SOURCE → FILTER → ENRICH → RESEARCH → SYNTHESIZE (score + extract + generate) → ACTIVATE
 *
 * Each phase processes a batch of pipeline leads, advancing their stage.
 * Called by /api/cron/pipeline or triggered manually via chat tools.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { extractDossier, generateOutreach, scoreLead } from "@/lib/cloudflare-ai";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface Campaign {
  id: string;
  user_id: string;
  name: string;
  status: string;
  icp_criteria: Record<string, unknown>;
  source_config: Record<string, unknown>;
  sender_context: string | null;
  sequence_id: string | null;
  stats: Record<string, number>;
}

export interface PipelineLead {
  id: string;
  user_id: string;
  campaign_id: string;
  lead_id: string | null;
  company_name: string | null;
  company_url: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_title: string | null;
  contact_linkedin: string | null;
  stage: string;
  raw_research: Record<string, unknown> | null;
  dossier: Record<string, unknown> | null;
  score: number | null;
  score_breakdown: Record<string, unknown> | null;
  tier: string | null;
  outreach_content: Record<string, unknown> | null;
  error: string | null;
}

interface PhaseResult {
  processed: number;
  succeeded: number;
  failed: number;
  errors: string[];
}

// ─── Phase 1: SOURCE ────────────────────────────────────────────────────────

/**
 * Source leads from Brave Search, Apollo, or manual import.
 * Creates pipeline_lead records in 'sourced' stage.
 */
export async function phaseSource(
  db: SupabaseClient,
  campaign: Campaign,
  leads: Array<{
    company_name?: string;
    company_url?: string;
    contact_name?: string;
    contact_email?: string;
    contact_title?: string;
    contact_linkedin?: string;
  }>
): Promise<PhaseResult> {
  const result: PhaseResult = { processed: 0, succeeded: 0, failed: 0, errors: [] };

  const records = leads.map((lead) => ({
    user_id: campaign.user_id,
    campaign_id: campaign.id,
    company_name: lead.company_name || null,
    company_url: lead.company_url || null,
    contact_name: lead.contact_name || null,
    contact_email: lead.contact_email || null,
    contact_title: lead.contact_title || null,
    contact_linkedin: lead.contact_linkedin || null,
    stage: "sourced",
  }));

  result.processed = records.length;

  const { data, error } = await db
    .from("outreach_pipeline_leads")
    .insert(records)
    .select("id");

  if (error) {
    result.failed = records.length;
    result.errors.push(error.message);
  } else {
    result.succeeded = data?.length || 0;
    result.failed = records.length - result.succeeded;
  }

  // Update campaign stats
  await updateCampaignStats(db, campaign.id, "sourced", result.succeeded);

  return result;
}

// ─── Phase 2: FILTER ────────────────────────────────────────────────────────

/**
 * Filter sourced leads: dedupe, blocklist, heuristic checks.
 * Advances matching leads to 'filtered', marks others as 'skipped'.
 */
export async function phaseFilter(
  db: SupabaseClient,
  campaign: Campaign,
  batchSize = 100
): Promise<PhaseResult> {
  const result: PhaseResult = { processed: 0, succeeded: 0, failed: 0, errors: [] };

  // Get sourced leads
  const { data: leads, error } = await db
    .from("outreach_pipeline_leads")
    .select("*")
    .eq("campaign_id", campaign.id)
    .eq("stage", "sourced")
    .limit(batchSize);

  if (error || !leads) {
    result.errors.push(error?.message || "No leads found");
    return result;
  }

  result.processed = leads.length;
  const icp = campaign.icp_criteria;

  // Get existing lead emails for dedupe
  const emails = leads.map((l) => l.contact_email).filter(Boolean);
  const { data: existingLeads } = emails.length > 0
    ? await db
        .from("leads")
        .select("email")
        .eq("user_id", campaign.user_id)
        .in("email", emails)
    : { data: [] };

  const existingEmails = new Set((existingLeads || []).map((l) => l.email));

  // Also check blocklist patterns from ICP criteria
  const exclusions = (icp.exclusions as string[]) || [];
  const blocklist = (icp.blocklist_domains as string[]) || [];

  const passIds: string[] = [];
  const skipIds: string[] = [];

  for (const lead of leads) {
    let skip = false;
    let reason = "";

    // Dedupe: skip if email already exists as a lead
    if (lead.contact_email && existingEmails.has(lead.contact_email)) {
      skip = true;
      reason = "duplicate_email";
    }

    // Blocklist domain check
    if (!skip && lead.company_url) {
      const domain = extractDomain(lead.company_url);
      if (blocklist.some((b: string) => domain.includes(b.toLowerCase()))) {
        skip = true;
        reason = "blocklisted_domain";
      }
    }

    // Exclusion keyword check
    if (!skip && lead.company_name) {
      const nameLower = lead.company_name.toLowerCase();
      if (exclusions.some((e: string) => nameLower.includes(e.toLowerCase()))) {
        skip = true;
        reason = "excluded_keyword";
      }
    }

    if (skip) {
      skipIds.push(lead.id);
      // Update with reason
      await db
        .from("outreach_pipeline_leads")
        .update({ stage: "skipped", error: reason, updated_at: new Date().toISOString() })
        .eq("id", lead.id);
    } else {
      passIds.push(lead.id);
    }
  }

  // Advance passing leads to 'filtered'
  if (passIds.length > 0) {
    await db
      .from("outreach_pipeline_leads")
      .update({ stage: "filtered", updated_at: new Date().toISOString() })
      .in("id", passIds);
  }

  result.succeeded = passIds.length;
  result.failed = skipIds.length;

  await updateCampaignStats(db, campaign.id, "filtered", result.succeeded);

  return result;
}

// ─── Phase 2.5: ENRICH (email discovery) ────────────────────────────────────

/**
 * Enrich filtered leads with email addresses using the Apify email finder actor.
 * Requires the user's LinkedIn li_at cookie (stored encrypted in social_accounts).
 * Falls back to system-level LINKEDIN_LI_AT env var.
 */
export async function phaseEnrich(
  db: SupabaseClient,
  campaign: Campaign,
  batchSize = 10
): Promise<PhaseResult> {
  const result: PhaseResult = { processed: 0, succeeded: 0, failed: 0, errors: [] };

  const apifyToken = process.env.APIFY_TOKEN;
  if (!apifyToken) {
    result.errors.push("APIFY_TOKEN not configured");
    return result;
  }

  // Get filtered leads that need email enrichment
  const { data: leads, error } = await db
    .from("outreach_pipeline_leads")
    .select("*")
    .eq("campaign_id", campaign.id)
    .eq("stage", "filtered")
    .is("contact_email", null)
    .limit(batchSize);

  if (error || !leads?.length) {
    // Check if there are filtered leads that already have emails — advance them
    const { data: withEmails } = await db
      .from("outreach_pipeline_leads")
      .select("id")
      .eq("campaign_id", campaign.id)
      .eq("stage", "filtered")
      .not("contact_email", "is", null);

    if (withEmails?.length) {
      // These already have emails, no enrichment needed — they'll be picked up by research
    }

    if (!leads?.length) return result;
  }

  result.processed = leads!.length;

  // Get li_at cookie: user's own first, then system fallback
  let liAt = "";

  // Try user's stored cookie
  try {
    const { decrypt } = await import("@/lib/encryption");
    const { data: cookieAccount } = await db
      .from("social_accounts")
      .select("access_token")
      .eq("user_id", campaign.user_id)
      .eq("provider", "linkedin_cookie")
      .eq("provider_account_id", "li_at")
      .eq("status", "active")
      .single();

    if (cookieAccount?.access_token) {
      liAt = decrypt(cookieAccount.access_token);
    }
  } catch {
    // Decryption failed, try fallback
  }

  // Fallback to system env var
  if (!liAt) {
    liAt = process.env.LINKEDIN_LI_AT || "";
  }

  if (!liAt) {
    result.errors.push("No LinkedIn li_at cookie available. User needs to save their cookie via outreach_pipeline save_linkedin_cookie action.");
    // Advance leads without emails so pipeline doesn't stall
    const leadIds = leads!.map((l) => l.id);
    await db
      .from("outreach_pipeline_leads")
      .update({ stage: "filtered", error: "no_li_at_for_enrichment", updated_at: new Date().toISOString() })
      .in("id", leadIds);
    return result;
  }

  // Build lead input for the actor — only leads with LinkedIn URLs
  const leadsWithLinkedIn = leads!.filter((l) => l.contact_linkedin);
  const leadsWithoutLinkedIn = leads!.filter((l) => !l.contact_linkedin);

  // Leads without LinkedIn URLs skip enrichment
  if (leadsWithoutLinkedIn.length > 0) {
    const skipIds = leadsWithoutLinkedIn.map((l) => l.id);
    await db
      .from("outreach_pipeline_leads")
      .update({ updated_at: new Date().toISOString() })
      .in("id", skipIds);
    // Don't change stage — they stay as filtered and research picks them up
  }

  if (!leadsWithLinkedIn.length) {
    result.errors.push("No leads with LinkedIn URLs to enrich");
    return result;
  }

  // Call the email enrichment actor
  const actorId = "catalinfetean~ultron-enrich-email";
  const actorInput = {
    leads: leadsWithLinkedIn.map((l) => ({
      profileUrl: l.contact_linkedin,
      name: l.contact_name || undefined,
    })),
    li_at: liAt,
  };

  try {
    const runUrl = `https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items?token=${apifyToken}`;

    const res = await fetch(runUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(actorInput),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      result.errors.push(`Apify email enrichment failed (${res.status}): ${errText.slice(0, 200)}`);
      return result;
    }

    const enrichResults = (await res.json()) as Array<{
      linkedin_url: string;
      found: boolean;
      email: string | null;
      name: string;
      company: string;
      domain: string;
      confidence?: number;
      error?: string;
    }>;

    // Map results back to pipeline leads by LinkedIn URL
    const resultMap = new Map<string, typeof enrichResults[0]>();
    for (const r of enrichResults) {
      if (r.linkedin_url) {
        resultMap.set(r.linkedin_url.replace(/\/$/, ""), r);
      }
    }

    for (const lead of leadsWithLinkedIn) {
      const linkedinUrl = (lead.contact_linkedin || "").replace(/\/$/, "");
      const enrichResult = resultMap.get(linkedinUrl);

      if (enrichResult?.found && enrichResult.email) {
        await db
          .from("outreach_pipeline_leads")
          .update({
            contact_email: enrichResult.email,
            contact_name: enrichResult.name || lead.contact_name,
            updated_at: new Date().toISOString(),
          })
          .eq("id", lead.id);
        result.succeeded++;
      } else {
        // No email found — lead stays as filtered, research still runs
        result.failed++;
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    result.errors.push(`Email enrichment error: ${errMsg}`);
  }

  return result;
}

// ─── Phase 3: RESEARCH ──────────────────────────────────────────────────────

/**
 * Research filtered leads using the Apify actor.
 * Calls the actor for each lead and stores raw research data.
 */
export async function phaseResearch(
  db: SupabaseClient,
  campaign: Campaign,
  batchSize = 5
): Promise<PhaseResult> {
  const result: PhaseResult = { processed: 0, succeeded: 0, failed: 0, errors: [] };

  const apifyToken = process.env.APIFY_TOKEN;
  const apifyActorId = process.env.APIFY_ACTOR_ID || "catalinfetean~ultron-research";

  if (!apifyToken) {
    result.errors.push("APIFY_TOKEN not configured");
    return result;
  }

  // Get filtered leads ready for research
  const { data: leads, error } = await db
    .from("outreach_pipeline_leads")
    .select("*")
    .eq("campaign_id", campaign.id)
    .eq("stage", "filtered")
    .limit(batchSize);

  if (error || !leads?.length) {
    result.errors.push(error?.message || "No filtered leads to research");
    return result;
  }

  result.processed = leads.length;

  // Mark as researching
  const leadIds = leads.map((l) => l.id);
  await db
    .from("outreach_pipeline_leads")
    .update({ stage: "researching", updated_at: new Date().toISOString() })
    .in("id", leadIds);

  // Research each lead (sequential to respect Apify rate limits)
  for (const lead of leads) {
    try {
      if (!lead.company_url && !lead.company_name) {
        await db
          .from("outreach_pipeline_leads")
          .update({ stage: "skipped", error: "no_company_info", updated_at: new Date().toISOString() })
          .eq("id", lead.id);
        result.failed++;
        continue;
      }

      const actorInput: Record<string, unknown> = {
        company_name: lead.company_name || undefined,
        company_url: lead.company_url || undefined,
      };

      if (lead.contact_linkedin) {
        actorInput.linkedin_url = lead.contact_linkedin;
      }

      // Add optional API keys for deeper research
      if (process.env.BRAVE_API_KEY) actorInput.brave_api_key = process.env.BRAVE_API_KEY;
      if (process.env.APIFY_TOKEN) actorInput.apify_token = process.env.APIFY_TOKEN;

      const runUrl = `https://api.apify.com/v2/acts/${apifyActorId}/run-sync-get-dataset-items?token=${apifyToken}`;

      const res = await fetch(runUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(actorInput),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Apify returned ${res.status}: ${errText.slice(0, 200)}`);
      }

      const researchData = await res.json();

      await db
        .from("outreach_pipeline_leads")
        .update({
          stage: "researched",
          raw_research: Array.isArray(researchData) ? researchData[0] : researchData,
          updated_at: new Date().toISOString(),
        })
        .eq("id", lead.id);

      result.succeeded++;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      result.errors.push(`${lead.company_name || lead.id}: ${errMsg}`);

      await db
        .from("outreach_pipeline_leads")
        .update({ stage: "filtered", error: errMsg, updated_at: new Date().toISOString() })
        .eq("id", lead.id);

      result.failed++;
    }
  }

  await updateCampaignStats(db, campaign.id, "researched", result.succeeded);

  return result;
}

// ─── Phase 4: SYNTHESIZE (score + extract + generate) ───────────────────────

/**
 * Score, extract dossier, and generate outreach for researched leads.
 * Uses Gemma 4 26B via Cloudflare Workers AI.
 */
export async function phaseSynthesize(
  db: SupabaseClient,
  campaign: Campaign,
  batchSize = 10
): Promise<PhaseResult> {
  const result: PhaseResult = { processed: 0, succeeded: 0, failed: 0, errors: [] };

  // Get researched leads
  const { data: leads, error } = await db
    .from("outreach_pipeline_leads")
    .select("*")
    .eq("campaign_id", campaign.id)
    .eq("stage", "researched")
    .limit(batchSize);

  if (error || !leads?.length) {
    result.errors.push(error?.message || "No researched leads to synthesize");
    return result;
  }

  result.processed = leads.length;

  for (const lead of leads) {
    try {
      const rawResearch = JSON.stringify(lead.raw_research || {});
      const companyName = lead.company_name || "Unknown Company";

      // Step 1: Score the lead
      const icpCriteria = JSON.stringify(campaign.icp_criteria);
      const scoreResult = await scoreLead(rawResearch, icpCriteria);

      let score = 50;
      let tier = "C";
      let scoreBreakdown = {};

      if (scoreResult.ok && scoreResult.response) {
        try {
          const parsed = JSON.parse(cleanJsonResponse(scoreResult.response));
          score = parsed.score || 50;
          tier = parsed.tier || "C";
          scoreBreakdown = parsed.fit_breakdown || {};
        } catch {
          // Use defaults
        }
      }

      // Skip D-tier leads
      if (tier === "D") {
        await db
          .from("outreach_pipeline_leads")
          .update({
            stage: "skipped",
            score,
            tier,
            score_breakdown: scoreBreakdown,
            error: "below_threshold",
            updated_at: new Date().toISOString(),
          })
          .eq("id", lead.id);
        result.failed++;
        continue;
      }

      // Step 2: Extract structured dossier
      const extractResult = await extractDossier(companyName, rawResearch);
      let dossier: Record<string, unknown> = {};

      if (extractResult.ok && extractResult.response) {
        try {
          dossier = JSON.parse(cleanJsonResponse(extractResult.response));
        } catch {
          dossier = { raw_summary: extractResult.response };
        }
      }

      // Step 3: Generate outreach content
      const senderContext = campaign.sender_context || "We help businesses grow with AI-powered solutions.";
      const generateResult = await generateOutreach(JSON.stringify(dossier), senderContext);
      let outreachContent: Record<string, unknown> = {};

      if (generateResult.ok && generateResult.response) {
        try {
          outreachContent = JSON.parse(cleanJsonResponse(generateResult.response));
        } catch {
          outreachContent = { raw_content: generateResult.response };
        }
      }

      // Update the pipeline lead with all results
      await db
        .from("outreach_pipeline_leads")
        .update({
          stage: "ready",
          score,
          tier,
          score_breakdown: scoreBreakdown,
          dossier,
          outreach_content: outreachContent,
          updated_at: new Date().toISOString(),
        })
        .eq("id", lead.id);

      result.succeeded++;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      result.errors.push(`${lead.company_name || lead.id}: ${errMsg}`);

      await db
        .from("outreach_pipeline_leads")
        .update({ error: errMsg, updated_at: new Date().toISOString() })
        .eq("id", lead.id);

      result.failed++;
    }
  }

  await updateCampaignStats(db, campaign.id, "scored", result.succeeded);

  return result;
}

// ─── Phase 5: ACTIVATE ──────────────────────────────────────────────────────

/**
 * Activate ready leads: create lead records and enroll in sequences.
 */
export async function phaseActivate(
  db: SupabaseClient,
  campaign: Campaign,
  batchSize = 20
): Promise<PhaseResult> {
  const result: PhaseResult = { processed: 0, succeeded: 0, failed: 0, errors: [] };

  // Get ready leads
  const { data: leads, error } = await db
    .from("outreach_pipeline_leads")
    .select("*")
    .eq("campaign_id", campaign.id)
    .eq("stage", "ready")
    .limit(batchSize);

  if (error || !leads?.length) {
    result.errors.push(error?.message || "No ready leads to activate");
    return result;
  }

  result.processed = leads.length;

  for (const lead of leads) {
    try {
      // Step 1: Create or find CRM lead record
      let leadId = lead.lead_id;

      if (!leadId && lead.contact_email) {
        // Check if lead already exists by email
        const { data: existing } = await db
          .from("leads")
          .select("id")
          .eq("user_id", campaign.user_id)
          .eq("email", lead.contact_email)
          .single();

        if (existing) {
          leadId = existing.id;
        }
      }

      if (!leadId) {
        // Create new lead record
        const { data: newLead, error: leadErr } = await db
          .from("leads")
          .insert({
            user_id: campaign.user_id,
            name: lead.contact_name || lead.company_name || "Unknown",
            email: lead.contact_email || null,
            company: lead.company_name || null,
            title: lead.contact_title || null,
            company_domain: lead.company_url || null,
            linkedin_url: lead.contact_linkedin || null,
            source: "outreach_pipeline",
            status: "new",
            score: lead.score || 0,
            notes: lead.dossier ? JSON.stringify(lead.dossier).slice(0, 2000) : null,
          })
          .select("id")
          .single();

        if (leadErr) throw new Error(`Lead creation failed: ${leadErr.message}`);
        leadId = newLead!.id;
      }

      // Step 2: Link pipeline lead to CRM lead
      await db
        .from("outreach_pipeline_leads")
        .update({ lead_id: leadId, updated_at: new Date().toISOString() })
        .eq("id", lead.id);

      // Step 3: If campaign has a sequence, create enrollment + populate steps
      if (campaign.sequence_id && lead.outreach_content) {
        const emails = (lead.outreach_content as Record<string, unknown>).emails as Array<{
          type: string;
          subject: string;
          body: string;
          delay_days: number;
        }> | undefined;

        if (emails?.length && lead.contact_email) {
          // Enroll in the sequence
          await db
            .from("crm_sequence_enrollments")
            .upsert(
              {
                user_id: campaign.user_id,
                sequence_id: campaign.sequence_id,
                lead_id: leadId,
                status: "active",
                current_step: 0,
                next_send_at: new Date().toISOString(),
              },
              { onConflict: "sequence_id,lead_id" }
            );
        }
      }

      // Step 4: Log activity
      await db.from("crm_activities").insert({
        user_id: campaign.user_id,
        lead_id: leadId,
        type: "note",
        title: `Added via outreach pipeline: ${campaign.name}`,
        description: `Tier ${lead.tier || "?"} lead, score ${lead.score || 0}/100`,
        metadata: {
          campaign_id: campaign.id,
          pipeline_lead_id: lead.id,
          tier: lead.tier,
          score: lead.score,
        },
      });

      // Mark as activated
      await db
        .from("outreach_pipeline_leads")
        .update({ stage: "activated", updated_at: new Date().toISOString() })
        .eq("id", lead.id);

      result.succeeded++;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      result.errors.push(`${lead.company_name || lead.id}: ${errMsg}`);

      await db
        .from("outreach_pipeline_leads")
        .update({ error: errMsg, updated_at: new Date().toISOString() })
        .eq("id", lead.id);

      result.failed++;
    }
  }

  await updateCampaignStats(db, campaign.id, "activated", result.succeeded);

  return result;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function extractDomain(url: string): string {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

/** Strip markdown code fences from Gemma's JSON responses */
function cleanJsonResponse(text: string): string {
  return text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

async function updateCampaignStats(
  db: SupabaseClient,
  campaignId: string,
  field: string,
  count: number
) {
  if (count <= 0) return;

  // Fetch current stats
  const { data } = await db
    .from("outreach_campaigns")
    .select("stats")
    .eq("id", campaignId)
    .single();

  const stats = (data?.stats || {}) as Record<string, number>;
  stats[field] = (stats[field] || 0) + count;

  await db
    .from("outreach_campaigns")
    .update({ stats, updated_at: new Date().toISOString() })
    .eq("id", campaignId);
}

/**
 * Run the full pipeline for a campaign — processes whatever stage has pending leads.
 * Called by the cron job or manually via chat.
 */
export async function runPipeline(
  db: SupabaseClient,
  campaign: Campaign
): Promise<{
  phases: Record<string, PhaseResult>;
  summary: string;
}> {
  const phases: Record<string, PhaseResult> = {};

  // Run phases in order — each advances leads to the next stage
  // Phase 2: Filter sourced leads
  phases.filter = await phaseFilter(db, campaign);

  // Phase 2.5: Enrich emails (LinkedIn → email finder)
  phases.enrich = await phaseEnrich(db, campaign);

  // Phase 3: Research filtered leads
  phases.research = await phaseResearch(db, campaign);

  // Phase 4: Synthesize researched leads
  phases.synthesize = await phaseSynthesize(db, campaign);

  // Phase 5: Activate ready leads
  phases.activate = await phaseActivate(db, campaign);

  const summary = Object.entries(phases)
    .map(([phase, r]) => `${phase}: ${r.succeeded}/${r.processed} ok`)
    .join(", ");

  return { phases, summary };
}
