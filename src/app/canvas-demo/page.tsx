"use client";

import CanvasBlock from "@/components/canvas/CanvasBlock";

// ─── MOCK DATA ──────────────────────────────────────────────

const comparisonData = {
  entities: [
    {
      name: "Lindy.ai",
      dimensions: {
        pricing: { value: "$49-499/mo", score: 7, source_url: "https://lindy.ai/pricing" },
        features: { value: "AI agents, automations, 80+ integrations", score: 8 },
        integrations: { value: "Slack, Gmail, HubSpot, Salesforce", score: 7 },
        ease_of_use: { value: "No-code builder, quick setup", score: 9, source_url: "https://g2.com/lindy" },
        customer_support: { value: "Email + chat, knowledge base", score: 6 },
      },
    },
    {
      name: "Relevance AI",
      dimensions: {
        pricing: { value: "$19-599/mo", score: 8, source_url: "https://relevanceai.com/pricing" },
        features: { value: "AI workforce, tool builder, multi-step chains", score: 9 },
        integrations: { value: "Zapier, webhooks, APIs, Snowflake", score: 8 },
        ease_of_use: { value: "Low-code, steeper learning curve", score: 6 },
        customer_support: { value: "Priority support on paid plans", score: 7, source_url: "https://g2.com/relevance" },
      },
    },
    {
      name: "Zapier",
      dimensions: {
        pricing: { value: "$0-599/mo", score: 6, source_url: "https://zapier.com/pricing" },
        features: { value: "Zaps, tables, interfaces, AI actions", score: 7 },
        integrations: { value: "7000+ app integrations", score: 10 },
        ease_of_use: { value: "Very intuitive, drag-and-drop", score: 10, source_url: "https://g2.com/zapier" },
        customer_support: { value: "Community, docs, email support", score: 5 },
      },
    },
  ],
  insights: [
    "Relevance AI scores highest on features (9/10) with its multi-step chain builder, but has the steepest learning curve.",
    "Zapier dominates integrations (10/10) with 7,000+ apps but scores lowest on customer support.",
    "Lindy.ai offers the best ease-of-use (9/10) — ideal for non-technical operators who need quick deployment.",
  ],
};

const kanbanData = {
  columns: [
    {
      id: "new",
      name: "New",
      cards: [
        { id: "1", title: "Acme Corp", subtitle: "Enterprise SaaS", score: 35, note: "Inbound from LinkedIn ad campaign. VP of Sales downloaded our whitepaper.", tags: ["enterprise", "inbound"] },
        { id: "2", title: "TechFlow Inc", subtitle: "AI startup, Series A", score: 42, note: "CTO showed interest in demo after seeing our booth at SaaStr", tags: ["startup", "warm"] },
        { id: "3", title: "GlobalRetail", subtitle: "E-commerce, $50M ARR", score: 28, note: "Downloaded whitepaper on AI automation for retail ops", tags: ["e-commerce"] },
      ],
    },
    {
      id: "contacted",
      name: "Contacted",
      cards: [
        { id: "4", title: "DataPrime", subtitle: "Analytics platform", score: 65, note: "Had intro call, scheduling demo for next week. Strong product-market fit.", tags: ["analytics", "demo"] },
        { id: "5", title: "CloudBase", subtitle: "Infrastructure", score: 55, note: "Replied to cold email, interested in pricing and integration with AWS" },
      ],
    },
    {
      id: "qualified",
      name: "Qualified",
      cards: [
        { id: "6", title: "FinServe Solutions", subtitle: "Fintech, $2M ARR", score: 82, note: "Budget confirmed, decision maker engaged. Looking at annual contract.", tags: ["fintech", "high-value"] },
        { id: "7", title: "MedTech Global", subtitle: "Healthcare SaaS", score: 78, note: "Needs HIPAA compliance, checking with legal. Strong technical fit." },
      ],
    },
    {
      id: "won",
      name: "Won",
      cards: [
        { id: "8", title: "StartupOS", subtitle: "Dev tools", score: 95, note: "Signed $24K annual contract. Champion is Head of Growth.", tags: ["closed", "annual"] },
        { id: "9", title: "EduPlatform", subtitle: "EdTech", score: 90, note: "Monthly plan, $1.2K MRR. Expanding to 3 teams next quarter." },
      ],
    },
  ],
  insights: [
    "Pipeline is top-heavy — 3 leads in New vs. 2 in Qualified. Focus on moving DataPrime and CloudBase forward.",
    "Average deal score increases sharply from Contacted (60) to Qualified (80). The qualification criteria are working.",
    "Won deals average 92.5 score — any lead above 80 should be fast-tracked to close.",
  ],
};

const scoreCardData = {
  title: "SEO Health Check",
  overallScore: 72,
  metrics: [
    { name: "Page Speed", score: 85, detail: "Desktop 92ms, Mobile 1.8s — above average for SaaS sites", status: "good" as const },
    { name: "Mobile Usability", score: 91, detail: "All pages mobile-friendly, responsive design verified across 12 breakpoints", status: "good" as const },
    { name: "SSL Certificate", score: 100, detail: "Valid TLS 1.3, HSTS enabled, no mixed content warnings", status: "good" as const },
    { name: "Indexing", score: 45, detail: "23 pages indexed of 48 total — sitemap needs update, orphan pages detected", status: "warning" as const },
    { name: "Backlinks", score: 32, detail: "47 referring domains, DR 28 — need link building campaign urgently", status: "critical" as const },
    { name: "Core Web Vitals", score: 68, detail: "LCP 2.4s (needs work), FID 95ms (good), CLS 0.08 (good)", status: "warning" as const },
  ],
  insights: [
    "Backlinks are the biggest weakness (32/100). A targeted link-building campaign could boost DR from 28 to 40+ in 90 days.",
    "25 pages are not indexed — check for noindex tags, thin content, and missing internal links.",
    "Core Web Vitals LCP of 2.4s is borderline. Optimizing hero images and deferring non-critical JS would improve this.",
  ],
};

