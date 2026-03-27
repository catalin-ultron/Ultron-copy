import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

export async function POST() {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;
  const admin = getAdmin();
  const results: Record<string, string> = {};

  // ── Demo Leads ──
  const demoLeads = [
    { name: "Sarah Chen", email: "sarah.chen@techflow.io", title: "VP of Engineering", company: "TechFlow", company_domain: "techflow.io", industry: "SaaS", company_size: "50-200", location: "San Francisco, CA", score: 92, status: "qualified", source: "linkedin", research_summary: "Series B startup, growing engineering team. Active on LinkedIn discussing AI infrastructure." },
    { name: "Marcus Williams", email: "marcus@growthmetrics.com", title: "Head of Growth", company: "GrowthMetrics", company_domain: "growthmetrics.com", industry: "Analytics", company_size: "200-500", location: "New York, NY", score: 85, status: "contacted", source: "referral", research_summary: "Expanding into enterprise market. Looking for automation tools to scale outreach." },
    { name: "Elena Rodriguez", email: "elena.r@novainnovations.co", title: "CEO", company: "Nova Innovations", company_domain: "novainnovations.co", industry: "CleanTech", company_size: "10-50", location: "Austin, TX", score: 78, status: "new", source: "web_search", research_summary: "Recently raised seed round. Building solar energy platform for commercial buildings." },
    { name: "James Park", email: "jpark@cloudserve.net", title: "CTO", company: "CloudServe", company_domain: "cloudserve.net", industry: "Cloud Infrastructure", company_size: "500-1000", location: "Seattle, WA", score: 88, status: "meeting", source: "cold_email", research_summary: "Enterprise cloud provider. Evaluating AI tools for customer success automation." },
    { name: "Aisha Patel", email: "aisha@brandforge.studio", title: "Creative Director", company: "BrandForge", company_domain: "brandforge.studio", industry: "Design Agency", company_size: "10-50", location: "London, UK", score: 65, status: "nurturing", source: "content", research_summary: "Boutique design agency. Interested in AI-assisted content creation for clients." },
    { name: "David Okafor", email: "david.o@finpulse.com", title: "VP Sales", company: "FinPulse", company_domain: "finpulse.com", industry: "FinTech", company_size: "200-500", location: "Chicago, IL", score: 91, status: "qualified", source: "apollo", research_summary: "B2B payments platform. Actively hiring SDR team and looking for prospecting tools." },
    { name: "Sarah Chen", email: "s.chen@techflow.io", title: "VP Engineering", company: "TechFlow", company_domain: "techflow.io", industry: "SaaS", company_size: "50-200", location: "San Francisco, CA", score: 70, status: "new", source: "web_search", research_summary: "Duplicate entry for testing deduplication." },
    { name: "Lisa Tanaka", email: "lisa@dataweave.ai", title: "Head of Product", company: "DataWeave AI", company_domain: "dataweave.ai", industry: "AI/ML", company_size: "50-200", location: "Toronto, Canada", score: 82, status: "contacted", source: "linkedin", research_summary: "Building data transformation platform. Series A, expanding go-to-market team." },
  ];

  const { data: insertedLeads, error: leadsErr } = await admin
    .from("leads")
    .insert(demoLeads.map((l) => ({ ...l, user_id: userId })))
    .select("id, name, email");

  if (leadsErr) {
    results.leads = `Error: ${leadsErr.message}`;
  } else {
    results.leads = `${(insertedLeads || []).length} leads created`;
  }

  const leadIds = (insertedLeads || []).map((l: { id: string }) => l.id);

  // ── Demo Activities ──
  if (leadIds.length >= 2) {
    const activities = [
      { lead_id: leadIds[0], type: "note", title: "Initial research completed", description: "Strong ICP match. VP-level at growing SaaS company. Recommended for outreach." },
      { lead_id: leadIds[0], type: "email", title: "Sent intro email", description: "Personalized cold email referencing their Series B announcement." },
      { lead_id: leadIds[0], type: "call", title: "Discovery call scheduled", description: "15 min call booked for Thursday. Interested in automation capabilities." },
      { lead_id: leadIds[1], type: "note", title: "Referred by Jake Morrison", description: "Warm intro. Marcus is actively evaluating tools this quarter." },
      { lead_id: leadIds[1], type: "email", title: "Follow-up with case study", description: "Sent analytics industry case study showing 3x pipeline velocity improvement." },
      { lead_id: leadIds[3], type: "meeting", title: "Product demo completed", description: "Showed full platform. Very interested in AI lead scoring. Wants pricing next week." },
      { lead_id: leadIds[3], type: "score_change", title: "Score increased to 88", description: "Engagement signals: opened 4 emails, visited pricing page twice.", metadata: { old_score: 72, new_score: 88 } },
      { lead_id: leadIds[5], type: "enrichment", title: "Apollo enrichment", description: "Found direct phone, verified email, and LinkedIn profile. Company raised $45M Series B." },
    ];

    const { error: actErr } = await admin
      .from("crm_activities")
      .insert(activities.map((a) => ({ ...a, user_id: userId })));

    results.activities = actErr ? `Error: ${actErr.message}` : `${activities.length} activities created`;
  }

  // ── Demo Deals + Tasks ──
  const demoDeals = [
    { name: "TechFlow - AI Automation Suite", company: "TechFlow", value: 48000, stage: "proposal", probability: 60, status: "open", contact_name: "Sarah Chen", contact_email: "sarah.chen@techflow.io" },
    { name: "GrowthMetrics - Enterprise Plan", company: "GrowthMetrics", value: 72000, stage: "negotiation", probability: 75, status: "open", contact_name: "Marcus Williams", contact_email: "marcus@growthmetrics.com" },
    { name: "CloudServe - Full Platform", company: "CloudServe", value: 120000, stage: "verbal", probability: 85, status: "open", contact_name: "James Park", contact_email: "jpark@cloudserve.net" },
    { name: "FinPulse - Sales Stack", company: "FinPulse", value: 36000, stage: "discovery", probability: 30, status: "open", contact_name: "David Okafor", contact_email: "david.o@finpulse.com" },
    { name: "DataWeave - Growth Pack", company: "DataWeave AI", value: 24000, stage: "won", probability: 100, status: "won", contact_name: "Lisa Tanaka", contact_email: "lisa@dataweave.ai" },
  ];

  const { data: insertedDeals, error: dealsErr } = await admin
    .from("deals")
    .insert(demoDeals.map((d) => ({ ...d, user_id: userId })))
    .select("id, name");

  if (dealsErr) {
    results.deals = `Error: ${dealsErr.message}`;
  } else {
    results.deals = `${(insertedDeals || []).length} deals created`;
  }

  const dealIds = (insertedDeals || []).map((d: { id: string }) => d.id);

  if (dealIds.length >= 3) {
    const tasks = [
      { deal_id: dealIds[0], title: "Send proposal document", due_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10), priority: "high" },
      { deal_id: dealIds[0], title: "Schedule technical review call", due_date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), priority: "medium" },
      { deal_id: dealIds[1], title: "Negotiate contract terms", due_date: new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10), priority: "urgent" },
      { deal_id: dealIds[1], title: "Send competitor comparison doc", due_date: new Date(Date.now() - 1 * 86400000).toISOString().slice(0, 10), priority: "high" },
      { deal_id: dealIds[2], title: "Get legal to review MSA", due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), priority: "high" },
      { deal_id: dealIds[2], title: "Confirm verbal commitment with CTO", due_date: new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10), priority: "urgent" },
    ];

    const { error: taskErr } = await admin
      .from("crm_tasks")
      .insert(tasks.map((t) => ({ ...t, user_id: userId, completed: false })));

    results.tasks = taskErr ? `Error: ${taskErr.message}` : `${tasks.length} tasks created`;
  }

  // ── Demo Segments ──
  const demoSegments = [
    { name: "Hot Leads", description: "Leads scoring 80+ ready for outreach", filters: [{ field: "score", operator: "gte", value: 80 }], match_type: "all" },
    { name: "SaaS Companies", description: "Leads in the SaaS industry", filters: [{ field: "industry", operator: "contains", value: "SaaS" }], match_type: "all" },
    { name: "Enterprise Targets", description: "Large companies with high scores", filters: [{ field: "company_size", operator: "contains", value: "500" }, { field: "score", operator: "gte", value: 70 }], match_type: "all" },
  ];

  const { error: segErr } = await admin
    .from("crm_segments")
    .insert(demoSegments.map((s) => ({ ...s, user_id: userId })));

  results.segments = segErr ? `Error: ${segErr.message}` : `${demoSegments.length} segments created`;

  // ── Demo Sequences ──
  const demoSequences = [
    {
      name: "Cold Outreach - SaaS",
      status: "active",
      steps: [
        { order: 0, type: "email", subject: "Quick question about {{company}}", body: "Hi {{name}},\n\nI noticed {{company}} is scaling its engineering team. We help SaaS companies automate their sales pipeline...", delay_days: 0 },
        { order: 1, type: "wait", subject: "", body: "", delay_days: 3 },
        { order: 2, type: "email", subject: "Re: Quick question about {{company}}", body: "Hi {{name}},\n\nJust following up on my previous note. I'd love to show you how we helped TechFlow increase pipeline velocity by 3x...", delay_days: 0 },
        { order: 3, type: "wait", subject: "", body: "", delay_days: 5 },
        { order: 4, type: "email", subject: "Last follow-up", body: "Hi {{name}},\n\nI don't want to be a pest, but I wanted to share a quick case study that might be relevant...", delay_days: 0 },
      ],
      enrolled_count: 12,
      reply_count: 4,
    },
    {
      name: "Warm Intro Follow-up",
      status: "draft",
      steps: [
        { order: 0, type: "email", subject: "{{referrer}} suggested we connect", body: "Hi {{name}},\n\n{{referrer}} mentioned you might be interested in what we're building...", delay_days: 0 },
        { order: 1, type: "wait", subject: "", body: "", delay_days: 2 },
        { order: 2, type: "email", subject: "Quick demo?", body: "Hi {{name}},\n\nWould a 15-minute demo this week work for you?", delay_days: 0 },
      ],
      enrolled_count: 0,
      reply_count: 0,
    },
  ];

  const { error: seqErr } = await admin
    .from("crm_sequences")
    .insert(demoSequences.map((s) => ({ ...s, user_id: userId })));

  results.sequences = seqErr ? `Error: ${seqErr.message}` : `${demoSequences.length} sequences created`;

  // ── Demo Workflows ──
  const demoWorkflows = [
    {
      name: "High Score Alert",
      status: "active",
      trigger: { type: "lead_score_changed", conditions: { min_score: 80 } },
      actions: [
        { type: "create_task", config: { title: "Follow up with high-score lead", priority: "high" }, order: 0 },
        { type: "notify", config: { message: "Lead scored 80+, follow up ASAP" }, order: 1 },
      ],
      run_count: 7,
    },
    {
      name: "New Lead Enrichment",
      status: "active",
      trigger: { type: "lead_created", conditions: {} },
      actions: [
        { type: "add_tag", config: { tag: "new" }, order: 0 },
        { type: "notify", config: { message: "New lead added to CRM" }, order: 1 },
      ],
      run_count: 23,
    },
  ];

  const { error: wfErr } = await admin
    .from("crm_workflows")
    .insert(demoWorkflows.map((w) => ({ ...w, user_id: userId })));

  results.workflows = wfErr ? `Error: ${wfErr.message}` : `${demoWorkflows.length} workflows created`;

  return NextResponse.json({ success: true, results });
}
