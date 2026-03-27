import type { Lead, Deal, LeadSegment, EmailSequence, CrmWorkflow } from "@/lib/supabase";

// ── Demo Leads ──────────────────────────────────────────────────────────────

export const DEMO_LEADS: Lead[] = [
  { id: "demo-lead-1", user_id: "demo", name: "Sarah Chen", email: "sarah.chen@techflow.io", title: "VP of Engineering", company: "TechFlow", company_domain: "techflow.io", industry: "SaaS", company_size: "50-200", location: "San Francisco, CA", score: 92, status: "qualified", linkedin_url: null, research_summary: "Series B startup, growing engineering team. Active on LinkedIn discussing AI infrastructure.", enrichment_data: null, outreach_history: [], created_at: "2026-03-20T10:00:00Z", updated_at: "2026-03-25T14:30:00Z" },
  { id: "demo-lead-2", user_id: "demo", name: "Marcus Williams", email: "marcus@growthmetrics.com", title: "Head of Growth", company: "GrowthMetrics", company_domain: "growthmetrics.com", industry: "Analytics", company_size: "200-500", location: "New York, NY", score: 85, status: "contacted", linkedin_url: null, research_summary: "Expanding into enterprise market. Looking for automation tools to scale outreach.", enrichment_data: null, outreach_history: [], created_at: "2026-03-18T08:00:00Z", updated_at: "2026-03-24T11:00:00Z" },
  { id: "demo-lead-3", user_id: "demo", name: "Elena Rodriguez", email: "elena.r@novainnovations.co", title: "CEO", company: "Nova Innovations", company_domain: "novainnovations.co", industry: "CleanTech", company_size: "10-50", location: "Austin, TX", score: 78, status: "new", linkedin_url: null, research_summary: "Recently raised seed round. Building solar energy platform for commercial buildings.", enrichment_data: null, outreach_history: [], created_at: "2026-03-22T15:00:00Z", updated_at: "2026-03-22T15:00:00Z" },
  { id: "demo-lead-4", user_id: "demo", name: "James Park", email: "jpark@cloudserve.net", title: "CTO", company: "CloudServe", company_domain: "cloudserve.net", industry: "Cloud Infrastructure", company_size: "500-1000", location: "Seattle, WA", score: 88, status: "meeting", linkedin_url: null, research_summary: "Enterprise cloud provider. Evaluating AI tools for customer success automation.", enrichment_data: null, outreach_history: [], created_at: "2026-03-15T09:00:00Z", updated_at: "2026-03-26T16:00:00Z" },
  { id: "demo-lead-5", user_id: "demo", name: "Aisha Patel", email: "aisha@brandforge.studio", title: "Creative Director", company: "BrandForge", company_domain: "brandforge.studio", industry: "Design Agency", company_size: "10-50", location: "London, UK", score: 65, status: "nurturing", linkedin_url: null, research_summary: "Boutique design agency. Interested in AI-assisted content creation for clients.", enrichment_data: null, outreach_history: [], created_at: "2026-03-19T12:00:00Z", updated_at: "2026-03-23T10:00:00Z" },
  { id: "demo-lead-6", user_id: "demo", name: "David Okafor", email: "david.o@finpulse.com", title: "VP Sales", company: "FinPulse", company_domain: "finpulse.com", industry: "FinTech", company_size: "200-500", location: "Chicago, IL", score: 91, status: "qualified", linkedin_url: null, research_summary: "B2B payments platform. Actively hiring SDR team and looking for prospecting tools.", enrichment_data: null, outreach_history: [], created_at: "2026-03-17T14:00:00Z", updated_at: "2026-03-25T09:00:00Z" },
  { id: "demo-lead-7", user_id: "demo", name: "Lisa Tanaka", email: "lisa@dataweave.ai", title: "Head of Product", company: "DataWeave AI", company_domain: "dataweave.ai", industry: "AI/ML", company_size: "50-200", location: "Toronto, Canada", score: 82, status: "contacted", linkedin_url: null, research_summary: "Building data transformation platform. Series A, expanding go-to-market team.", enrichment_data: null, outreach_history: [], created_at: "2026-03-21T11:00:00Z", updated_at: "2026-03-24T15:00:00Z" },
];