const calendarData = {
  week_start: "2026-03-16",
  days: [
    {
      date: "Mon, Mar 16",
      posts: [
        {
          platform: "linkedin" as const,
          title: "5 AI trends reshaping B2B sales in 2026",
          status: "published" as const,
          time: "09:00",
          hook: "Your SDR team is about to become obsolete. Here's what replaces them.",
          preview: "We analyzed 1,200 B2B companies using AI in their sales stack. The top 5 patterns that separate the winners from everyone else.",
          cta: "Follow for more AI sales insights",
          hashtags: ["AI", "B2BSales", "SalesAutomation"],
        },
        {
          platform: "blog" as const,
          title: "How to Build an AI Sales Pipeline from Scratch",
          status: "published" as const,
          time: "14:00",
          preview: "Step-by-step guide covering lead scoring, automated outreach, and AI-powered follow-ups. Includes templates and real pipeline data from 3 case studies.",
          cta: "Start your free pipeline audit",
        },
      ],
    },
    {
      date: "Tue, Mar 17",
      posts: [
        {
          platform: "twitter" as const,
          title: "Thread: Why your sales team needs AI agents (not just tools)",
          status: "published" as const,
          time: "11:00",
          hook: "Tools automate tasks. Agents automate decisions. Here's the difference.",
          preview: "1/ Most companies buy AI tools and bolt them onto broken processes. That's like putting a turbo on a car with flat tires. You need agents that own the workflow end-to-end.",
          hashtags: ["AIAgents", "SalesTech"],
        },
        {
          platform: "blog" as const,
          title: "The Complete Guide to AI-Powered Outreach",
          status: "scheduled" as const,
          time: "14:00",
          preview: "2,800-word guide covering cold email personalization, optimal send times, and multi-channel sequencing powered by AI. SEO-optimized for 'AI outreach' cluster.",
          notes: "Internal review by marketing team before publish. Check competitor backlinks for link building opportunities.",
        },
      ],
    },
    {
      date: "Wed, Mar 18",
      posts: [
        {
          platform: "instagram" as const,
          title: "Behind the scenes: Building Ultron's agent architecture",
          status: "scheduled" as const,
          time: "10:00",
          preview: "Carousel post showing the architecture diagram, agent communication flow, and real dashboard screenshots.",
          notes: "Need to redact customer data from screenshots. Design team creating carousel template.",
        },
      ],
    },
    {
      date: "Thu, Mar 19",
      posts: [
        {
          platform: "linkedin" as const,
          title: "Case study: How Acme Corp 3x'd their pipeline with AI agents in 60 days",
          status: "draft" as const,
          time: "09:00",
          hook: "Acme Corp went from 20 to 85 qualified leads per month. No new hires. No new tools. Just agents.",
          preview: "Full breakdown of the 60-day implementation: Week 1-2 setup, Week 3-4 optimization, Week 5-8 scaling. Includes before/after metrics and the exact agent config.",
          cta: "Book a demo to see how this works for your pipeline",
          hashtags: ["CaseStudy", "AIAgents", "B2B"],
        },
        {
          platform: "twitter" as const,
          title: "Poll: What's your biggest sales bottleneck in 2026?",
          status: "draft" as const,
          time: "15:00",
          preview: "Options: Lead quality, Follow-up speed, Pipeline visibility, Closing rate. Follow up with thread addressing top answer.",
        },
      ],
    },
    {
      date: "Fri, Mar 20",
      posts: [
        {
          platform: "blog" as const,
          title: "AI Agents vs Traditional Automation: A Deep Dive Comparison",
          status: "draft" as const,
          time: "10:00",
          preview: "Side-by-side comparison covering 8 dimensions: cost, accuracy, speed, scalability, maintenance, flexibility, learning curve, and ROI timeline.",
          notes: "Target keyword: 'AI agents vs automation'. Current SERP difficulty: 34. Should rank within 4-6 weeks.",
        },
      ],
    },
    {
      date: "Sat, Mar 21",
      posts: [
        {
          platform: "linkedin" as const,
          title: "Weekend read: The future of autonomous business operations",
          status: "draft" as const,
          time: "08:00",
          hook: "In 3 years, the average SaaS company will run with 40% fewer people and 3x the output.",
          preview: "Long-form thought leadership piece on where autonomous agents are headed. Covers hiring implications, skill shifts, and what founders should invest in now.",
        },
      ],
    },
    {
      date: "Sun, Mar 22",
      posts: [],
    },
  ],
  insights: [
    "LinkedIn and blog content dominate the schedule — consider adding more Twitter threads for reach.",
    "Saturday (Mar 22) has no content planned. Weekend posts on LinkedIn get 18% higher engagement.",
    "3 of 8 posts are still in draft — finalize by Thursday to maintain the publishing cadence.",
  ],
};