// ── Demo Deals ──────────────────────────────────────────────────────────────

export const DEMO_DEALS: Deal[] = [
  { id: "demo-deal-1", user_id: "demo", lead_id: "demo-lead-1", company: "TechFlow", value: 48000, stage: "proposal", probability: 60, contact_name: "Sarah Chen", contact_email: "sarah.chen@techflow.io", next_action: "Send proposal document", last_contact_date: "2026-03-25T14:30:00Z", notes: null, loss_reason: null, metadata: null, created_at: "2026-03-16T10:00:00Z", updated_at: "2026-03-25T14:30:00Z" },
  { id: "demo-deal-2", user_id: "demo", lead_id: "demo-lead-2", company: "GrowthMetrics", value: 72000, stage: "negotiation", probability: 75, contact_name: "Marcus Williams", contact_email: "marcus@growthmetrics.com", next_action: "Negotiate contract terms", last_contact_date: "2026-03-24T11:00:00Z", notes: null, loss_reason: null, metadata: null, created_at: "2026-03-12T08:00:00Z", updated_at: "2026-03-24T11:00:00Z" },
  { id: "demo-deal-3", user_id: "demo", lead_id: "demo-lead-4", company: "CloudServe", value: 120000, stage: "verbal", probability: 85, contact_name: "James Park", contact_email: "jpark@cloudserve.net", next_action: "Get legal to review MSA", last_contact_date: "2026-03-26T16:00:00Z", notes: null, loss_reason: null, metadata: null, created_at: "2026-03-10T09:00:00Z", updated_at: "2026-03-26T16:00:00Z" },
  { id: "demo-deal-4", user_id: "demo", lead_id: null, company: "FinPulse", value: 36000, stage: "discovery", probability: 30, contact_name: "David Okafor", contact_email: "david.o@finpulse.com", next_action: "Schedule discovery call", last_contact_date: "2026-03-25T09:00:00Z", notes: null, loss_reason: null, metadata: null, created_at: "2026-03-20T14:00:00Z", updated_at: "2026-03-25T09:00:00Z" },
  { id: "demo-deal-5", user_id: "demo", lead_id: null, company: "DataWeave AI", value: 24000, stage: "won", probability: 100, contact_name: "Lisa Tanaka", contact_email: "lisa@dataweave.ai", next_action: null, last_contact_date: "2026-03-22T15:00:00Z", notes: null, loss_reason: null, metadata: null, created_at: "2026-03-08T11:00:00Z", updated_at: "2026-03-22T15:00:00Z" },
];

// ── Demo Segments ───────────────────────────────────────────────────────────

export const DEMO_SEGMENTS: LeadSegment[] = [
  { id: "demo-seg-1", user_id: "demo", name: "Hot Leads", description: "Leads scoring 80+ ready for outreach", filters: [{ field: "score", operator: "gte", value: 80 }], match_type: "all", lead_count: 4, created_at: "2026-03-18T10:00:00Z", updated_at: "2026-03-18T10:00:00Z" },
  { id: "demo-seg-2", user_id: "demo", name: "SaaS Companies", description: "Leads in the SaaS industry", filters: [{ field: "industry", operator: "contains", value: "SaaS" }], match_type: "all", lead_count: 1, created_at: "2026-03-19T10:00:00Z", updated_at: "2026-03-19T10:00:00Z" },
  { id: "demo-seg-3", user_id: "demo", name: "Enterprise Targets", description: "Large companies with high scores", filters: [{ field: "company_size", operator: "contains", value: "500" }, { field: "score", operator: "gte", value: 70 }], match_type: "all", lead_count: 2, created_at: "2026-03-20T10:00:00Z", updated_at: "2026-03-20T10:00:00Z" },
];