const sequenceData = {
  sequence_name: "Cold Outreach — SaaS Decision Makers",
  steps: [
    {
      step: 1,
      subject: "Quick question about {{company}} growth",
      preview: "Hi {{first_name}}, I noticed {{company}} just raised Series A — congrats! I work with similar-stage companies to automate their outbound pipeline using AI agents. Would a 15-min demo be useful?",
      send_day: 1,
      status: "sent" as const,
    },
    {
      step: 2,
      subject: "Re: {{company}} — case study inside",
      preview: "Following up on my last note. Thought you might find this relevant — we helped DataPrime go from 20 to 85 qualified leads/month using autonomous AI agents. Here's the full breakdown...",
      send_day: 4,
      status: "active" as const,
    },
    {
      step: 3,
      subject: "Last one — free audit for {{company}}",
      preview: "I know you're busy so I'll keep this short. We're offering a free pipeline audit for high-growth SaaS companies this month. No strings attached. If the timing isn't right, no worries at all.",
      send_day: 7,
      status: "draft" as const,
    },
  ],
  insights: [
    "Step 1 has a 34% open rate — the personalized Series A mention is driving opens. Keep this pattern.",
    "3-day gap between Step 1 and 2 is optimal. Data shows reply rates drop 40% with gaps over 5 days.",
    "Consider adding a Step 4 with a LinkedIn connection request for non-responders — multi-channel increases reply rates by 28%.",
  ],
};

const pricingData = {
  cards: [
    {
      company: "Lindy.ai",
      plan: "Pro",
      price: "$99",
      period: "month",
      features: [
        { name: "5 AI agents", included: true },
        { name: "Unlimited automations", included: true },
        { name: "Slack integration", included: true },
        { name: "Custom workflows", included: false },
        { name: "API access", included: false },
        { name: "Priority support", included: false },
      ],
    },
    {
      company: "Ultron",
      plan: "Max",
      price: "$79",
      period: "month",
      highlighted: true,
      features: [
        { name: "5 AI agents", included: true },
        { name: "Unlimited automations", included: true },
        { name: "All integrations", included: true },
        { name: "Custom workflows", included: true },
        { name: "API access", included: true },
        { name: "Priority support", included: true },
      ],
    },
    {
      company: "Relevance AI",
      plan: "Business",
      price: "$199",
      period: "month",
      features: [
        { name: "10 AI agents", included: true },
        { name: "Unlimited automations", included: true },
        { name: "Enterprise integrations", included: true },
        { name: "Custom workflows", included: true },
        { name: "API access", included: true },
        { name: "Dedicated support", included: false },
      ],
    },
  ],
  insights: [
    "Ultron Max offers the most features per dollar at $79/mo — 2.5x cheaper than Relevance AI with equivalent capabilities.",
    "Lindy.ai Pro lacks API access and custom workflows, limiting it to simple use cases only.",
    "Relevance AI Business at $199/mo doesn't include dedicated support — a surprising gap at that price point.",
  ],
};

const lineChartData = {
  type: "line" as const,
  title: "Monthly Revenue Trend",
  data: [
    { name: "Jan", value: 12000 },
    { name: "Feb", value: 15000 },
    { name: "Mar", value: 18500 },
    { name: "Apr", value: 17200 },
    { name: "May", value: 22000 },
    { name: "Jun", value: 28000 },
    { name: "Jul", value: 32000 },
    { name: "Aug", value: 35500 },
  ],
  insights: [
    "Revenue grew 196% from Jan ($12K) to Aug ($35.5K) — strong month-over-month acceleration.",
    "April dip to $17.2K correlates with the Q1 churn spike. Retention improvements in May drove recovery.",
  ],
};

const barChartData = {
  type: "bar" as const,
  title: "Feature Comparison Scores",
  data: [
    { name: "AI Quality", value: 92 },
    { name: "Integrations", value: 78 },
    { name: "Ease of Use", value: 85 },
    { name: "Support", value: 70 },
    { name: "Pricing", value: 88 },
  ],
  insights: [
    "AI Quality (92) is our strongest differentiator — lean into this in positioning and sales collateral.",
    "Support (70) is the weakest score. Hiring 2 more support engineers would close this gap.",
  ],
};

const pieChartData = {
  type: "pie" as const,
  title: "Market Share Distribution",
  data: [
    { name: "Zapier", value: 42 },
    { name: "Lindy.ai", value: 18 },
    { name: "Relevance AI", value: 15 },
    { name: "Others", value: 25 },
  ],
  insights: [
    "Zapier holds 42% market share but their AI capabilities are limited — this is our entry point.",
    "The 'Others' segment (25%) represents fragmented small players — ripe for consolidation.",
  ],
};

const timelineData = {
  events: [
    { date: "Mar 2024", title: "Seed Round", description: "Raised $2.5M seed led by Gradient Ventures. Focused on building core AI agent infrastructure and assembling the founding team.", color: "#34C759" },
    { date: "Jul 2024", title: "Product Launch", description: "Launched v1.0 with 5 AI agents: Sentinel, Cortex, Specter, Striker, Pulse. Onboarded first 50 beta customers.", color: "#0098F3" },
    { date: "Nov 2024", title: "Series A", description: "Closed $12M Series A at $60M valuation. Expanding team to 25 people, building enterprise features and SOC2.", color: "#AF52DE" },
    { date: "Feb 2025", title: "Enterprise Launch", description: "Deployed for 3 Fortune 500 companies. Launched SOC2 compliance, SSO, advanced analytics, and custom agent builder.", color: "#FFD60A" },
    { date: "Mar 2026", title: "Platform v3.0", description: "Canvas visual components, client portal, deployment system, and composable agent architecture. 500+ active teams.", color: "#DA4E24" },
  ],
  insights: [
    "18 months from seed to enterprise deployment — faster than industry average of 24 months.",
    "Revenue milestone: $0 to $500K ARR in first 8 months post-launch.",
    "Next milestone: Platform v4.0 with marketplace for third-party agent templates (Q3 2026).",
  ],
};

const funnelData = {
  stages: [
    { name: "Website Visitors", count: 12500, percentage: 100 },
    { name: "Signups", count: 3200, percentage: 25.6 },
    { name: "Activated Trial", count: 1800, percentage: 14.4 },
    { name: "Paid Conversion", count: 420, percentage: 3.4 },
  ],
  insights: [
    "25.6% visitor-to-signup rate is strong (industry avg: 15-20%). The landing page is converting well.",
    "Signup-to-activation drop-off is 43.7% — onboarding flow needs improvement. Consider adding guided setup wizard.",
    "3.4% overall conversion rate translates to ~$33.6K MRR at $80/mo average. Target: improve activation to get to $50K MRR.",
  ],
};

const matrixData = {
  title: "Channel Priority Matrix",
  x_axis: ["Low Effort", "High Effort"] as [string, string],
  y_axis: ["Low Impact", "High Impact"] as [string, string],
  quadrants: ["Quick Wins", "Strategic Bets", "Deprioritize", "Optimize"] as [string, string, string, string],
  items: {
    tl: [
      { name: "LinkedIn organic posts", description: "3x/week thought leadership — already generating 40% of inbound" },
      { name: "Email nurture drips", description: "Automated sequences for trial users, 22% conversion rate" },
    ],
    tr: [
      { name: "Podcast launch", description: "Weekly B2B GTM podcast — high authority building, 6-month ramp" },
      { name: "Partner ecosystem", description: "Co-sell with HubSpot/Salesforce partners, complex but high LTV" },
    ],
    bl: [
      { name: "Print advertising", description: "Low ROI for SaaS, expensive CPM, hard to track" },
      { name: "Trade show booths", description: "$15K+ per event, inconsistent lead quality" },
    ],
    br: [
      { name: "Google Ads", description: "Running but CPA is $180 — needs landing page optimization" },
      { name: "Cold outbound", description: "2% reply rate, improve targeting and personalization" },
    ],
  },
  insights: [
    "LinkedIn organic and email nurture are your highest-ROI channels right now — double down on content velocity.",
    "Google Ads CPA of $180 is 2x target. A/B test landing pages before increasing spend.",
    "Podcast is a 6-month play but compounds — start now for Q4 pipeline impact.",
  ],
};

const checklistData = {
  title: "GTM Readiness Audit",
  sections: [
    {
      name: "Positioning & Messaging",
      items: [
        { label: "ICP clearly defined with firmographic + behavioral criteria", status: "pass" as const, detail: "3 ICP segments documented with scoring model" },
        { label: "Value proposition tested with 10+ prospects", status: "pass" as const, detail: "Win rate improved 18% after positioning refresh" },
        { label: "Competitive battle cards up to date", status: "warning" as const, detail: "Last updated 45 days ago — Lindy.ai launched new features since" },
        { label: "Pricing page reflects current packaging", status: "fail" as const, detail: "Enterprise tier still shows old feature set" },
      ],
    },
    {
      name: "Sales Infrastructure",
      items: [
        { label: "CRM pipeline stages match buyer journey", status: "pass" as const },
        { label: "Lead scoring model active and calibrated", status: "pass" as const, detail: "MQL threshold set at 65, validated against last 200 conversions" },
        { label: "Sales playbook documented for each ICP", status: "warning" as const, detail: "Only 2 of 3 ICPs have playbooks — mid-market segment missing" },
        { label: "Demo environment stable and up to date", status: "pass" as const },
      ],
    },
    {
      name: "Content & Demand Gen",
      items: [
        { label: "Blog publishing cadence ≥ 2x/week", status: "fail" as const, detail: "Currently averaging 0.8 posts/week — content team understaffed" },
        { label: "Email sequences for each funnel stage", status: "pass" as const },
        { label: "Case studies for top 2 verticals", status: "warning" as const, detail: "Have SaaS case study, missing fintech vertical" },
        { label: "SEO keyword strategy documented", status: "pass" as const, detail: "Targeting 45 keywords, ranking page 1 for 12" },
      ],
    },
  ],
  insights: [
    "Overall readiness is 67% — the pricing page and blog cadence are the two critical blockers to fix this week.",
    "Sales infrastructure is the strongest area (75%). Positioning needs the competitive battle cards refreshed.",
    "Missing mid-market playbook is a risk — this segment represents 35% of pipeline.",
  ],
};