// ── Demo Sequences ──────────────────────────────────────────────────────────

export const DEMO_SEQUENCES: EmailSequence[] = [
  {
    id: "demo-seq-1", user_id: "demo", name: "Cold Outreach - SaaS", status: "active",
    steps: [
      { order: 0, type: "email", subject: "Quick question about {{company}}", body: "Hi {{name}},\n\nI noticed {{company}} is scaling...", delay_days: 0 },
      { order: 1, type: "wait", subject: "", body: "", delay_days: 3 },
      { order: 2, type: "email", subject: "Re: Quick question", body: "Hi {{name}},\n\nJust following up...", delay_days: 0 },
      { order: 3, type: "wait", subject: "", body: "", delay_days: 5 },
      { order: 4, type: "email", subject: "Last follow-up", body: "Hi {{name}},\n\nQuick case study...", delay_days: 0 },
    ],
    enrolled_count: 12, reply_count: 4,
    created_at: "2026-03-15T10:00:00Z", updated_at: "2026-03-22T10:00:00Z",
  },
  {
    id: "demo-seq-2", user_id: "demo", name: "Warm Intro Follow-up", status: "draft",
    steps: [
      { order: 0, type: "email", subject: "{{referrer}} suggested we connect", body: "Hi {{name}},\n\n{{referrer}} mentioned...", delay_days: 0 },
      { order: 1, type: "wait", subject: "", body: "", delay_days: 2 },
      { order: 2, type: "email", subject: "Quick demo?", body: "Would a 15-min demo work?", delay_days: 0 },
    ],
    enrolled_count: 0, reply_count: 0,
    created_at: "2026-03-20T10:00:00Z", updated_at: "2026-03-20T10:00:00Z",
  },
];

// ── Demo Workflows ──────────────────────────────────────────────────────────

export const DEMO_WORKFLOWS: CrmWorkflow[] = [
  {
    id: "demo-wf-1", user_id: "demo", name: "High Score Alert", status: "active",
    trigger: { type: "lead_score_changed", conditions: { min_score: 80 } },
    actions: [
      { type: "create_task", config: { title: "Follow up with high-score lead", priority: "high" }, order: 0 },
      { type: "notify", config: { message: "Lead scored 80+, follow up ASAP" }, order: 1 },
    ],
    run_count: 7, last_run_at: "2026-03-25T14:00:00Z",
    created_at: "2026-03-14T10:00:00Z", updated_at: "2026-03-25T14:00:00Z",
  },
  {
    id: "demo-wf-2", user_id: "demo", name: "New Lead Enrichment", status: "active",
    trigger: { type: "lead_created", conditions: {} },
    actions: [
      { type: "add_tag", config: { tag: "new" }, order: 0 },
      { type: "notify", config: { message: "New lead added to CRM" }, order: 1 },
    ],
    run_count: 23, last_run_at: "2026-03-26T09:00:00Z",
    created_at: "2026-03-10T10:00:00Z", updated_at: "2026-03-26T09:00:00Z",
  },
];

// ── Demo Banner Key ─────────────────────────────────────────────────────────

const DISMISSED_KEY = "ultron_demo_dismissed";

export function isDemoDismissed(page: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const val = localStorage.getItem(DISMISSED_KEY);
    if (!val) return false;
    const dismissed = JSON.parse(val) as Record<string, boolean>;
    return !!dismissed[page];
  } catch { return false; }
}

export function dismissDemo(page: string): void {
  if (typeof window === "undefined") return;
  try {
    const val = localStorage.getItem(DISMISSED_KEY);
    const dismissed = val ? JSON.parse(val) : {};
    dismissed[page] = true;
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed));
  } catch { /* ignore */ }
}