const decisionTreeData = {
  title: "Lead Qualification Flow",
  root: {
    id: "q1",
    label: "Does the lead match our ICP firmographics?",
    description: "Check: B2B SaaS, 10-500 employees, Series A+, US/EU",
    type: "question" as const,
    children: [
      {
        edge_label: "Yes — ICP match confirmed",
        node: {
          id: "q2",
          label: "Has the lead shown buying intent?",
          description: "Signals: pricing page visit, demo request, G2 comparison, or content download",
          type: "question" as const,
          children: [
            {
              edge_label: "Yes — high intent signals",
              node: {
                id: "a1",
                label: "Route to AE for immediate outreach",
                description: "SLA: contact within 4 hours. Use enterprise playbook.",
                type: "action" as const,
                children: [
                  {
                    edge_label: "After qualification call",
                    node: {
                      id: "o1",
                      label: "SQL — Add to pipeline with deal score",
                      description: "Expected close rate: 35%. Average deal size: $18K ARR.",
                      type: "outcome" as const,
                    },
                  },
                ],
              },
            },
            {
              edge_label: "No — low/no intent",
              node: {
                id: "a2",
                label: "Enroll in nurture sequence",
                description: "6-email drip over 3 weeks with case studies and ROI calculator",
                type: "action" as const,
                children: [
                  {
                    edge_label: "After nurture completes",
                    node: {
                      id: "o2",
                      label: "MQL — Re-evaluate after engagement scoring",
                      description: "Move to AE queue if engagement score exceeds 65.",
                      type: "outcome" as const,
                    },
                  },
                ],
              },
            },
          ],
        },
      },
      {
        edge_label: "No — outside ICP",
        node: {
          id: "a3",
          label: "Tag as non-ICP, add to general newsletter",
          description: "Don't discard — 12% of non-ICP leads convert through referrals",
          type: "action" as const,
          children: [
            {
              edge_label: "Result",
              node: {
                id: "o3",
                label: "Passive — Monitor for ICP changes",
                description: "Re-evaluate if company raises funding or enters target vertical.",
                type: "outcome" as const,
              },
            },
          ],
        },
      },
    ],
  },
  insights: [
    "High-intent ICP leads have a 35% close rate — the 4-hour SLA is critical, response time drops close rate 10% per hour after that.",
    "12% of non-ICP leads convert via referrals — don't burn this bridge with aggressive disqualification.",
    "Nurture sequence converts 18% of low-intent ICP leads to SQL within 30 days.",
  ],
};

const swotGridData = {
  title: "Ultron GTM SWOT Analysis",
  strengths: [
    { text: "AI-native product architecture", detail: "Built from ground up for autonomous agents, not retrofitted" },
    { text: "Fast time-to-value", detail: "Average customer deploys first agent in 47 minutes" },
    { text: "Strong founder-market fit", detail: "Founding team has 40+ years combined B2B SaaS experience" },
    { text: "Pricing advantage", detail: "30-50% cheaper than Relevance AI and Lindy.ai at feature parity" },
  ],
  weaknesses: [
    { text: "Small brand awareness", detail: "DR 28, only 47 referring domains vs competitors at 200+" },
    { text: "Limited case studies", detail: "Only 3 published case studies, need 10+ for enterprise credibility" },
    { text: "No SOC2 Type II yet", detail: "Type I complete, Type II audit in progress — blocks some enterprise deals" },
  ],
  opportunities: [
    { text: "AI agent market growing 340% YoY", detail: "Gartner predicts $12B market by 2028" },
    { text: "Competitor gaps in mid-market", detail: "Zapier too simple, Relevance too complex — sweet spot is underserved" },
    { text: "Platform ecosystem play", detail: "Agent marketplace could create network effects and lock-in" },
    { text: "Channel partnerships", detail: "HubSpot and Salesforce ecosystems have no strong AI agent partner yet" },
  ],
  threats: [
    { text: "Big tech entering space", detail: "Microsoft Copilot, Google Duet expanding to agent workflows" },
    { text: "Funding environment tightening", detail: "Series B valuations compressed 30% — need to hit profitability milestones" },
    { text: "Customer AI fatigue", detail: "Buyers overwhelmed by AI tool proliferation, harder to differentiate" },
  ],
  insights: [
    "The mid-market gap is the #1 opportunity — position as 'Zapier intelligence, enterprise power, startup speed'.",
    "SOC2 Type II is the most urgent weakness — it's blocking 4 enterprise deals worth $280K ARR.",
    "Big tech threat is real but their agent products are horizontal. Our vertical GTM focus is defensible for 18-24 months.",
  ],
};

const radarChartData = {
  title: "GTM Readiness Assessment",
  axes: [
    { label: "Positioning", value: 78 },
    { label: "Sales Process", value: 82 },
    { label: "Content", value: 55 },
    { label: "Demand Gen", value: 64 },
    { label: "Product", value: 91 },
    { label: "Team", value: 72 },
    { label: "Analytics", value: 68 },
    { label: "Partnerships", value: 35 },
  ],
  comparison: {
    label: "Industry Avg",
    values: [65, 60, 70, 58, 72, 65, 55, 50],
  },
  insights: [
    "Product (91) and Sales Process (82) are standout strengths — well above industry average of 72 and 60 respectively.",
    "Partnerships (35) is the biggest gap and below industry average (50). Channel strategy needs immediate attention.",
    "Content (55) is below industry average (70) — the blog cadence issue is dragging this down significantly.",
  ],
};


// ─── NEW COMPONENT DATA ─────────────────────────────────────

const carouselData = {
  title: "5 Rules of Clean Design",
  slides: [
    { id: "s1", heading: "5 Rules of Clean Design", body: "A visual guide to creating designs that breathe, communicate, and convert.", layout: "title" as const, footnote: "Swipe to learn →" },
    { id: "s2", heading: "1. Whitespace Is Not Wasted Space", layout: "do_dont" as const, items: [{ label: "Use at least 40px padding between sections", type: "do" as const }, { label: "Cram every pixel with content", type: "dont" as const }] },
    { id: "s3", heading: "2. Limit Your Typefaces", body: "Stick to 2 fonts maximum — one for headings, one for body.", layout: "do_dont" as const, items: [{ label: "Pair a bold sans-serif heading with a clean body font", type: "do" as const }, { label: 'Use 5 different fonts to "add variety"', type: "dont" as const }] },
    { id: "s4", heading: "3. Use Color with Purpose", layout: "list" as const, items: [{ label: "1 primary color for CTAs and key actions" }, { label: "1-2 secondary colors for accents" }, { label: "Neutral palette for text and backgrounds" }, { label: "Semantic colors for feedback (success, error, warning)" }] },
    { id: "s5", heading: '"Good design is as little design as possible."', body: "— Dieter Rams", layout: "quote" as const },
    { id: "s6", heading: "Start Applying These Rules Today", body: "Pick one rule, apply it to your next project, and see the difference.\n\nFollow for more design tips.", layout: "cta" as const },
  ],
  style: "light" as const,
  branding: { name: "Ultron Design", handle: "@ultronhq" },
  insights: ["Carousels get 3x more engagement than static posts on LinkedIn", "Keep each slide to one core idea for maximum retention"],
};

const tractionData = {
  title: "3 Stages to €1M ARR — Traction Dashboard",
  period: "Q1 2026",
  kpis: [
    { label: "ARR", value: "€320,000", change: "+42% QoQ", trend: "up" as const, status: "good" as const },
    { label: "MRR", value: "€26,700", change: "+18% MoM", trend: "up" as const, status: "good" as const },
    { label: "Paying Customers", value: "38", change: "+8 this quarter", trend: "up" as const, status: "good" as const },
    { label: "MoM Growth Rate", value: "18%", change: "+3pp", trend: "up" as const, status: "good" as const },
    { label: "Current Stage", value: "Stage 2: Focus Mode", change: "Entered at €100K ARR", trend: "up" as const, status: "good" as const },
  ],
  stages: [
    { name: "Stage 1: Hustle Mode", range: "€0 – €100K ARR", status: "completed" as const, description: "Run tests, validate hypotheses, and experiment with GTM.", milestones: ["Problem-Solution Fit validated", "First 10 paying customers", "Identified 2-3 channels"] },
    { name: "Stage 2: Focus Mode", range: "€100K – €1M ARR", status: "active" as const, description: "1 ICP, 1 use case, 1-2 channels. Build GTM Playbook V1.", milestones: ["Narrowed to 1 ICP", "Standardized sales process", "Primary channel producing pipeline"] },
    { name: "Stage 3: Expansion Mode", range: "€1M+ ARR", status: "upcoming" as const, description: "New ICPs, new use cases, new channels. Scale the GTM machine.", milestones: ["Expand to 2-3 ICPs", "Launch 2+ new channels", "Build SDR/BDR team"] },
  ],
  chart: {
    type: "area" as const,
    data: [
      { name: "Jan '25", value: 15000 }, { name: "Mar '25", value: 28000 }, { name: "May '25", value: 48000 },
      { name: "Jul '25", value: 72000 }, { name: "Sep '25", value: 100000 }, { name: "Nov '25", value: 145000 },
      { name: "Jan '26", value: 210000 }, { name: "Mar '26", value: 320000 },
    ],
  },
  breakdown: [
    { label: "Problem-Solution Fit", value: "Achieved", percentage: 100 },
    { label: "Product-Market Fit", value: "In Progress", percentage: 65 },
    { label: "GTM Fit", value: "Upcoming", percentage: 15 },
  ],
  insights: [
    "Currently in Stage 2 (Focus Mode) at €320K ARR — on track to reach €1M ARR by Q4 2026",
    "At 18% MoM growth, the math works: €320K → €1M ARR in ~7 months",
    "Key risk: premature expansion into new ICPs before the core playbook is proven",
  ],
};

const hookCardsData = {
  title: "Hook Formulas for Sales Content",
  cards: [
    { id: "h1", category: "Curiosity Gap", hook: "I discovered something about [topic] that nobody talks about.", example: 'I discovered something about hiring that nobody talks about. The best candidates never apply.', platform: "linkedin", color: "#6366F1" },
    { id: "h2", category: "Contrarian Take", hook: "Unpopular opinion: Everything you know about [topic] is wrong.", example: "Unpopular opinion: Multitasking isn't killing your productivity — context-switching without systems is.", platform: "twitter", color: "#EC4899" },
    { id: "h3", category: "Stat Opener", hook: "[Number]% of [group] fail at [topic]. Here's what the other [remaining]% do differently.", example: "92% of New Year's resolutions fail by February. Here's what the 8% do differently.", platform: "linkedin", color: "#14B8A6" },
    { id: "h4", category: "Story Hook", hook: "[Time] ago, I [starting point]. Today, I [result]. Here's the full story:", example: "18 months ago, I was burning out at 80-hour weeks. Today, I work 35 hours and earn 3x more.", platform: "linkedin", color: "#F59E0B" },
    { id: "h5", category: "Bold Claim", hook: "[Topic] is a solved problem. Most people just overcomplicate it.", example: "Content creation is a solved problem. Here's the 30-minute system I use for a week of content.", platform: "twitter", color: "#EF4444" },
    { id: "h6", category: "How-To", hook: "How to [achieve outcome] (even if [common objection]):", example: "How to build a personal brand on LinkedIn (even if you have zero followers).", platform: "linkedin", color: "#22C55E" },
  ],
  insights: ["The first line determines 80% of engagement", "Curiosity Gap and Story Hooks perform best on LinkedIn"],
};

const capTableData = {
  title: "Capitalization Table — Post Series A",
  columns: [
    { key: "shareholder", label: "Shareholder", type: "text" as const },
    { key: "shareClass", label: "Share Class", type: "text" as const },
    { key: "shares", label: "Shares", type: "number" as const },
    { key: "ownership", label: "Ownership %", type: "percentage" as const },
    { key: "invested", label: "Invested", type: "currency" as const },
    { key: "valuation", label: "Value at $25M", type: "currency" as const },
  ],
  rows: [
    { shareholder: "Sarah Chen (CEO)", shareClass: "Common", shares: 3000000, ownership: 30.0, invested: "$25,000", valuation: "$7,500,000" },
    { shareholder: "Marcus Rodriguez (CTO)", shareClass: "Common", shares: 2500000, ownership: 25.0, invested: "$25,000", valuation: "$6,250,000" },
    { shareholder: "Sequoia Capital", shareClass: "Series A Preferred", shares: 2000000, ownership: 20.0, invested: "$5,000,000", valuation: "$5,000,000" },
    { shareholder: "First Round Capital", shareClass: "Seed Preferred", shares: 1000000, ownership: 10.0, invested: "$1,500,000", valuation: "$2,500,000" },
    { shareholder: "Angel Investors (3)", shareClass: "Seed Preferred", shares: 500000, ownership: 5.0, invested: "$500,000", valuation: "$1,250,000" },
    { shareholder: "ESOP", shareClass: "Options (Common)", shares: 1000000, ownership: 10.0, invested: "—", valuation: "$2,500,000" },
  ],
  totals: { shareholder: "Total", shareClass: "—", shares: 10000000, ownership: 100.0, invested: "$7,050,000", valuation: "$25,000,000" },
  insights: ["Founders retain 55% combined post-Series A", "ESOP at 10% — plan to expand to 15% before Series B"],
};

const proposalData = {
  title: "Proposal: Platform Implementation for Acme Corp",
  subtitle: "Prepared by Ultron",
  sections: [
    { heading: "Executive Summary", content: "This proposal outlines our recommended approach to Platform Implementation for Acme Corp. Based on our discovery conversations, we understand that Acme Corp is looking to streamline operations and drive measurable revenue growth." },
    { heading: "Problem Statement", content: "Acme Corp currently faces several challenges limiting growth:", items: ["Manual processes consuming 15+ hours per week", "Lack of pipeline visibility and forecasting accuracy", "Fragmented tool stack creating data silos", "Inability to scale without proportional headcount"] },
    { heading: "Proposed Solution", content: "We recommend a phased implementation:", items: ["Phase 1 (Weeks 1-2): Core setup, data migration, CRM integration", "Phase 2 (Weeks 3-4): Workflow automation and team onboarding", "Phase 3 (Weeks 5-6): Advanced analytics and custom reporting", "Phase 4 (Ongoing): Optimization and quarterly business reviews"] },
    { heading: "Pricing", content: "Pricing aligned with Acme Corp's growth:", items: ["Platform License: $4,000/month (annual)", "Implementation: $8,000 one-time", "Dedicated CSM: Included", "Annual total: $56,000 (15% savings vs. monthly)"], type: "highlight" as const },
    { heading: "Next Steps", content: "To move forward:", items: ["Schedule 30-min alignment call with stakeholders", "Complete technical requirements questionnaire", "Review and sign the MSA", "Set target go-live date"], type: "callout" as const },
  ],
  metadata: { client: "Acme Corp", date: "March 2026", version: "1.0" },
};

const positioningData = {
  title: "Positioning Canvas — Ultron",
  anchors: [
    { dimension: "Target Audience", your_product: "Mid-market B2B SaaS (50-500 employees)", competitors: { "Zapier": "SMB and prosumers (1-50 employees)", "Relevance AI": "Enterprise (1000+ employees)" } },
    { dimension: "Key Differentiator", your_product: "AI-powered automation with human-in-the-loop control", competitors: { "Zapier": "Breadth of integrations (7000+ apps)", "Relevance AI": "Enterprise-grade multi-step chains" } },
    { dimension: "Buying Process", your_product: "2-4 week evaluation, champion + VP approval", competitors: { "Zapier": "Same-day sign-up, credit card", "Relevance AI": "3-6 month procurement with legal" } },
    { dimension: "Channel Alignment", your_product: "Product-led growth + outbound sales hybrid", competitors: { "Zapier": "Pure PLG, self-serve only", "Relevance AI": "Enterprise field sales" } },
    { dimension: "Budget Sensitivity", your_product: "Value-oriented — transparent pricing, quick ROI", competitors: { "Zapier": "Freemium-led, low willingness to pay", "Relevance AI": "Premium pricing, long procurement" } },
  ],
  recommendation: "The mid-market gap between Zapier (too simple) and Relevance AI (too complex) is our sweet spot. Double down on the 'AI + human control' narrative.",
  insights: ["Ultron occupies a distinct mid-market position", "The hybrid PLG + sales motion is a competitive moat", "Biggest risk: being perceived as too complex for SMB, too small for enterprise"],
};

const infographicData = {
  title: "SaaS Growth Metrics That Matter",
  subtitle: "The key numbers every SaaS founder should track for sustainable growth.",
  sections: [
    { heading: "Revenue Health", type: "stat" as const, items: [
      { label: "Net Revenue Retention", value: "120%+", detail: "Best-in-class SaaS companies retain and expand existing revenue", icon: "trending-up" },
      { label: "Gross Margin", value: "70-80%", detail: "Target range for healthy SaaS unit economics", icon: "percent" },
      { label: "ARR Growth", value: "3x 3x 2x 2x 2x", detail: "T2D3 growth trajectory from $2M to $100M+ ARR", icon: "zap" },
    ]},
    { heading: "Customer Acquisition", type: "comparison" as const, items: [
      { label: "CAC Payback Period", value: "< 18 months", detail: "Time to recover full customer acquisition cost" },
      { label: "LTV:CAC Ratio", value: "3:1 or higher", detail: "Below 3:1 signals overspending" },
      { label: "Magic Number", value: "> 0.75", detail: "Net new ARR / S&M spend. Above 1.0 = highly efficient" },
    ]},
    { heading: "Efficiency", type: "flow" as const, items: [
      { label: "Rule of 40", value: "Growth % + Profit % ≥ 40", detail: "Top quartile exceeds 60" },
      { label: "Burn Multiple", value: "< 1.5x", detail: "Net burn / net new ARR. Below 1x is exceptional" },
      { label: "ARR per Employee", value: "$150K-$300K", detail: "Best-in-class exceeds $300K" },
    ]},
    { heading: "What Top Operators Say", type: "quote" as const, items: [
      { label: "Jason Lemkin", value: '"If NRR is above 120%, almost everything else fixes itself."', detail: "Founder, SaaStr" },
    ]},
  ],
  source: "Compiled from OpenView, Bessemer, SaaStr benchmarks (2025)",
  insights: ["Focus on NRR above all else — it compounds", "Track leading indicators (activation, engagement) not just lagging ones"],
};

// ─── SECTIONS ───────────────────────────────────────────────

const SECTIONS: Array<{ title: string; type: string; data: Record<string, unknown> }> = [
  // ── Original 16 components ──
  { title: "Competitor Battle Map", type: "comparison_table", data: comparisonData },
  { title: "Sales Pipeline", type: "kanban", data: kanbanData },
  { title: "SEO Health Check", type: "score_card", data: scoreCardData },
  { title: "Sales Funnel", type: "funnel", data: funnelData },
  { title: "Content Calendar", type: "content_calendar", data: calendarData },
  { title: "Outreach Sequence", type: "sequence", data: sequenceData },
  { title: "Pricing Comparison", type: "pricing_cards", data: pricingData },
  { title: "Revenue Trend (Line Chart)", type: "chart", data: lineChartData },
  { title: "Feature Scores (Bar Chart)", type: "chart", data: barChartData },
  { title: "Market Share (Pie Chart)", type: "chart", data: pieChartData },
  { title: "Company Roadmap", type: "timeline", data: timelineData },
  { title: "Channel Priority Matrix", type: "matrix", data: matrixData },
  { title: "GTM Readiness Audit", type: "checklist", data: checklistData },
  { title: "Lead Qualification Flow", type: "decision_tree", data: decisionTreeData },
  { title: "GTM SWOT Analysis", type: "swot_grid", data: swotGridData },
  { title: "GTM Readiness Radar", type: "radar_chart", data: radarChartData },
  // ── NEW: 7 new canvas types ──
  { title: "Carousel — Clean Design Tips", type: "carousel", data: carouselData },
  { title: "Traction Dashboard — 3 Stages to €1M ARR", type: "metrics_dashboard", data: tractionData },
  { title: "Hook Generator", type: "text_cards", data: hookCardsData },
  { title: "Cap Table — Post Series A", type: "data_table", data: capTableData },
  { title: "Sales Proposal", type: "structured_doc", data: proposalData },
  { title: "Positioning Canvas", type: "positioning_map", data: positioningData },
  { title: "SaaS Growth Metrics Infographic", type: "infographic", data: infographicData },
];

// ─── PAGE ───────────────────────────────────────────────────

export default function CanvasDemoPage() {
  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white p-6 lg:p-10">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* Header */}
        <div className="space-y-3 pt-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#DA4E24] to-[#DA4E24]/60 flex items-center justify-center text-white font-black text-sm">
              U
            </div>
            <div>
              <h1 className="text-2xl font-black text-white tracking-tight">Ultron Canvas</h1>
              <p className="text-xs text-white/30 mt-0.5">23 visual components &middot; 32 templates &middot; 5 categories</p>
            </div>
          </div>
          <p className="text-sm text-white/40 max-w-xl leading-relaxed">
            Rich visual outputs for chat, deployments, and client portals. Each component is data-driven and renders from structured JSON.
          </p>
        </div>

        {/* Unknown Type Fallback */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-1 h-4 rounded-full bg-amber-500/30" />
            <h2 className="text-xs font-bold text-white/40 uppercase tracking-widest">Unknown Type Fallback</h2>
          </div>
          <CanvasBlock type="unknown_widget" data={{ message: "This type is not registered", count: 42 }} />
        </div>

        {/* All Components */}
        {SECTIONS.map((section, i) => {
          const colors = ["#DA4E24", "#3b82f6", "#22c55e", "#a855f7", "#f59e0b", "#ef4444", "#0ea5e9", "#ec4899", "#6366f1", "#14b8a6", "#f97316", "#8b5cf6"];
          return (
            <div key={section.title} className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-1 h-4 rounded-full" style={{ background: colors[i % colors.length] }} />
                <h2 className="text-xs font-bold text-white/40 uppercase tracking-widest">{section.title}</h2>
              </div>
              <CanvasBlock type={section.type} data={section.data} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
