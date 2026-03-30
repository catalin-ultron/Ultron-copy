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
    "Lindy.ai offers the best ease-of-use (9/10) -ideal for non-technical operators who need quick deployment.",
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
    "Pipeline is top-heavy -3 leads in New vs. 2 in Qualified. Focus on moving DataPrime and CloudBase forward.",
    "Average deal score increases sharply from Contacted (60) to Qualified (80). The qualification criteria are working.",
    "Won deals average 92.5 score -any lead above 80 should be fast-tracked to close.",
  ],
};

const scoreCardData = {
  title: "SEO Health Check",
  overallScore: 72,
  metrics: [
    { name: "Page Speed", score: 85, detail: "Desktop 92ms, Mobile 1.8s -above average for SaaS sites", status: "good" as const },
    { name: "Mobile Usability", score: 91, detail: "All pages mobile-friendly, responsive design verified across 12 breakpoints", status: "good" as const },
    { name: "SSL Certificate", score: 100, detail: "Valid TLS 1.3, HSTS enabled, no mixed content warnings", status: "good" as const },
    { name: "Indexing", score: 45, detail: "23 pages indexed of 48 total -sitemap needs update, orphan pages detected", status: "warning" as const },
    { name: "Backlinks", score: 32, detail: "47 referring domains, DR 28 -need link building campaign urgently", status: "critical" as const },
    { name: "Core Web Vitals", score: 68, detail: "LCP 2.4s (needs work), FID 95ms (good), CLS 0.08 (good)", status: "warning" as const },
  ],
  insights: [
    "Backlinks are the biggest weakness (32/100). A targeted link-building campaign could boost DR from 28 to 40+ in 90 days.",
    "25 pages are not indexed -check for noindex tags, thin content, and missing internal links.",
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
    "LinkedIn and blog content dominate the schedule -consider adding more Twitter threads for reach.",
    "Saturday (Mar 22) has no content planned. Weekend posts on LinkedIn get 18% higher engagement.",
    "3 of 8 posts are still in draft -finalize by Thursday to maintain the publishing cadence.",
  ],
};

const sequenceData = {
  sequence_name: "Cold Outreach -SaaS Decision Makers",
  steps: [
    {
      step: 1,
      subject: "Quick question about {{company}} growth",
      preview: "Hi {{first_name}}, I noticed {{company}} just raised Series A -congrats! I work with similar-stage companies to automate their outbound pipeline using AI agents. Would a 15-min demo be useful?",
      send_day: 1,
      status: "sent" as const,
    },
    {
      step: 2,
      subject: "Re: {{company}} -case study inside",
      preview: "Following up on my last note. Thought you might find this relevant -we helped DataPrime go from 20 to 85 qualified leads/month using autonomous AI agents. Here's the full breakdown...",
      send_day: 4,
      status: "active" as const,
    },
    {
      step: 3,
      subject: "Last one -free audit for {{company}}",
      preview: "I know you're busy so I'll keep this short. We're offering a free pipeline audit for high-growth SaaS companies this month. No strings attached. If the timing isn't right, no worries at all.",
      send_day: 7,
      status: "draft" as const,
    },
  ],
  insights: [
    "Step 1 has a 34% open rate -the personalized Series A mention is driving opens. Keep this pattern.",
    "3-day gap between Step 1 and 2 is optimal. Data shows reply rates drop 40% with gaps over 5 days.",
    "Consider adding a Step 4 with a LinkedIn connection request for non-responders -multi-channel increases reply rates by 28%.",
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
    "Ultron Max offers the most features per dollar at $79/mo -2.5x cheaper than Relevance AI with equivalent capabilities.",
    "Lindy.ai Pro lacks API access and custom workflows, limiting it to simple use cases only.",
    "Relevance AI Business at $199/mo doesn't include dedicated support -a surprising gap at that price point.",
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
    "Revenue grew 196% from Jan ($12K) to Aug ($35.5K) -strong month-over-month acceleration.",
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
    "AI Quality (92) is our strongest differentiator -lean into this in positioning and sales collateral.",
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
    "Zapier holds 42% market share but their AI capabilities are limited -this is our entry point.",
    "The 'Others' segment (25%) represents fragmented small players -ripe for consolidation.",
  ],
};

const timelineData = {
  events: [
    { date: "Mar 2024", title: "Seed Round", description: "Raised $2.5M seed led by Gradient Ventures. Focused on building core AI agent infrastructure and assembling the founding team.", color: "#22c55e" },
    { date: "Jul 2024", title: "Product Launch", description: "Launched v1.0 with 5 AI agents: Sentinel, Cortex, Specter, Striker, Pulse. Onboarded first 50 beta customers.", color: "#3b82f6" },
    { date: "Nov 2024", title: "Series A", description: "Closed $12M Series A at $60M valuation. Expanding team to 25 people, building enterprise features and SOC2.", color: "#a855f7" },
    { date: "Feb 2025", title: "Enterprise Launch", description: "Deployed for 3 Fortune 500 companies. Launched SOC2 compliance, SSO, advanced analytics, and custom agent builder.", color: "#f59e0b" },
    { date: "Mar 2026", title: "Platform v3.0", description: "Canvas visual components, client portal, deployment system, and composable agent architecture. 500+ active teams.", color: "#DA4E24" },
  ],
  insights: [
    "18 months from seed to enterprise deployment -faster than industry average of 24 months.",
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
    "Signup-to-activation drop-off is 43.7% -onboarding flow needs improvement. Consider adding guided setup wizard.",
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
      { name: "LinkedIn organic posts", description: "3x/week thought leadership -already generating 40% of inbound" },
      { name: "Email nurture drips", description: "Automated sequences for trial users, 22% conversion rate" },
    ],
    tr: [
      { name: "Podcast launch", description: "Weekly B2B GTM podcast -high authority building, 6-month ramp" },
      { name: "Partner ecosystem", description: "Co-sell with HubSpot/Salesforce partners, complex but high LTV" },
    ],
    bl: [
      { name: "Print advertising", description: "Low ROI for SaaS, expensive CPM, hard to track" },
      { name: "Trade show booths", description: "$15K+ per event, inconsistent lead quality" },
    ],
    br: [
      { name: "Google Ads", description: "Running but CPA is $180 -needs landing page optimization" },
      { name: "Cold outbound", description: "2% reply rate, improve targeting and personalization" },
    ],
  },
  insights: [
    "LinkedIn organic and email nurture are your highest-ROI channels right now -double down on content velocity.",
    "Google Ads CPA of $180 is 2x target. A/B test landing pages before increasing spend.",
    "Podcast is a 6-month play but compounds -start now for Q4 pipeline impact.",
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
        { label: "Competitive battle cards up to date", status: "warning" as const, detail: "Last updated 45 days ago -Lindy.ai launched new features since" },
        { label: "Pricing page reflects current packaging", status: "fail" as const, detail: "Enterprise tier still shows old feature set" },
      ],
    },
    {
      name: "Sales Infrastructure",
      items: [
        { label: "CRM pipeline stages match buyer journey", status: "pass" as const },
        { label: "Lead scoring model active and calibrated", status: "pass" as const, detail: "MQL threshold set at 65, validated against last 200 conversions" },
        { label: "Sales playbook documented for each ICP", status: "warning" as const, detail: "Only 2 of 3 ICPs have playbooks -mid-market segment missing" },
        { label: "Demo environment stable and up to date", status: "pass" as const },
      ],
    },
    {
      name: "Content & Demand Gen",
      items: [
        { label: "Blog publishing cadence ≥ 2x/week", status: "fail" as const, detail: "Currently averaging 0.8 posts/week -content team understaffed" },
        { label: "Email sequences for each funnel stage", status: "pass" as const },
        { label: "Case studies for top 2 verticals", status: "warning" as const, detail: "Have SaaS case study, missing fintech vertical" },
        { label: "SEO keyword strategy documented", status: "pass" as const, detail: "Targeting 45 keywords, ranking page 1 for 12" },
      ],
    },
  ],
  insights: [
    "Overall readiness is 67% -the pricing page and blog cadence are the two critical blockers to fix this week.",
    "Sales infrastructure is the strongest area (75%). Positioning needs the competitive battle cards refreshed.",
    "Missing mid-market playbook is a risk -this segment represents 35% of pipeline.",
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
        edge_label: "Yes -ICP match confirmed",
        node: {
          id: "q2",
          label: "Has the lead shown buying intent?",
          description: "Signals: pricing page visit, demo request, G2 comparison, or content download",
          type: "question" as const,
          children: [
            {
              edge_label: "Yes -high intent signals",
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
                      label: "SQL -Add to pipeline with deal score",
                      description: "Expected close rate: 35%. Average deal size: $18K ARR.",
                      type: "outcome" as const,
                    },
                  },
                ],
              },
            },
            {
              edge_label: "No -low/no intent",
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
                      label: "MQL -Re-evaluate after engagement scoring",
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
        edge_label: "No -outside ICP",
        node: {
          id: "a3",
          label: "Tag as non-ICP, add to general newsletter",
          description: "Don't discard -12% of non-ICP leads convert through referrals",
          type: "action" as const,
          children: [
            {
              edge_label: "Result",
              node: {
                id: "o3",
                label: "Passive -Monitor for ICP changes",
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
    "High-intent ICP leads have a 35% close rate -the 4-hour SLA is critical, response time drops close rate 10% per hour after that.",
    "12% of non-ICP leads convert via referrals -don't burn this bridge with aggressive disqualification.",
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
    { text: "No SOC2 Type II yet", detail: "Type I complete, Type II audit in progress -blocks some enterprise deals" },
  ],
  opportunities: [
    { text: "AI agent market growing 340% YoY", detail: "Gartner predicts $12B market by 2028" },
    { text: "Competitor gaps in mid-market", detail: "Zapier too simple, Relevance too complex -sweet spot is underserved" },
    { text: "Platform ecosystem play", detail: "Agent marketplace could create network effects and lock-in" },
    { text: "Channel partnerships", detail: "HubSpot and Salesforce ecosystems have no strong AI agent partner yet" },
  ],
  threats: [
    { text: "Big tech entering space", detail: "Microsoft Copilot, Google Duet expanding to agent workflows" },
    { text: "Funding environment tightening", detail: "Series B valuations compressed 30% -need to hit profitability milestones" },
    { text: "Customer AI fatigue", detail: "Buyers overwhelmed by AI tool proliferation, harder to differentiate" },
  ],
  insights: [
    "The mid-market gap is the #1 opportunity -position as 'Zapier intelligence, enterprise power, startup speed'.",
    "SOC2 Type II is the most urgent weakness -it's blocking 4 enterprise deals worth $280K ARR.",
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
    "Product (91) and Sales Process (82) are standout strengths -well above industry average of 72 and 60 respectively.",
    "Partnerships (35) is the biggest gap and below industry average (50). Channel strategy needs immediate attention.",
    "Content (55) is below industry average (70) -the blog cadence issue is dragging this down significantly.",
  ],
};


// ─── NEW COMPONENT DATA ─────────────────────────────────────

const carouselData = {
  title: "5 Rules of Clean Design",
  slides: [
    { id: "s1", heading: "5 Rules of Clean Design", body: "A visual guide to creating designs that breathe, communicate, and convert.", layout: "title" as const, footnote: "Swipe to learn" },
    { id: "s2", heading: "1. Whitespace Is Not Wasted Space", layout: "do_dont" as const, items: [{ label: "Use at least 40px padding between sections", type: "do" as const }, { label: "Cram every pixel with content", type: "dont" as const }] },
    { id: "s3", heading: "2. Limit Your Typefaces", body: "Stick to 2 fonts maximum -one for headings, one for body.", layout: "do_dont" as const, items: [{ label: "Pair a bold sans-serif heading with a clean body font", type: "do" as const }, { label: 'Use 5 different fonts to "add variety"', type: "dont" as const }] },
    { id: "s4", heading: "3. Use Color with Purpose", layout: "list" as const, items: [{ label: "1 primary color for CTAs and key actions" }, { label: "1-2 secondary colors for accents" }, { label: "Neutral palette for text and backgrounds" }, { label: "Semantic colors for feedback (success, error, warning)" }] },
    { id: "s5", heading: '"Good design is as little design as possible."', body: "- Dieter Rams", layout: "quote" as const },
    { id: "s6", heading: "Start Applying These Rules Today", body: "Pick one rule, apply it to your next project, and see the difference.\n\nFollow for more design tips.", layout: "cta" as const },
  ],
  style: "light" as const,
  branding: { name: "Ultron Design", handle: "@ultronhq" },
  insights: ["Carousels get 3x more engagement than static posts on LinkedIn", "Keep each slide to one core idea for maximum retention"],
};

const tractionData = {
  title: "3 Stages to €1M ARR -Traction Dashboard",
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
    "Currently in Stage 2 (Focus Mode) at €320K ARR -on track to reach €1M ARR by Q4 2026",
    "At 18% MoM growth, the math works: €320K >€1M ARR in ~7 months",
    "Key risk: premature expansion into new ICPs before the core playbook is proven",
  ],
};

const hookCardsData = {
  title: "Hook Formulas for Sales Content",
  cards: [
    { id: "h1", category: "Curiosity Gap", hook: "I discovered something about [topic] that nobody talks about.", example: 'I discovered something about hiring that nobody talks about. The best candidates never apply.', platform: "linkedin", color: "#3b82f6" },
    { id: "h2", category: "Contrarian Take", hook: "Unpopular opinion: Everything you know about [topic] is wrong.", example: "Unpopular opinion: Multitasking isn't killing your productivity -context-switching without systems is.", platform: "twitter", color: "#ec4899" },
    { id: "h3", category: "Stat Opener", hook: "[Number]% of [group] fail at [topic]. Here's what the other [remaining]% do differently.", example: "92% of New Year's resolutions fail by February. Here's what the 8% do differently.", platform: "linkedin", color: "#22c55e" },
    { id: "h4", category: "Story Hook", hook: "[Time] ago, I [starting point]. Today, I [result]. Here's the full story:", example: "18 months ago, I was burning out at 80-hour weeks. Today, I work 35 hours and earn 3x more.", platform: "linkedin", color: "#f59e0b" },
    { id: "h5", category: "Bold Claim", hook: "[Topic] is a solved problem. Most people just overcomplicate it.", example: "Content creation is a solved problem. Here's the 30-minute system I use for a week of content.", platform: "twitter", color: "#DA4E24" },
    { id: "h6", category: "How-To", hook: "How to [achieve outcome] (even if [common objection]):", example: "How to build a personal brand on LinkedIn (even if you have zero followers).", platform: "linkedin", color: "#a855f7" },
  ],
  insights: ["The first line determines 80% of engagement", "Curiosity Gap and Story Hooks perform best on LinkedIn"],
};

const capTableData = {
  title: "Capitalization Table -Post Series A",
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
    { shareholder: "ESOP", shareClass: "Options (Common)", shares: 1000000, ownership: 10.0, invested: "-", valuation: "$2,500,000" },
  ],
  totals: { shareholder: "Total", shareClass: "-", shares: 10000000, ownership: 100.0, invested: "$7,050,000", valuation: "$25,000,000" },
  insights: ["Founders retain 55% combined post-Series A", "ESOP at 10% -plan to expand to 15% before Series B"],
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
  title: "Positioning Canvas -Ultron",
  anchors: [
    { dimension: "Target Audience", your_product: "Mid-market B2B SaaS (50-500 employees)", competitors: { "Zapier": "SMB and prosumers (1-50 employees)", "Relevance AI": "Enterprise (1000+ employees)" } },
    { dimension: "Key Differentiator", your_product: "AI-powered automation with human-in-the-loop control", competitors: { "Zapier": "Breadth of integrations (7000+ apps)", "Relevance AI": "Enterprise-grade multi-step chains" } },
    { dimension: "Buying Process", your_product: "2-4 week evaluation, champion + VP approval", competitors: { "Zapier": "Same-day sign-up, credit card", "Relevance AI": "3-6 month procurement with legal" } },
    { dimension: "Channel Alignment", your_product: "Product-led growth + outbound sales hybrid", competitors: { "Zapier": "Pure PLG, self-serve only", "Relevance AI": "Enterprise field sales" } },
    { dimension: "Budget Sensitivity", your_product: "Value-oriented -transparent pricing, quick ROI", competitors: { "Zapier": "Freemium-led, low willingness to pay", "Relevance AI": "Premium pricing, long procurement" } },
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
  insights: ["Focus on NRR above all else -it compounds", "Track leading indicators (activation, engagement) not just lagging ones"],
};

// ─── POSITIONING PLAYBOOK ────────────────────────────────────

const positioningAnchorComparison = {
  title: "Primary Positioning Anchors -Full Comparison",
  columns: [
    { key: "dimension", label: "Dimension", type: "text" as const },
    { key: "activity", label: "Activity Positioning", type: "text" as const },
    { key: "useCase", label: "Use Case Positioning", type: "text" as const },
    { key: "category", label: "Product Category Positioning", type: "text" as const },
    { key: "competitive", label: "Competitive Alternative Positioning", type: "text" as const },
  ],
  rows: [
    { dimension: "How you describe the product", activity: '"We help you do X"', useCase: '"We help you do X without Y"', category: '"We are a X"', competitive: '"We\'re a [Leader]-alternative" / "We replace X"' },
    { dimension: "Buyer awareness", activity: "Low", useCase: "Medium", category: "High", competitive: "High" },
    { dimension: "Market maturity", activity: "Pre-market", useCase: "Emerging", category: "Established", competitive: "Mature (clear market leader exists)" },
    { dimension: "Dominant alternative (status quo)", activity: "Manual workflows", useCase: "Broken workflows and tool stacks", category: "Direct competitors", competitive: "Named market leader (dominant vendor)" },
    { dimension: "Buying comparison", activity: "Doing nothing", useCase: "Alternative workflows", category: "Other vendors", competitive: "Leader comparison" },
    { dimension: "Budget ownership", activity: "No clear budget", useCase: "Emerging", category: "Clear budget line item", competitive: "Budget already allocated" },
    { dimension: "Search demand", activity: "None / very low", useCase: "Problem / workflow-based", category: "Category-based", competitive: "Competitor-based" },
    { dimension: "G2 / Capterra category", activity: "Does not exist", useCase: "Fragmented", category: "Clearly defined", competitive: "Clearly defined" },
    { dimension: "Messaging focus", activity: "Name the activity + expose the pain", useCase: "Job-to-be-done + friction removed", category: "Differentiation within category", competitive: '"Why us vs X"' },
    { dimension: "Social proof type", activity: "Before >After transformation", useCase: "Workflow Power + Outcome Proof", category: "Comparative Proof", competitive: "Switch & Upgrade Proof" },
    { dimension: "Main GTM goal", activity: "Create awareness", useCase: "Own the use case", category: "Win comparisons", competitive: "Steal demand from the leader" },
    { dimension: "Clarity test", activity: '"This is work we do."', useCase: '"This is work we want to do better."', category: '"This is the type of software we need."', competitive: '"We currently use X."' },
  ],
  highlights: [
    { row: 0, color: "#DA4E24" },
    { row: 2, color: "#3b82f6" },
    { row: 10, color: "#22c55e" },
  ],
  insights: [
    "Choose your anchor based on how buyers think today, not how you want them to think.",
    "Market maturity determines which anchor fits. Activity >Use Case >Category >Competitive is the natural progression.",
    "You can use different anchors in different channels: Activity in thought leadership, Use Case on website, Category on comparison pages.",
  ],
  recommendations: [
    "Start by answering: when buyers look for a solution, do they Google a category, describe a problem, or not search at all?",
    "If no clear budget exists for your solution, you are likely in Activity or Use Case territory.",
    "If buyers compare you to a well-known leader, lean into Competitive Alternative positioning.",
  ],
};

const positioningExamplesTable = {
  title: "The 4 Types of Positioning -Real Examples",
  columns: [
    { key: "product", label: "Product", type: "text" as const },
    { key: "activity", label: "Activity", type: "text" as const },
    { key: "useCase", label: "Use Case", type: "text" as const },
    { key: "category", label: "Product Category", type: "text" as const },
    { key: "competitive", label: "Competitive Alternative", type: "text" as const },
  ],
  rows: [
    { product: "CRM", activity: "Track all your customer infos in one database", useCase: "Manage your prospects", category: "CRM software", competitive: "HubSpot alternative" },
    { product: "Scheduling", activity: "Sending emails back and forth to find a time", useCase: "Schedule meetings with prospects", category: "Scheduling software", competitive: "Calendly alternative" },
    { product: "Digital Adoption", activity: "Explaining features manually via calls, PDFs, or Loom videos", useCase: "Guide users through product onboarding", category: "Digital Adoption Platform", competitive: "WalkMe alternative" },
    { product: "Product Analytics", activity: "Exporting raw event data and manually building reports", useCase: "Understand how users behave inside your product", category: "Product Analytics Software", competitive: "Mixpanel alternative" },
    { product: "Presentation", activity: "Designing slides manually in static documents", useCase: "Create structured pitch decks for stakeholders", category: "Presentation Software", competitive: "PowerPoint alternative" },
  ],
  highlights: [
    { row: 0, color: "#3b82f6" },
    { row: 1, color: "#22c55e" },
    { row: 2, color: "#a855f7" },
    { row: 3, color: "#f59e0b" },
    { row: 4, color: "#ec4899" },
  ],
  insights: [
    "The same product can be positioned four completely different ways depending on market maturity and buyer awareness.",
    "Activity positioning works when buyers don't even know a category exists -you name the pain.",
    "Competitive Alternative only works when the leader is well-known and you have a clear wedge.",
  ],
};

const positioningDecisionTreeData = {
  title: "How to Choose Your Primary Positioning Anchor",
  root: {
    id: "q0",
    label: "Is there a dominant, well-known market leader?",
    description: "Almost every buyer knows them, owns most category mindshare, is the default comparison point",
    type: "question" as const,
    children: [
      {
        edge_label: "Yes -dominant leader exists + you have a clear wedge",
        node: {
          id: "o_competitive",
          label: "Competitive Alternative Positioning",
          description: "\"We're a [Leader]-alternative\" / \"We replace X\". Position directly against the leader with your unique wedge.",
          type: "outcome" as const,
        },
      },
      {
        edge_label: "No -or no clear wedge against the leader",
        node: {
          id: "q1",
          label: "Do buyers Google a specific software category?",
          description: "Do they compare vendors on G2/Capterra? Ask for demos of multiple vendors in the same category?",
          type: "question" as const,
          children: [
            {
              edge_label: "Yes -buyers think in category terms",
              node: {
                id: "o_category",
                label: "Product Category Positioning",
                description: "\"We are a X\". Buyers already have a mental model. Differentiate within the recognized category.",
                type: "outcome" as const,
              },
            },
            {
              edge_label: "No -buyers don't search by category",
              node: {
                id: "q2",
                label: "Can buyers clearly describe what they want to achieve?",
                description: "They articulate the job-to-be-done but don't know what type of software solves it. Example: \"We need to schedule interviews faster.\"",
                type: "question" as const,
                children: [
                  {
                    edge_label: "Yes -they articulate the job, not the category",
                    node: {
                      id: "o_usecase",
                      label: "Use Case Positioning",
                      description: "\"We help you do X without Y\". Own the job-to-be-done and remove the friction from their current workflow.",
                      type: "outcome" as const,
                    },
                  },
                  {
                    edge_label: "No -they can't even articulate the problem clearly",
                    node: {
                      id: "q3",
                      label: "Is the dominant solution still manual?",
                      description: "Do most potential customers say: \"We just use spreadsheets\", \"We handle this in Slack/email\", \"We don't have a tool for this\"?",
                      type: "question" as const,
                      children: [
                        {
                          edge_label: "Yes -mostly manual workflows",
                          node: {
                            id: "o_activity",
                            label: "Activity Positioning",
                            description: "\"We help you do X\". Name the manual activity, expose the pain, show the before >after transformation.",
                            type: "outcome" as const,
                          },
                        },
                        {
                          edge_label: "No -not manual either",
                          node: {
                            id: "o_reevaluate",
                            label: "Re-evaluate your market understanding",
                            description: "If buyers don't search by category, can't articulate the job, and aren't doing it manually -revisit your ICP and problem definition.",
                            type: "action" as const,
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    ],
  },
  insights: [
    "Answer these questions top to bottom. No strategy debates -just yes or no.",
    "Choose based on how buyers think today, not how you want them to think.",
    "Your positioning can mature over time: Activity >Use Case >Category >Alternative. But it doesn't have to be linear.",
    "You can deliberately stay in Use Case positioning even when a category exists, if the category is crowded or expensive to compete in.",
  ],
};

const secondaryAnglesData = {
  title: "Secondary Positioning Angles -Differentiation Inside Your Anchor",
  cards: [
    {
      id: "niche",
      category: "Niche Down",
      hook: "Focus on a specific ICP",
      body: "Narrow your target to a specific segment within the broader market. Makes your product feel purpose-built for them.",
      example: "\"We help B2B SaaS founders manage their prospects\" -CRM positioned as Use Case + Niche",
      platform: "ICP-focused",
      color: "#3b82f6",
    },
    {
      id: "lowcost",
      category: "Low-Cost Player",
      hook: "Compete on affordability",
      body: "Position as the budget-friendly alternative. Works when incumbents are overpriced for your target segment.",
      example: "\"A HubSpot alternative without enterprise pricing\" -CRM as Competitive Alternative + Low-Cost",
      platform: "Price-focused",
      color: "#22c55e",
    },
    {
      id: "premium",
      category: "Premium Player",
      hook: "Compete on performance and depth",
      body: "Position as the best-in-class option. Justify higher price with superior quality, support, or capabilities.",
      example: "\"The most reliable scheduling software for recruiting teams\" -Scheduling as Category + Premium",
      platform: "Quality-focused",
      color: "#a855f7",
    },
    {
      id: "unique",
      category: "Unique Attribute",
      hook: "Compete on a specific feature or fact only true for you",
      body: "Something structurally different about your product that competitors cannot easily replicate.",
      example: "\"Manage your prospects with native WhatsApp integration\" -CRM as Use Case + Unique Attribute",
      platform: "Feature-focused",
      color: "#f59e0b",
    },
    {
      id: "lite",
      category: "Lite Version",
      hook: "Similar alternative to complex tools",
      body: "Position as the simpler version of an established product. Remove complexity, keep the core value.",
      example: "\"A no-code way to guide users through onboarding\" -Digital Adoption as Use Case + Lite",
      platform: "Simplicity-focused",
      color: "#ec4899",
    },
  ],
  insights: [
    "Choose max 2 secondary angles. More than 2 dilutes your positioning.",
    "The secondary angle does not classify your product -it differentiates you inside the chosen anchor.",
    "Niche + Unique Attribute is the most defensible combination for early-stage startups.",
  ],
};

const combinedPositioningExamples = {
  title: "Combined Positioning -Primary + Secondary = Clear Statement",
  columns: [
    { key: "market", label: "Market", type: "text" as const },
    { key: "primary", label: "Primary Anchor", type: "text" as const },
    { key: "secondary", label: "Secondary Angle", type: "text" as const },
    { key: "positioning", label: "Positioning Example", type: "text" as const },
  ],
  rows: [
    { market: "CRM", primary: "Use Case", secondary: "Niche", positioning: "We help B2B SaaS founders manage their prospects." },
    { market: "CRM", primary: "Product Category", secondary: "Lite", positioning: "A lightweight CRM built for startups." },
    { market: "CRM", primary: "Competitive Alternative", secondary: "Low-Cost", positioning: "A HubSpot alternative without enterprise pricing." },
    { market: "Scheduling", primary: "Use Case", secondary: "Unique Attribute", positioning: "Schedule meetings with candidates with native ATS integration." },
    { market: "Scheduling", primary: "Competitive Alternative", secondary: "Niche", positioning: "A Calendly alternative built for recruiters." },
    { market: "Digital Adoption", primary: "Use Case", secondary: "Lite", positioning: "A no-code way to guide users through onboarding." },
    { market: "Digital Adoption", primary: "Competitive Alternative", secondary: "Lite", positioning: "A simpler WalkMe alternative for SaaS companies." },
    { market: "Product Analytics", primary: "Competitive Alternative", secondary: "Lite", positioning: "A lightweight Mixpanel alternative." },
    { market: "Product Analytics", primary: "Use Case", secondary: "Unique Attribute", positioning: "Understand user behavior with AI-powered insights." },
    { market: "Presentation", primary: "Product Category", secondary: "Premium", positioning: "Presentation software with white-glove support for board decks." },
    { market: "Presentation", primary: "Use Case", secondary: "Niche", positioning: "Create investor-ready pitch decks for startups." },
    { market: "Presentation", primary: "Competitive Alternative", secondary: "Unique Attribute", positioning: "A PowerPoint alternative with AI-powered slide generation." },
  ],
  highlights: [
    { row: 0, color: "#3b82f6" },
    { row: 3, color: "#22c55e" },
    { row: 5, color: "#a855f7" },
    { row: 7, color: "#f59e0b" },
    { row: 9, color: "#ec4899" },
  ],
  insights: [
    "The best positioning statements combine a clear primary anchor with 1-2 secondary angles.",
    "Notice how the same market (CRM, Scheduling) can have completely different positioning depending on anchor + angle.",
    "Your positioning statement should be immediately clear to your ICP -if they need to think, it's too vague.",
  ],
};

const positioningStatementTemplates = {
  title: "One-Sentence Positioning Statement Templates",
  cards: [
    {
      id: "activity_tpl",
      category: "01 -Activity Positioning",
      hook: "Template",
      body: "We help [ICP] [manual activity they currently do] so they can [outcome].",
      example: "We help B2B SaaS founders track all their customer information in one place so they never lose deal context.",
      color: "#3b82f6",
    },
    {
      id: "usecase_tpl",
      category: "02 -Use Case Positioning",
      hook: "Template",
      body: "We help [ICP] [clear job-to-be-done] without [limitations of the status quo]. Optional: Using [unique differentiator].",
      example: "We help B2B SaaS founders manage their prospects without juggling spreadsheets and scattered notes.",
      color: "#22c55e",
    },
    {
      id: "category_tpl",
      category: "03 -Product Category Positioning",
      hook: "Template",
      body: "We are a [product category] for [specific ICP]. Or: We are a [product category] with [unique differentiator].",
      example: "We are a CRM software for early-stage SaaS founders. We are a lightweight CRM built for startups.",
      color: "#a855f7",
    },
    {
      id: "competitive_tpl",
      category: "04 -Competitive Alternative Positioning",
      hook: "Template",
      body: "We are a [product category] alternative to [leader] built for [ICP] with [unique differentiator]. Or: We are the [clear improvement adjective] alternative to [leader] for [ICP] who want [clear outcome or advantage].",
      example: "We are the lightweight alternative to HubSpot for early-stage SaaS founders who want to manage their pipeline without enterprise complexity.",
      color: "#f59e0b",
    },
  ],
  insights: [
    "Pick the template that matches your primary anchor. Fill in the blanks with your specific ICP, differentiator, and outcome.",
    "Test your one-liner on 5 people from your ICP. If they immediately understand what you do, it's working.",
  ],
};

const positioningWorksheetChecklist = {
  title: "Positioning Worksheet -Build Your Statement",
  sections: [
    {
      heading: "1. Understand the Market",
      items: [
        { label: "Target ICP defined -who is facing the challenge your product solves?", status: "pending" as const, detail: "Be specific: role, company size, industry, stage" },
        { label: "Use case (job-to-be-done) articulated -what do they want to achieve?", status: "pending" as const, detail: "One sentence describing the desired outcome" },
        { label: "Core problem identified -why is this difficult today?", status: "pending" as const, detail: "The strategic or operational pain, regardless of solution" },
        { label: "Alternative solutions mapped -what kinds of alternatives exist?", status: "pending" as const, detail: "Build clusters: manual processes, point tools, platforms, competitors" },
        { label: "Dominant current solution identified -what do they actually use today?", status: "pending" as const, detail: "The status quo you are replacing" },
        { label: "3 key limitations of status quo documented", status: "pending" as const, detail: "Why doesn't their current approach solve the problem properly?" },
      ],
    },
    {
      heading: "2. Your Position in the Market",
      items: [
        { label: "Primary anchor chosen (Activity / Use Case / Category / Competitive Alternative)", status: "pending" as const, detail: "Use the decision tree: how do buyers think today?" },
        { label: "Secondary angle(s) selected (max 2: Niche / Low-Cost / Premium / Unique Attribute / Lite)", status: "pending" as const, detail: "What makes you meaningfully different inside your anchor?" },
        { label: "Competitive differentiator stated: \"Unlike [status quo], we [differentiator]\"", status: "pending" as const, detail: "The structural difference between you and the dominant alternative" },
      ],
    },
    {
      heading: "3. Articulate Your Positioning",
      items: [
        { label: "Strategic positioning statement written (3-5 sentences, internal version)", status: "pending" as const, detail: "Not marketing copy -the internal narrative for why you exist" },
        { label: "One-sentence positioning statement crafted (market-facing)", status: "pending" as const, detail: "Use the template matching your primary anchor" },
        { label: "Tested with 5+ ICP members -do they immediately get it?", status: "pending" as const, detail: "If they need explanation, the positioning is too vague or wrong level of specificity" },
      ],
    },
  ],
  insights: [
    "Complete sections 1 and 2 before writing any positioning statement. The inputs determine the output.",
    "The most common mistake is choosing too vague a level of specificity. 'Business software' is too vague. 'Outbound Sales CRM software' is too specific. 'CRM software' is right.",
    "Positioning is not a tagline exercise -it's a strategic decision that shapes your entire GTM.",
  ],
};

// ─── MESSAGING FRAMEWORK SIMULATOR (Calendly Example) ───────

const messagingMarketData = {
  title: "SaaS Messaging Framework -Step 1: The Market",
  subtitle: "Context setting: What's happening in the market and why does the problem occur?",
  sections: [
    {
      heading: "Market Insight",
      type: "stat" as const,
      items: [
        { label: "The Shift", value: "Remote & hybrid hiring", detail: "Companies hiring across time zones need to coordinate interviews with candidates they've never met in person.", highlight: true },
        { label: "The Scale", value: "15+ interviews/week", detail: "Fast-scaling tech companies run 15-30 screening calls per week per recruiter, all requiring scheduling coordination.", icon: "trending-up" },
        { label: "The Friction", value: "6x emails per meeting", detail: "On average, it takes 6 email back-and-forths to find an appropriate time slot that fits both schedules.", icon: "zap" },
      ],
    },
    {
      heading: "The Problem Chain",
      type: "flow" as const,
      items: [
        { label: "Market Insight", value: "Companies are hiring faster than ever, across multiple time zones, relying on email and LinkedIn outreach to recruit talent.", detail: "This is the context -the market reality." },
        { label: "The Problem", value: "Scheduling first interviews with candidates is an annoying, time-consuming, and inefficient task.", detail: "Recruiters face this issue ~15x per week." },
        { label: "Negative Consequence", value: "Takes 30min per slot >Less time for sourcing >Fewer candidates in pipeline >Slower hiring >Higher costs", detail: "The problem cascades through the entire hiring funnel." },
      ],
    },
  ],
  source: "Calendly Example -SaaS Messaging Framework",
  insights: [
    "Always start messaging with the MARKET, not your product. Context setting creates urgency.",
    "The problem chain shows why inaction has a cost -it's not just annoying, it impacts business metrics.",
    "Your market insight should be something your ICP already knows and feels -it builds immediate credibility.",
  ],
};

const messagingICPStoryData = {
  title: "SaaS Messaging Framework -Step 2: ICP & Sales Story",
  subtitle: "Who's facing this problem? Map their full journey from persona to dream state.",
  sections: [
    {
      heading: "Persona & Context",
      type: "list" as const,
      items: [
        { label: "Persona", value: "Recruiter & Talent Acquisition", detail: "The person doing the scheduling work daily", highlight: true },
        { label: "Company Types", value: "Fast-scaling tech companies", detail: "With x+ recruiting calls per month" },
        { label: "Context", value: "Hiring 10 new positions every quarter", detail: "Relying on LinkedIn and email outreach to recruit talent" },
        { label: "Jobs to be Done", value: "Search profiles, send 25+ cold outreach/day, screen candidates", detail: "Core daily activities that require scheduling" },
        { label: "Responsibility", value: "Hire new team members as fast as possible", detail: "Speed-to-hire is their primary KPI" },
      ],
    },
    {
      heading: "Status Quo >Problem >Dream State",
      type: "flow" as const,
      items: [
        { label: "Primary Current Solution", value: "Using email and LinkedIn messages to book first calls with candidates", detail: "On average 6x emails back and forth. Once confirmed, manually tracked in ATS with a calendar invite." },
        { label: "Problems & Pain", value: "30 min per slot, less time for sourcing, fewer candidates in pipeline", detail: "Decreased profit, costs of hiring increase, takes longer to fill the role" },
        { label: "Dream State", value: "Smooth recruitment process with full pipeline of candidates", detail: "Scheduled meetings and all relevant data tracked in the ATS software automatically" },
      ],
    },
  ],
  source: "Calendly Example -Recruiter ICP",
  insights: [
    "If you target multiple personas (VP Sales + Head of CS), create separate messaging frameworks for each.",
    "The gap between Status Quo and Dream State is your product's opportunity space.",
    "Good messaging maps the full story: Persona >Context >Current Solution >Pain >Dream State.",
  ],
};

const messagingAlternativesData = {
  title: "SaaS Messaging Framework -Step 3: Competitive Alternatives",
  columns: [
    { key: "cluster", label: "Alternative Cluster", type: "text" as const },
    { key: "description", label: "What They Do", type: "text" as const },
    { key: "pros", label: "Acknowledge the Pros", type: "text" as const },
    { key: "limitations", label: "Limitations (The Gap)", type: "text" as const },
  ],
  rows: [
    {
      cluster: "Other Scheduling Tools",
      description: "Direct competitors like Doodle, SavvyCal, Cal.com that automate meeting booking",
      pros: "Can still book meetings without email back and forth",
      limitations: "No ATS integration -scheduling data stays siloed from recruiting workflow",
    },
    {
      cluster: "Scheduling via Phone",
      description: "Calling candidates directly to find a time slot",
      pros: "Find appropriate time slots for a first meeting quickly",
      limitations: "No async work possible. Not scalable. Not modern. Interrupts both parties.",
    },
    {
      cluster: "Email + Forms",
      description: "Asking candidates for available dates via email threads or Google Forms",
      pros: "Can ask candidates to share relevant information before the meeting",
      limitations: "Still requires internal coordination. No shared calendars. High back-and-forth friction.",
    },
  ],
  highlights: [
    { row: 0, color: "#3b82f6" },
    { row: 1, color: "#f59e0b" },
    { row: 2, color: "#ec4899" },
  ],
  insights: [
    "Build CLUSTERS of alternatives, not just direct competitors. Include manual processes and workarounds.",
    "Always acknowledge the pros -buyers know alternatives have strengths. Ignoring them kills credibility.",
    "The limitation column is your competitive edge. Each gap is a capability your product should fill.",
    "Bonus: Build detailed battle cards for each individual direct competitor (separate from this framework).",
  ],
  recommendations: [
    "Step 1: List all alternatives (including doing nothing).",
    "Step 2: Group into clusters by type.",
    "Step 3: For each cluster, identify the specific limitation your product overcomes.",
  ],
};

const messagingProductData = {
  title: "SaaS Messaging Framework -Step 4: Your Product",
  columns: [
    { key: "capability", label: "Capability", type: "text" as const },
    { key: "description", label: "What the ICP can now do", type: "text" as const },
    { key: "features", label: "Powered by (Top Features)", type: "text" as const },
  ],
  rows: [
    {
      capability: "Share availability with others",
      description: "Candidates can see available time slots and self-book without any back-and-forth",
      features: "Shareable calendar link, Pop-up widget, In-line website embed",
    },
    {
      capability: "Schedule group meetings",
      description: "Coordinate meetings with multiple colleagues and candidates in one step",
      features: "Round Robin scheduling, Routing rules, Team availability view",
    },
    {
      capability: "Collect candidate data seamlessly",
      description: "Gather relevant information and store it directly in the ATS -no copy-paste",
      features: "Custom forms, ATS integration (Greenhouse, Lever, etc.), Auto-sync",
    },
  ],
  highlights: [
    { row: 0, color: "#3b82f6" },
    { row: 1, color: "#22c55e" },
    { row: 2, color: "#a855f7" },
  ],
  insights: [
    "Focus on the TOP 3 capabilities -not an exhaustive feature list. Buyers don't care about 50 features.",
    "Structure: Capability (what they can DO) >Features (HOW they do it). Capabilities sell, features prove.",
    "Product category goes at the top: Calendly is a 'Scheduling tool'. This sets the mental model.",
    "Find your top features by asking: Which capabilities would customers LOSE if this feature disappeared?",
  ],
};

const messagingValuePropData = {
  title: "SaaS Messaging Framework -Step 5: Value Proposition",
  subtitle: "Connect product capabilities to customer outcomes. What's in it for them?",
  sections: [
    {
      heading: "Functional Benefits (per capability)",
      type: "comparison" as const,
      items: [
        { label: "Share Availability", value: "Find dates without email back-and-forth", detail: "Reduce time spent on booking meetings. Connect 5x faster with candidates." },
        { label: "Group Scheduling", value: "Zero coordination needed for group meetings", detail: "Reduce time organizing multi-person interviews by 80%." },
        { label: "Collect Data", value: "Relevant candidate info captured automatically", detail: "Less time to store info in ATS (no copy-paste). Better candidate experience." },
      ],
    },
    {
      heading: "Social & Emotional Benefits",
      type: "stat" as const,
      items: [
        { label: "Social Benefit", value: "Be a modern, overperforming recruiting specialist", detail: "Stand out as efficient and tech-savvy in the organization", highlight: true },
        { label: "Emotional Benefit", value: "Reduce the stress of manual scheduling work", detail: "Eliminate the daily frustration of email ping-pong" },
      ],
    },
    {
      heading: "Enabled Value (Why Buy / ROI)",
      type: "stat" as const,
      items: [
        { label: "Screening Calls", value: "+100%", detail: "Increase in initial screening calls booked per week", icon: "trending-up" },
        { label: "Time to Schedule", value: "-60%", detail: "Faster time to schedule candidate interviews", icon: "zap" },
        { label: "Time-to-Interview", value: "-75%", detail: "Decrease in total time-to-interview from first contact", icon: "zap" },
      ],
    },
    {
      heading: "Social Proof",
      type: "quote" as const,
      items: [
        { label: "Scale", value: "20 million users worldwide use Calendly for scheduling.", detail: "Mass adoption = trust signal" },
        { label: "Logos", value: "Airtable, Glassdoor & Agile Search trust Calendly for their Recruiting.", detail: "Named customers in the same ICP vertical" },
      ],
    },
    {
      heading: "Unique Differentiator (Why You)",
      type: "list" as const,
      items: [
        { label: "The Wedge", value: "Unlike other scheduling tools, Calendly integrates perfectly into your HR workflow", detail: "With 100+ integrations and native ATS connections, making your recruiting experience next-level.", highlight: true },
      ],
    },
    {
      heading: "Cost of Inaction (Why Now)",
      type: "comparison" as const,
      items: [
        { label: "Time Cost", value: "30 min per candidate just scheduling", detail: "Less time sourcing = fewer candidates in pipeline" },
        { label: "Experience Cost", value: "Candidates expect smooth processes", detail: "Bad experience >fewer applications, dropouts, longer time-to-hire" },
      ],
    },
  ],
  source: "Calendly Example -Value Proposition Framework",
  insights: [
    "Benefits are the OPPOSITE of the problems. If the problem is 'slow scheduling', the benefit is 'fast scheduling'.",
    "Separate functional benefits (what improves) from social/emotional (how it feels). Both matter.",
    "Cost of Inaction answers 'Why now?' -it's the pain of NOT switching. This creates urgency.",
    "Social proof + unique differentiator together answer the buyer's final question: 'Why you specifically?'",
  ],
};

const messagingFrameworkCarousel = {
  title: "SaaS Messaging Framework -Complete Simulator",
  slides: [
    {
      id: "mf1",
      heading: "SaaS Messaging Framework",
      body: "Build the foundation for your homepage, sales deck, email sequences, product demos, and all sales & marketing assets.\n\nMessaging is NOT copy. Messaging = what to say. Copy = how to say it.",
      layout: "title" as const,
      footnote: "Swipe to build your framework step by step",
    },
    {
      id: "mf2",
      heading: "The 5 Questions Your Messaging Must Answer",
      layout: "list" as const,
      items: [
        { label: "What's happening? -The market context and status quo" },
        { label: "Why should they care? -What's in it for the customer" },
        { label: "Why now? -The cost of inaction" },
        { label: "Why you? -Your unique POV and differentiator" },
        { label: "Why trust you? -Social proof and results" },
      ],
    },
    {
      id: "mf3",
      heading: "Step 1: The Market",
      body: "Start with the market insight -a specific change or shift creating the problem.\n\nExample: Companies are hiring across time zones. It takes 6 emails to book one interview. Recruiters face this 15x/week.",
      layout: "text" as const,
    },
    {
      id: "mf4",
      heading: "Step 2: Your ICP",
      body: "Map the full persona journey:\n\nPersona >Company Type >Context >Jobs to be Done >Status Quo >Problems >Dream State\n\nIf you target multiple personas, duplicate the entire framework for each.",
      layout: "text" as const,
    },
    {
      id: "mf5",
      heading: "Step 3: Competitive Alternatives",
      layout: "list" as const,
      items: [
        { label: "List all alternatives (including 'do nothing')" },
        { label: "Group into clusters (direct competitors, manual processes, workarounds)" },
        { label: "Acknowledge the pros -buyers know alternatives have strengths" },
        { label: "Identify limitations (the gap) -this is your opening" },
      ],
    },
    {
      id: "mf6",
      heading: "Step 4: Your Product",
      body: "Not a feature dump. Structure it as:\n\nProduct Category (what you are)\n> Top 3 Capabilities (what customers can DO)\n> Top Features (HOW they do it)\n\nCapabilities sell. Features prove.",
      layout: "text" as const,
    },
    {
      id: "mf7",
      heading: "Step 5: Value Proposition",
      layout: "list" as const,
      items: [
        { label: "Functional benefits -what increases or decreases (the opposite of problems)" },
        { label: "Social & emotional benefits -how it makes them feel and look" },
        { label: "Enabled value / ROI -the measurable business impact" },
        { label: "Social proof -logos, numbers, case studies" },
        { label: "Unique differentiator -what's only true for you" },
        { label: "Cost of inaction -why not switching hurts MORE than switching" },
        { label: "Top 3 objections + how to overcome them" },
      ],
    },
    {
      id: "mf8",
      heading: "Bonus: Your POV & Sales Story",
      body: "Combine all elements into your unique narrative:\n\n[Market shift] is causing [problem] for [ICP]. Today they use [status quo] but it has [limitations]. [Your product] enables [capabilities] so they can [dream state]. Unlike [alternatives], we [differentiator]. Companies like [proof] see [results].",
      layout: "text" as const,
    },
    {
      id: "mf9",
      heading: '"Without a messaging framework, you start at zero every time."',
      body: "Every email, landing page, and pitch uses different words. Fix that.",
      layout: "quote" as const,
    },
    {
      id: "mf10",
      heading: "Build Your Messaging Framework Now",
      body: "Use the Messaging Framework template in Ultron.\nTell Ultron about your product and ICP -it builds the full 5-part framework for you.\n\nYour messaging becomes the single source of truth for all sales & marketing.",
      layout: "cta" as const,
    },
  ],
  style: "dark" as const,
  branding: { name: "Ultron Growth", handle: "@ultronhq" },
  insights: [
    "Messaging defines copy. Copy can change by channel, stage, and audience -messaging stays consistent.",
    "Build the framework once, use it everywhere: homepage, sales deck, sequences, onboarding, demos.",
    "The framework follows a customer-centric order: Market >ICP >Alternatives >Product >Value. You only talk about yourself in steps 4-5.",
  ],
};

// ─── OUTBOUND TECH STACK ─────────────────────────────────────

const outboundStackCategories = {
  title: "Outbound GTM Tech Stack -10 Tool Categories",
  columns: [
    { key: "category", label: "Category", type: "text" as const },
    { key: "priority", label: "Priority", type: "text" as const },
    { key: "function", label: "Function", type: "text" as const },
    { key: "tools", label: "Top Tools", type: "text" as const },
  ],
  rows: [
    { category: "Contact Data", priority: "Mandatory", function: "Find contacts matching your ICP", tools: "Apollo.io, LinkedIn Sales Navigator, Evaboot, Clay" },
    { category: "Outreach", priority: "Mandatory", function: "Touch contacts and deliver messaging", tools: "Lemlist, Woodpecker, Smartlead (email) · HeyReach, Expandi (LinkedIn)" },
    { category: "CRM", priority: "Mandatory", function: "Track relationships and pipeline", tools: "Pipedrive, HubSpot, Attio, Breakcold, Folk, Close" },
    { category: "Enrichment", priority: "Nice-to-have", function: "Enrich contacts with phone, email, firmographics", tools: "BetterContact, Prospeo, Fullenrich, Clay" },
    { category: "Scraping", priority: "Nice-to-have", function: "Scrape contact data from LinkedIn, job boards, etc.", tools: "Clay, PhantomBuster, Instant Data Scraper, Bardeen" },
    { category: "VoIP / Cold Calling", priority: "Nice-to-have", function: "Add cold calling to your GTM motion", tools: "Aircall, PhoneBurner, Glencoco" },
    { category: "Notetaker", priority: "Nice-to-have", function: "Record meetings, auto-notes, sync to CRM", tools: "Sybill, Fireflies, Attention, tl;dv" },
    { category: "Web Visitor ID", priority: "Nice-to-have", function: "Identify high-intent website visitors", tools: "RB2B, Leadfeeder, Snitcher" },
    { category: "Trigger Events", priority: "Nice-to-have", function: "Identify best timing for outreach", tools: "Trigify, Ocean.io" },
    { category: "Outreach Infrastructure", priority: "Nice-to-have", function: "Prevent email blocking, avoid spam", tools: "Mailforge, Maildoso" },
  ],
  highlights: [
    { row: 0, color: "#22c55e" },
    { row: 1, color: "#22c55e" },
    { row: 2, color: "#22c55e" },
  ],
  insights: [
    "Start with only the 3 mandatory categories: Contact Data + Outreach + CRM. Everything else comes later.",
    "Avoid overengineering. A simple stack you actually use beats a complex stack you don't.",
    "Many tools overlap (Clay does enrichment + scraping + triggers). Pick one multi-tool or specialize per category.",
  ],
  recommendations: [
    "Phase 1: Contact Data + Outreach + CRM only.",
    "Phase 2: Add Enrichment + Scraping + Triggers for quality.",
    "Phase 3: Add Infrastructure + Web Visitor ID + VoIP for scale.",
  ],
};

const outboundPhases = {
  events: [
    {
      date: "Phase 1",
      title: "Initial Setup -Validate Segments & Messaging",
      description: "Define initial customer profiles. Break ICP into sub-cohorts (by location, title, language). Set up CRM, gather contacts via Sales Navigator + Evaboot, launch multichannel campaigns via Lemlist/LaGrowthMachine. Target: 30% LinkedIn acceptance, 50% email open rate, 10% response rate, 3-5% positive interest.",
      color: "#22c55e",
    },
    {
      date: "Phase 2",
      title: "Quality Enhancement -Enrich & Personalize",
      description: "Build primary ICP from Phase 1 patterns. Add enrichment (BetterContact waterfall), scraping (Instant Data Scraper), and trigger-based timing (Trigify, Ocean.io). Personalize outreach with scraped context: 'I just saw your job listing for XYZ on Indeed...' Focus on data quality over volume.",
      color: "#3b82f6",
    },
    {
      date: "Phase 3",
      title: "Advanced Integration -Scale with Infrastructure",
      description: "Account-level enrichment with Clay. Separate channels: dedicated LinkedIn tools (HeyReach, Expandi) + dedicated email tools (Smartlead, Woodpecker). Add infrastructure (Mailforge/Maildoso for domain rotation + warm-up). Connect tools via Zapier/Make. Implement web visitor tracking (RB2B) and cold calling (PhoneBurner).",
      color: "#a855f7",
    },
  ],
  insights: [
    "Most founders jump to Phase 3 tools immediately. Start with Phase 1 -validate your ICP and messaging first.",
    "Phase 2 is where most outbound becomes profitable. Personalization and timing beat volume every time.",
    "Phase 3 requires infrastructure investment. Without domain rotation and warm-up, mass outreach hits spam.",
  ],
};

const outboundMetrics = {
  title: "Phase 1 -Outbound Target Metrics",
  overallScore: 0,
  metrics: [
    { name: "LinkedIn Acceptance Rate", score: 30, detail: "Target: 30%. Connection requests accepted by prospects on LinkedIn.", status: "warning" as const },
    { name: "Email Open Rate", score: 50, detail: "Target: 50%. Emails opened by recipients. Depends on subject lines and sender reputation.", status: "good" as const },
    { name: "Email Bounce Rate", score: 95, detail: "Target: <5% bounce. Keep list clean with verified emails. High bounce kills domain reputation.", status: "good" as const },
    { name: "Response Rate", score: 10, detail: "Target: 10% across LinkedIn and Email. Replies (positive + negative) to outreach.", status: "warning" as const },
    { name: "Positive Interest Rate", score: 5, detail: "Target: 3-5%. Prospects who express genuine interest or book a meeting.", status: "critical" as const },
  ],
  insights: [
    "If acceptance rate is below 20%, your targeting or profile is off. Fix ICP before scaling volume.",
    "Open rate below 40% means subject lines need work. A/B test 3-5 variations per campaign.",
    "Bounce rate above 5% is a red flag. Verify emails with enrichment tools before sending.",
  ],
};

const outboundDecisionTree = {
  title: "Outbound Tool Selection -What Do You Need?",
  root: {
    id: "start",
    label: "What phase is your outbound at?",
    description: "Choose based on where you are today, not where you want to be.",
    type: "question" as const,
    children: [
      {
        edge_label: "Just starting -no outbound yet",
        node: {
          id: "p1",
          label: "Phase 1: Contact Data + Outreach + CRM",
          description: "Start with Sales Navigator + Evaboot for contacts, Lemlist for multichannel outreach, and Pipedrive/HubSpot for CRM.",
          type: "action" as const,
          children: [
            {
              edge_label: "Getting replies but quality is low",
              node: {
                id: "p2",
                label: "Phase 2: Add Enrichment + Triggers",
                description: "Add BetterContact for data enrichment, Instant Data Scraper for context, Trigify for timing-based outreach.",
                type: "action" as const,
                children: [
                  {
                    edge_label: "Ready to scale volume",
                    node: {
                      id: "p3",
                      label: "Phase 3: Infrastructure + Specialization",
                      description: "Add Mailforge/Maildoso for domain rotation. Separate LinkedIn (HeyReach) and email (Smartlead) tools. Connect via Zapier/Make. Add RB2B for web visitor data.",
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
        edge_label: "Have outbound running but not working",
        node: {
          id: "diag",
          label: "Diagnose: Is it targeting, messaging, or timing?",
          description: "Check metrics: Low open rate = messaging. Low acceptance = targeting. Low interest = value prop or timing.",
          type: "question" as const,
          children: [
            {
              edge_label: "Targeting is off",
              node: {
                id: "fix_target",
                label: "Rebuild ICP segments + use enrichment",
                description: "Go back to Phase 1 ICP definition. Use Ocean.io for lookalike lists. Re-segment by firmographics.",
                type: "action" as const,
              },
            },
            {
              edge_label: "Messaging doesn't resonate",
              node: {
                id: "fix_msg",
                label: "Use scraped context for personalization",
                description: "Add scraping tools (Instant Data Scraper, Bardeen). Reference job postings, funding events, LinkedIn activity in outreach.",
                type: "action" as const,
              },
            },
            {
              edge_label: "Timing is wrong",
              node: {
                id: "fix_timing",
                label: "Add trigger-based outreach",
                description: "Implement Trigify or Ocean.io intent signals. Reach out when they're actively hiring, expanding, or evaluating tools.",
                type: "action" as const,
              },
            },
          ],
        },
      },
    ],
  },
  insights: [
    "Most outbound fails because of targeting, not tools. Fix ICP before adding more software.",
    "The 6 principles: Own the process, avoid overengineering, easy to implement, cost-conscious, user-friendly, measurable.",
    "Start simple. A founder with Sales Navigator + Lemlist + Pipedrive can build a pipeline to €1M ARR.",
  ],
};

const outboundChecklist = {
  title: "Outbound Tech Stack -Setup Checklist",
  sections: [
    {
      heading: "Phase 1: Foundation",
      items: [
        { label: "Define initial customer profile and break into sub-cohorts", status: "pending" as const, detail: "Segment by location, title/role, language, industry. Aim for 10-30+ cohorts to test." },
        { label: "Set up CRM (Pipedrive, HubSpot, Attio, or Close)", status: "pending" as const, detail: "Ensure it integrates with your outreach tool. Track every interaction." },
        { label: "Set up LinkedIn Sales Navigator", status: "pending" as const, detail: "Create saved searches for each ICP cohort. Use Boolean filters." },
        { label: "Export contacts via Evaboot", status: "pending" as const, detail: "Export as many relevant contacts as possible during trial period." },
        { label: "Set up multichannel outreach tool (Lemlist or LaGrowthMachine)", status: "pending" as const, detail: "Connect identity, create campaigns per ICP segment, set up DNS (DKIM/DMARC)." },
        { label: "Launch first campaigns and track metrics", status: "pending" as const, detail: "Target: 30% LinkedIn acceptance, 50% email open, <5% bounce, 10% response, 3-5% interest." },
        { label: "Set up VoIP tool (optional)", status: "pending" as const, detail: "PhoneBurner or Aircall. Use analytics to refine calling strategy." },
        { label: "Set up notetaker (Fireflies or Sybill)", status: "pending" as const, detail: "Record all sales calls. Categorize notes to find common themes." },
      ],
    },
    {
      heading: "Phase 2: Quality",
      items: [
        { label: "Analyze Phase 1 data -identify winning ICP cohorts", status: "pending" as const, detail: "Which segments had highest response and interest rates?" },
        { label: "Add enrichment tool (BetterContact or Prospeo)", status: "pending" as const, detail: "Waterfall enrichment: verify emails, find phone numbers, add firmographics." },
        { label: "Add scraping tool (Instant Data Scraper)", status: "pending" as const, detail: "Scrape job boards, LinkedIn commenters, event attendees for personalized outreach." },
        { label: "Add trigger tool (Trigify or Ocean.io)", status: "pending" as const, detail: "Define triggers: new hires, funding, job postings, tech adoption signals." },
        { label: "Personalize messaging with scraped context", status: "pending" as const, detail: "Reference specific events: 'I saw your job listing for XYZ on Indeed...'" },
      ],
    },
    {
      heading: "Phase 3: Scale",
      items: [
        { label: "Set up Clay for account-level enrichment", status: "pending" as const, detail: "Or hire an agency. Clay is powerful but complex for beginners." },
        { label: "Add outreach infrastructure (Mailforge or Maildoso)", status: "pending" as const, detail: "Domain rotation + email warm-up. Required for mass outreach without hitting spam." },
        { label: "Separate LinkedIn and email tools", status: "pending" as const, detail: "LinkedIn: HeyReach or Expandi. Email: Smartlead or Woodpecker. Better results than multichannel." },
        { label: "Connect tools via Zapier or Make", status: "pending" as const, detail: "Automate lead flow: web visitor >enrichment >outreach >CRM." },
        { label: "Add web visitor tracking (RB2B or Leadfeeder)", status: "pending" as const, detail: "Identify high-intent visitors. Route to outreach immediately." },
      ],
    },
  ],
  insights: [
    "Complete Phase 1 fully before moving to Phase 2. Most founders skip ahead and waste money on tools they don't need yet.",
    "The biggest pitfall is overengineering. A simple stack you use daily beats a complex stack gathering dust.",
    "Be cost-conscious: many tools offer free tiers or trials. Validate before committing to annual plans.",
  ],
};

// ─── ICP ANALYSIS PLAYBOOK ──────────────────────────────────

const icpTimingThresholds = {
  title: "When to Analyze Your First Customers",
  columns: [
    { key: "segment", label: "Segment", type: "text" },
    { key: "acv", label: "ACV", type: "text" },
    { key: "when", label: "When to Analyze", type: "text" },
    { key: "note", label: "Note", type: "text" },
  ],
  rows: [
    { segment: "Enterprise", acv: "€100k+", when: "After ~5 customers", note: "Low sample size -make assumptions, iterate fast" },
    { segment: "Mid-Market", acv: "€25–100k", when: "After ~25 customers", note: "Enough data for initial patterns" },
    { segment: "SMB", acv: "€5–25k", when: "After ~100 customers", note: "Statistically relevant sample" },
    { segment: "Prosumer / Small Biz", acv: "Up to €5k", when: "Minimum 100 customers", note: "High volume needed for signal" },
  ],
  insights: [
    "The more data the better -a sample size of 100+ becomes statistically relevant.",
    "Enterprise deals need fewer customers but deeper qualitative analysis per account.",
    "Don't wait too long: even 5 enterprise customers reveal strong directional patterns.",
  ],
};

const icpWinningIndicators = {
  title: "Winning Indicators -4 Categories",
  sections: [
    {
      heading: "Usage & Product Engagement",
      icon: "activity",
      items: [
        { label: "Frequency of key actions", detail: "Daily/weekly logins, core product activities (emails sent, calls scheduled, data uploaded)" },
        { label: "Depth of feature adoption", detail: "Advanced vs. basic feature usage. Power users signal strong fit." },
        { label: "Integration usage", detail: "API calls, 3rd-party app connections -deeper integration = stickier customer" },
      ],
    },
    {
      heading: "Commercial Health",
      icon: "dollar-sign",
      items: [
        { label: "Win rates", detail: "Which segments convert more easily during sales conversations?" },
        { label: "Sales cycle length", detail: "Who closes faster? Shorter cycle = better fit." },
        { label: "ACV & expansion", detail: "Higher ACVs, upsell/cross-sell potential, net revenue retention (NRR)" },
        { label: "Actual profit", detail: "Revenue minus support costs minus infrastructure costs per segment" },
        { label: "CAC & conversion rates", detail: "Visitor-to-demo, demo-to-close, acquisition cost per segment" },
      ],
    },
    {
      heading: "Strategic Alignment",
      icon: "compass",
      items: [
        { label: "Roadmap fit", detail: "Do they need features you're excited to build?" },
        { label: "Referenceability", detail: "Willingness for case studies, testimonials, co-marketing" },
        { label: "Cultural fit", detail: "Values alignment -some verticals/personas are more pleasant to work with" },
      ],
    },
    {
      heading: "Customer Success",
      icon: "heart",
      items: [
        { label: "NPS scores", detail: "Happy customers are sticky customers. Track per segment." },
        { label: "Support intensity", detail: "Which customers require less hand-holding? Lower tickets = better fit." },
        { label: "Qualitative feedback", detail: "What do founders and sales reps notice? Gut feeling matters." },
      ],
    },
  ],
  insights: [
    "Best-fit customers: high engagement, strong commercial metrics, low support needs, strategic alignment.",
    "If segments have huge differences in support/infra costs, calculate actual profit -revenue alone is misleading.",
    "The magic is blending quantitative data with qualitative intuition while knowing the limitations of each.",
  ],
};

const icpDataCollectionChecklist = {
  title: "ICP Data Collection Checklist",
  sections: [
    {
      heading: "Customer Data Sources",
      items: [
        { label: "Firmographics -industry, employee count, revenue, location", status: "pending" as const, detail: "Export from CRM. Cover 12+ months of customer data." },
        { label: "Technographics -existing tech stack, previous solution", status: "pending" as const, detail: "What tools they use alongside yours. What they replaced." },
        { label: "Product usage data -login frequency, feature adoption", status: "pending" as const, detail: "Export from product analytics (Mixpanel, Amplitude, etc.)" },
        { label: "Sales data -sales cycle, lead source, deal value", status: "pending" as const, detail: "Export from CRM. Include both won and lost deals." },
        { label: "Persona data -champion role, decision-maker role", status: "pending" as const, detail: "Who bought vs. who uses. Titles, departments, seniority." },
        { label: "Support data -tickets, NPS, health score", status: "pending" as const, detail: "Export from help desk (Intercom, Zendesk, etc.)" },
        { label: "Payment data -revenue, billing period, churn", status: "pending" as const, detail: "Export from Stripe, Chargebee, or accounting system." },
      ],
    },
    {
      heading: "Segmentation Analysis",
      items: [
        { label: "First-pass segmentation -group by obvious criteria", status: "pending" as const, detail: "Industry, company size, geography. Create core segment groups." },
        { label: "Deep-dive segmentation -layer advanced filters", status: "pending" as const, detail: "Vertical-specific metrics, use cases, personas, pain points." },
        { label: "Score segments against winning indicators", status: "pending" as const, detail: "1-5 points per category. Use Excel or Google Sheets." },
        { label: "Identify winning patterns across top segments", status: "pending" as const, detail: "Which segments score highest across usage, commercial, strategic, success?" },
      ],
    },
    {
      heading: "Post-ICP GTM Revamp",
      items: [
        { label: "Recalibrate positioning and value proposition", status: "pending" as const, detail: "Adapt messaging for your winning segment specifically." },
        { label: "Revamp GTM assets -website, sales deck, LinkedIn", status: "pending" as const, detail: "Every touchpoint should speak directly to your ICP." },
        { label: "Focus channels and activities on ICP", status: "pending" as const, detail: "Double down where your ICP hangs out. Cut everything else." },
        { label: "Update pricing to align with ICP willingness to pay", status: "pending" as const, detail: "Pricing should match segment ACV expectations." },
      ],
    },
  ],
  insights: [
    "Bonus: run the same exercise for lost deals. Understanding why you lose reveals ICP anti-patterns.",
    "Moving from 'hustle mode' to 'focus mode' is how you reach Product-Market Fit faster.",
    "Focusing on one segment means saying NO to many things. That's the hard part -and the point.",
  ],
};

const icpScoringMatrix = {
  title: "ICP Scoring Matrix -Segment Comparison",
  columns: [
    { key: "segment", label: "Segment", type: "text" },
    { key: "usage", label: "Usage (1-5)", type: "text" },
    { key: "commercial", label: "Commercial (1-5)", type: "text" },
    { key: "strategic", label: "Strategic (1-5)", type: "text" },
    { key: "success", label: "Success (1-5)", type: "text" },
    { key: "total", label: "Total (/20)", type: "text" },
    { key: "verdict", label: "Verdict", type: "text" },
  ],
  rows: [
    { segment: "FinTech SaaS", usage: "5", commercial: "4", strategic: "5", success: "4", total: "18", verdict: "🏆 Best fit" },
    { segment: "E-commerce", usage: "4", commercial: "5", strategic: "3", success: "4", total: "16", verdict: "Strong fit" },
    { segment: "Healthcare", usage: "3", commercial: "3", strategic: "4", success: "2", total: "12", verdict: "Moderate" },
    { segment: "Retail / Brick & Mortar", usage: "2", commercial: "2", strategic: "2", success: "3", total: "9", verdict: "Weak fit" },
    { segment: "Agencies", usage: "4", commercial: "2", strategic: "1", success: "3", total: "10", verdict: "Weak fit" },
    { segment: "Education", usage: "3", commercial: "1", strategic: "2", success: "4", total: "10", verdict: "Weak fit" },
  ],
  insights: [
    "FinTech SaaS scores highest (18/20) -deep product engagement, highest ACVs, strong roadmap alignment.",
    "E-commerce is the #2 segment (16/20) -highest commercial score but lower strategic alignment.",
    "Red flag: if no segment clearly stands out, wait for more data or re-examine your segmentation criteria.",
  ],
};

const icpDeepDiveVariables = {
  title: "Deep-Dive Segmentation -Advanced Variables",
  cards: [
    {
      heading: "Vertical-Specific Metrics",
      body: "Metrics unique to the industry: number of SKUs (e-commerce), transaction volume (payments), leads contacted (sales tools), marketing budget (performance marketing). These reveal which sub-segments are power users.",
    },
    {
      heading: "Use Case Segmentation",
      body: "How they use your product matters more than who they are. Example: Calendly users doing sales scheduling vs. recruiting scheduling have totally different needs and willingness to pay.",
    },
    {
      heading: "User Persona",
      body: "Manager vs. executive vs. individual contributor. Roles and titles matter: marketing people vs. product people use tools differently and have different budgets.",
    },
    {
      heading: "Pain Point Clusters",
      body: "Group customers by the problem they're solving: hiring problems vs. funding challenges, reducing costs vs. growing faster. Different pain points signal different ICP segments.",
    },
    {
      heading: "Previous Solution",
      body: "What they replaced reveals their sophistication: spreadsheet >first tool (easier sell), competitor >switch (harder sell, higher intent). Technographic data is gold for segmentation.",
    },
  ],
  insights: [
    "Every business has different relevant criteria. Mindmap your way to the variables that make a difference.",
    "Surface-level segments (industry, size) often reveal initial patterns but rarely the full picture.",
    "Layer advanced filters on top of first-pass segments to find the hidden gems -your true ICP.",
  ],
};

const icpDiscoveryFlow = {
  title: "ICP Discovery -5-Step Process",
  root: {
    id: "start",
    label: "Do you have 5-100+ customers?",
    description: "Enterprise: ~5. Mid-Market: ~25. SMB/Prosumer: 100+.",
    type: "question" as const,
    children: [
      {
        edge_label: "Yes -ready to analyze",
        node: {
          id: "s1",
          label: "Step 1: Define Winning Indicators",
          description: "Usage intensity, commercial health, strategic alignment, customer success metrics. What does a 'best-fit' customer look like?",
          type: "action" as const,
          children: [
            {
              edge_label: "Indicators defined",
              node: {
                id: "s2",
                label: "Step 2: Collect Customer Data",
                description: "Export 12+ months: firmographics, technographics, product usage, sales data, persona data, support, payment.",
                type: "action" as const,
                children: [
                  {
                    edge_label: "Data collected",
                    node: {
                      id: "s3",
                      label: "Step 3: First-Pass Segmentation",
                      description: "Group by obvious criteria: industry, company size, geography. Create core segment groups.",
                      type: "action" as const,
                      children: [
                        {
                          edge_label: "Segments created",
                          node: {
                            id: "s4",
                            label: "Step 4: Deep-Dive Segmentation",
                            description: "Layer advanced filters: vertical-specific metrics, use cases, personas, pain points. Find hidden gems.",
                            type: "action" as const,
                            children: [
                              {
                                edge_label: "Sub-segments identified",
                                node: {
                                  id: "s5",
                                  label: "Step 5: Pattern Recognition",
                                  description: "Score segments against winning indicators (1-5 per category). Create scoring matrix. Identify winners.",
                                  type: "action" as const,
                                  children: [
                                    {
                                      edge_label: "ICP identified",
                                      node: {
                                        id: "gtm",
                                        label: "Revamp GTM around your ICP",
                                        description: "Recalibrate positioning, revamp assets, focus channels, update pricing. Go from hustle mode to focus mode.",
                                        type: "outcome" as const,
                                      },
                                    },
                                    {
                                      edge_label: "No clear winner",
                                      node: {
                                        id: "wait",
                                        label: "Need more data or different criteria",
                                        description: "If <100 customers, wait. Otherwise re-examine segmentation criteria. Try deeper variables.",
                                        type: "outcome" as const,
                                      },
                                    },
                                  ],
                                },
                              },
                            ],
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ],
        },
      },
      {
        edge_label: "No -still in hustle mode",
        node: {
          id: "hustle",
          label: "Keep acquiring ECPs (Early Customer Profile)",
          description: "Throw everything at the wall. These early customers are solution-aware, experimental, in the market. They differ from your eventual ICP.",
          type: "action" as const,
          children: [
            {
              edge_label: "Hit customer threshold",
              node: {
                id: "ready",
                label: "Stop and analyze your customer base",
                description: "Not all customers are equal. Some will be great fit, others drain resources and churn fast. Time to find the pattern.",
                type: "outcome" as const,
              },
            },
          ],
        },
      },
    ],
  },
  insights: [
    "There's an art (qualitative intuition) and a science (quantitative data) to ICP discovery. Blend both.",
    "Early Customer Profile ≠ Ideal Customer Profile. ECPs are experimental, solution-aware. ICPs require proof and are harder to reach.",
    "The fastest path to €1M ARR isn't casting a wider net -it's going narrow and deep in one segment.",
  ],
};

const icpCaseStudies = {
  title: "ICP Case Studies -Results",
  columns: [
    { key: "company", label: "Company", type: "text" },
    { key: "challenge", label: "Challenge", type: "text" },
    { key: "process", label: "Process", type: "text" },
    { key: "key_insight", label: "Key Insight", type: "text" },
    { key: "result", label: "Result", type: "text" },
  ],
  rows: [
    {
      company: "Locaboo",
      challenge: "Broad positioning across multiple industries and use cases. Unfocused GTM.",
      process: "Segmented by industry >niched by resources managed, previous solution, company size, use case >identified winning segment",
      key_insight: "A specific amount of 'resources managed' was the leading indicator of fit. Higher win rates, ACVs, product adoption, near-zero churn.",
      result: "Win rates: 27% >50%. ACVs increased 60%.",
    },
    {
      company: "SalesAutoPilot",
      challenge: "Marketing automation serving SMBs across brick-and-mortar, e-commerce, B2B, info-marketers. Spread too thin.",
      process: "Segmented by industry >looked beyond revenue to actual profit (support + infra costs) >e-commerce emerged as most profitable",
      key_insight: "High-revenue segments consumed significant resources. E-commerce had deep engagement, less support, willing to pay for advanced features.",
      result: "41% MRR increase post-rebrand to e-commerce focus.",
    },
  ],
  insights: [
    "Locaboo's 27% >50% win rate proves that ICP focus doesn't limit growth -it accelerates it.",
    "SalesAutoPilot shows why revenue alone is misleading. Calculate actual profit per segment.",
    "Both companies had to say NO to existing customer types. That's the hardest -and most important -step.",
  ],
};

// ─── GROWTH ASSESSMENT CANVASES ──────────────────────────────

const growthAssessmentRadar = {
  title: "Growth Assessment - 8 Dimensions",
  axes: [
    { label: "ICP & Positioning", value: 72 },
    { label: "Sales & Pipeline", value: 58 },
    { label: "Marketing & GTM", value: 45 },
    { label: "Content & Distribution", value: 38 },
    { label: "Revenue & Economics", value: 81 },
    { label: "Fundraising", value: 65 },
    { label: "Team & Operations", value: 70 },
    { label: "Growth & Scalability", value: 52 },
  ],
  comparison: {
    label: "Industry Benchmark",
    values: [60, 55, 50, 45, 60, 50, 55, 50],
  },
  insights: [
    "Revenue & Economics (81) is your strongest dimension - well above industry benchmark of 60.",
    "Content & Distribution (38) is the biggest gap - below industry average by 7 points. Prioritize content velocity.",
    "Marketing & GTM (45) and Growth & Scalability (52) need attention - both below benchmark.",
  ],
};

const growthAssessmentScoreCard = {
  title: "Growth Assessment - Overall Health",
  overallScore: 60,
  metrics: [
    { name: "ICP & Positioning", score: 72, detail: "ICP defined but positioning not yet validated with 10+ prospects", status: "good" as const },
    { name: "Sales & Pipeline", score: 58, detail: "Pipeline exists but qualification criteria inconsistent across reps", status: "warning" as const },
    { name: "Marketing & GTM", score: 45, detail: "No systematic demand gen. Relying on founder-led outbound only.", status: "warning" as const },
    { name: "Content & Distribution", score: 38, detail: "Blog averaging 0.5 posts/week. No SEO strategy. No content repurposing.", status: "critical" as const },
    { name: "Revenue & Economics", score: 81, detail: "Strong unit economics: LTV/CAC 4.2x, NRR 118%, gross margin 78%", status: "good" as const },
    { name: "Fundraising", score: 65, detail: "Seed closed. Series A deck needs updating. No investor pipeline tracked.", status: "warning" as const },
    { name: "Team & Operations", score: 70, detail: "Core team solid but missing Head of Marketing hire", status: "good" as const },
    { name: "Growth & Scalability", score: 52, detail: "Manual processes still dominate. Need automation for onboarding and support.", status: "warning" as const },
  ],
  insights: [
    "Overall score of 60/100 puts you in the 'Focus Mode' stage - strong foundation but execution gaps.",
    "Content (38) is your #1 bottleneck. Hiring a content lead would improve Marketing, Content, and Growth scores.",
    "Revenue economics (81) prove product-market fit signal - double down on GTM to capitalize.",
  ],
};

const growthAssessmentPieBreakdown = {
  type: "pie" as const,
  title: "Growth Assessment - Score Distribution",
  data: [
    { name: "Strong (70+)", value: 3 },
    { name: "Moderate (50-69)", value: 3 },
    { name: "Needs Work (<50)", value: 2 },
  ],
  insights: [
    "3 of 8 dimensions are strong (70+): ICP, Revenue, and Team.",
    "2 dimensions need urgent attention (<50): Content and Marketing.",
  ],
};

// ─── LEAD MAGNET (Phase 1 - Before the Call) ────────────────

const leadMagnetAgencyData = {
  headline: "Your restaurant is invisible to 73% of nearby diners",
  subheadline: "I analyzed Mario's Bistro online presence and found 3 quick wins that could drive 40+ new reservations per week — without spending a dollar on ads.",
  preparedFor: "Mario's Bistro",
  preparedBy: "Sarah Chen, BrightWeb Agency",
  date: "Mar 28, 2026",
  hook: {
    metric: "8.2s",
    label: "Mobile Load Time",
    benchmark: 18,
    benchmarkLabel: "Industry avg: 2.4s",
    insight: "Your site takes 3.4x longer than the average restaurant site to load on mobile. Google data shows 53% of visitors abandon sites that take over 3 seconds. You're losing potential diners before they even see your menu.",
  },
  quickWins: [
    {
      title: "Mobile-First Redesign",
      metric: "+40%",
      description: "A fast, mobile-optimized site with online reservations could increase bookings by 40% based on similar restaurants we've worked with.",
      icon: "globe",
      impact: 90,
    },
    {
      title: "Google Business Optimization",
      metric: "3x",
      description: "Your Google Business profile is missing photos, hours, and menu link. Optimized profiles get 3x more direction requests.",
      icon: "target",
      impact: 75,
    },
    {
      title: "Review Response System",
      metric: "68%",
      description: "68% of diners trust restaurants that respond to reviews. You have 23 unanswered reviews on Google. We'd set up auto-responses.",
      icon: "messaging",
      impact: 60,
    },
  ],
  impact: {
    title: "Where You Stand vs. Local Competitors",
    subtitle: "Weekly online reservations for Italian restaurants in your area, based on public data from OpenTable, Yelp, and Google Maps.",
    unit: "",
    currentValue: 45,
    currentLabel: "You today",
    yAxisLabel: "Reservations / wk",
    phases: [
      { label: "Area median", title: "Avg. local restaurant", value: 78 },
      { label: "Top 25%", title: "Strong digital presence", value: 120 },
      { label: "Top 10%", title: "Best in your zip code", value: 165 },
    ],
    milestoneValue: 90,
    milestoneLabel: "Area average",
  },
  process: [
    {
      step: 1,
      title: "Site Audit & Competitive Teardown",
      description: "Full analysis of your site vs. top 3 restaurants in your area. Identify exactly where you're losing customers.",
      status: "ready" as const,
    },
    {
      step: 2,
      title: "Mobile-First Redesign with Online Ordering",
      description: "New site built for speed and conversions. Menu, reservations, and ordering all in one place. Under 2s load time.",
      status: "in-progress" as const,
    },
    {
      step: 3,
      title: "Local SEO & Google Business Setup",
      description: "Optimize your Google presence so you show up when nearby diners search 'Italian restaurant near me.'",
      status: "planned" as const,
    },
    {
      step: 4,
      title: "Review Management Automation",
      description: "Auto-respond to reviews, request reviews from happy diners, and monitor sentiment — all on autopilot.",
      status: "planned" as const,
    },
  ],
  proof: {
    metric: "+127%",
    context: "Increase in online reservations for Trattoria Luna after our redesign",
    detail: "Similar local restaurant, 3 months after launch. From 45 to 102 weekly online bookings.",
  },
  cta: {
    label: "Want to see what your new site would look like?",
    url: "https://cal.com/sarahchen/15min",
    note: "15 min, no pitch — I'll walk you through the mockup I already started.",
  },
};

const leadMagnetSaasData = {
  headline: "You have 2,400 trial signups/mo but only 3.1% convert to paid",
  subheadline: "I looked at your onboarding flow and found the exact drop-off point. Here's what's happening and how to fix it in 2 weeks.",
  preparedFor: "FlowBoard",
  preparedBy: "Alex Rivera",
  date: "Mar 28, 2026",
  hook: {
    metric: "3.1%",
    label: "Trial-to-Paid Conversion",
    benchmark: 25,
    benchmarkLabel: "Category avg: 12.4%",
    insight: "Your conversion rate is 4x below the project management SaaS average. The gap represents roughly $86K in monthly revenue you're leaving on the table based on your current trial volume and average deal size.",
  },
  quickWins: [
    {
      title: "Onboarding Email Sequence",
      metric: "5 emails",
      description: "You're sending 1 welcome email. Top converters send a 5-touch sequence over 14 days tied to activation milestones.",
      icon: "messaging",
      impact: 85,
    },
    {
      title: "Activation Milestone Tracking",
      metric: "Day 3",
      description: "Users who don't create a project by Day 3 almost never convert. A triggered prompt at the 72-hour mark recovers 18% of them.",
      icon: "target",
      impact: 70,
    },
    {
      title: "Exit-Intent Offer",
      metric: "+22%",
      description: "When trial users hit the cancel/expire page, a 'get 7 more days free' offer recovers 22% on average across our clients.",
      icon: "zap",
      impact: 55,
    },
  ],
  impact: {
    title: "Your MRR vs. Category Benchmarks",
    subtitle: "Monthly recurring revenue for PM SaaS tools at your trial volume (2,400/mo), based on conversion rate benchmarks from OpenView and ProfitWell.",
    unit: "$",
    currentValue: 18600,
    currentLabel: "You today",
    yAxisLabel: "MRR",
    phases: [
      { label: "Median", title: "Avg. PM SaaS", value: 42000 },
      { label: "Top 25%", title: "Optimized funnel", value: 71000 },
      { label: "Top 10%", title: "Best-in-class", value: 105000 },
    ],
    milestoneValue: 45000,
    milestoneLabel: "Category average",
  },
  process: [
    {
      step: 1,
      title: "Map Your Current Funnel Drop-offs",
      description: "Identify exactly where trial users disengage — signup, activation, first value moment, or conversion page.",
      status: "ready" as const,
    },
    {
      step: 2,
      title: "Build the 14-Day Nurture Sequence",
      description: "5 emails triggered by behavior, not time. Each one pushes toward the next activation milestone.",
      status: "ready" as const,
    },
    {
      step: 3,
      title: "Implement In-App Triggers",
      description: "Day 3 project prompt, Day 7 team invite nudge, Day 12 conversion CTA. All automated via your existing stack.",
      status: "planned" as const,
    },
    {
      step: 4,
      title: "Measure & Iterate",
      description: "Track conversion lift weekly. A/B test subject lines, trigger timing, and offer positioning for continuous improvement.",
      status: "planned" as const,
    },
  ],
  proof: {
    metric: "$214K",
    context: "Additional ARR generated for TaskPilot after optimizing their trial-to-paid flow",
    detail: "Similar B2B SaaS, 2,800 trials/mo. Conversion went from 4.2% to 11.8% in 8 weeks.",
  },
  cta: {
    label: "I already mapped your first 3 email triggers — want to see them?",
    note: "Quick call, no strings. I'll share the full sequence even if we don't work together.",
  },
};

// ─── SALES BLUEPRINT (Stage 2 — During the Call) ──────────────

const salesBlueprintData = {
  prospectName: "FlowBoard",
  preparedBy: "Alex Rivera",
  date: "Mar 28, 2026",
  marketInsight: "Project management SaaS companies that optimize their trial-to-paid funnel are growing 3x faster than those focused on feature development. The winners aren't building more — they're converting better.",
  situation: {
    metric: "3.1%",
    label: "Trial-to-Paid Conversion",
    benchmark: 25,
    benchmarkLabel: "Category avg: 12.4%",
    summary: "Your conversion rate is 4x below the project management SaaS average. Based on your trial volume of 2,400/mo and $65 avg deal size, that gap represents roughly $86K in monthly revenue left on the table.",
  },
  opportunities: [
    {
      title: "Onboarding Email Sequence",
      insight: "You send 1 welcome email. Top converters send a 5-touch behavioral sequence over 14 days tied to activation milestones.",
      projectedImpact: "+42%",
      confidence: "high" as const,
      icon: "messaging",
    },
    {
      title: "Activation Milestone Tracking",
      insight: "Users who don't create a project by Day 3 almost never convert. A triggered prompt at the 72-hour mark recovers 18% of them on average.",
      projectedImpact: "+18%",
      confidence: "medium" as const,
      icon: "target",
    },
    {
      title: "Exit-Intent Offer",
      insight: "When trial users hit the cancel/expire page, a 'get 7 more days free' offer recovers 22% on average across our client base.",
      projectedImpact: "+22%",
      confidence: "medium" as const,
      icon: "zap",
    },
  ],
  landscape: {
    title: "Your MRR vs. Category Benchmarks",
    subtitle: "Monthly recurring revenue at your trial volume, based on conversion rate benchmarks from OpenView and ProfitWell.",
    unit: "$",
    currentValue: 18600,
    currentLabel: "You today",
    positions: [
      { label: "Median", title: "Avg. PM SaaS", value: 42000 },
      { label: "Top 25%", title: "Optimized funnel", value: 71000 },
      { label: "Top 10%", title: "Best-in-class", value: 105000 },
    ],
  },
  demo: {
    mode: "screenshare" as const,
    title: "Live Walkthrough",
    items: [
      "Your current onboarding flow vs. a top-performing PM tool",
      "Where users drop off in your trial experience",
      "Quick prototype of the 5-email activation sequence",
    ],
  },
  approach: [
    {
      step: 1,
      title: "Funnel Audit",
      description: "Map every drop-off point from signup to conversion.",
      duration: "Week 1",
    },
    {
      step: 2,
      title: "Email Sequence",
      description: "Build the 5-touch behavioral nurture flow.",
      duration: "Week 2-3",
    },
    {
      step: 3,
      title: "Activation Prompts",
      description: "In-app triggers at critical milestones.",
      duration: "Week 3-4",
    },
    {
      step: 4,
      title: "Measure & Iterate",
      description: "Track conversion lift and optimize.",
      duration: "Ongoing",
    },
  ],
  outcomes: [
    { icon: "trending-up", label: "Conversion Rate", value: "8-12%", sub: "Up from 3.1% within 8 weeks" },
    { icon: "bar-chart", label: "Monthly Revenue", value: "+$67K", sub: "Additional MRR from existing trial volume" },
    { icon: "users", label: "Activated Users", value: "3.2x", sub: "More users reaching core value moment" },
    { icon: "zap", label: "Payback Period", value: "<30 days", sub: "ROI positive within the first month" },
  ],
  testimonials: [
    {
      company: "TaskPilot",
      metric: "+214%",
      quote: "Conversion went from 4.2% to 11.8% in 8 weeks after implementing behavioral email sequences and activation tracking. 2,800 trials/mo.",
      similarity: "Similar size, same category",
    },
    {
      company: "DeployStack",
      metric: "+89%",
      quote: "The activation prompts alone recovered 340 users/month that were dropping off at Day 2. We didn't change the product — just the experience around it.",
      similarity: "B2B SaaS, comparable ACV",
    },
  ],
  costOfInaction: {
    headline: "Every month without optimization costs real revenue",
    points: [
      "At 2,400 trials/mo, you're losing ~2,100 potential customers every month to a broken funnel",
      "Competitors in your space are already running behavioral sequences — the gap widens monthly",
      "Your CAC stays the same, but you're converting a fraction of what you're paying for",
    ],
  },
  nextSteps: {
    headline: "Here's what you'll receive:",
    deliverables: [
      "Full funnel audit with annotated drop-off analysis",
      "Custom 5-email activation sequence (copy-ready)",
      "ROI projection with your actual numbers",
      "Implementation timeline with milestones",
    ],
    timeline: "Within 48 hours of this call",
  },
};

// ─── POST-CALL BLUEPRINT (Sales Blueprint - Phase 3) ──────────────

const postCallBlueprintData = {
  prospectName: "FlowBoard",
  preparedBy: "Alex Rivera",
  date: "Mar 28, 2026",
  type: "service" as const,
  recap: [
    { label: "Core Problem", detail: "Trial-to-paid conversion at 3.1% — 4x below category average. Losing ~$86K/mo in potential MRR from existing trial volume." },
    { label: "Root Cause", detail: "Single welcome email, no behavioral triggers, no activation milestones. Users who don't create a project by Day 3 never convert." },
    { label: "Priority", detail: "Onboarding email sequence is the highest-impact lever. Team is ready to implement within 2 weeks." },
    { label: "Decision Timeline", detail: "Q2 board meeting in 6 weeks — need to show conversion improvement before then." },
  ],
  audience: [
    { title: "Technical PM Leads", description: "Engineering managers at Series A-B startups evaluating PM tools for growing teams. Care about integrations and workflow automation.", channels: ["LinkedIn", "Reddit", "Dev communities"] },
    { title: "Ops-First Founders", description: "Non-technical founders running lean teams who need simple project tracking without the complexity of enterprise tools.", channels: ["Twitter", "Newsletters", "Product Hunt"] },
  ],
  content: [
    { title: "Why 73% of PM tool trials fail in the first 48 hours", platform: "LinkedIn", preview: "Most project management tools lose users before they ever create their first project. Here's what the data shows about the critical activation window...", status: "ready" as const },
    { title: "The 5-email sequence that doubled our trial conversion", platform: "Blog", preview: "We analyzed 140 SaaS onboarding flows and found a pattern. The top converters all share one thing: behavioral triggers tied to activation milestones...", status: "ready" as const },
    { title: "Your onboarding email is costing you $86K/month", platform: "Twitter", preview: "Thread: We audited a PM SaaS with 2,400 trials/mo. They send ONE welcome email. Here's what happens when you add 4 more targeted touches...", status: "ready" as const },
    { title: "Day 3 is make-or-break for SaaS trials", platform: "LinkedIn", preview: "We tracked 50,000 trial users across 12 PM tools. The data is clear: if a user hasn't completed their first project by Day 3, they're gone...", status: "draft" as const },
  ],
  outreach: [
    { day: 0, subject: "Your FlowBoard trial is ready — here's your first project template", preview: "Welcome to FlowBoard! We set up a starter template based on the workflows most teams use in their first week..." },
    { day: 1, subject: "Quick win: import your existing tasks in 2 clicks", preview: "Most teams already have tasks scattered across Slack, email, and docs. Here's the fastest way to get them into FlowBoard..." },
    { day: 3, subject: "Teams that do this by Day 3 are 4x more likely to convert", preview: "We analyzed thousands of trials. The #1 predictor of conversion? Creating a shared project with at least one teammate..." },
    { day: 7, subject: "How [Similar Company] cut their project delivery time by 40%", preview: "They were in the same spot — small team, growing fast, tools everywhere. Here's exactly what they set up in FlowBoard..." },
    { day: 12, subject: "Your trial is ending — but your momentum doesn't have to", preview: "You've created 3 projects and invited 2 teammates. Here's what unlocks when you go Pro..." },
  ],
  competitors: [
    { name: "Monday.com", description: "Enterprise-focused PM tool with heavy marketing spend. Dominates paid search and brand awareness.", weakness: "Overwhelming UI for small teams. Onboarding requires 30+ min setup. High churn in SMB segment.", yourEdge: "Simpler activation — users create first project in under 2 minutes." },
    { name: "Linear", description: "Developer-first issue tracker. Strong in engineering teams, rapidly growing through word of mouth.", weakness: "No non-technical user onboarding. Limited project management features beyond engineering sprints.", yourEdge: "Built for the full team, not just devs. PM + engineering in one tool." },
  ],
  playbook: [
    { week: "W1", title: "Foundation", actions: ["Deploy 5-email behavioral sequence", "Set up Day 3 activation prompt", "Install trial analytics tracking"] },
    { week: "W2", title: "Content Launch", actions: ["Publish 4 content pieces across channels", "Launch LinkedIn outreach to target personas", "A/B test onboarding email subject lines"] },
    { week: "W3", title: "Optimize", actions: ["Analyze Day 3 activation rates", "Refine email triggers based on user behavior", "Deploy exit-intent offer for expiring trials"] },
    { week: "W4", title: "Scale", actions: ["Double down on highest-converting channel", "Expand content sprint for Week 3-4", "Prepare board meeting conversion report"] },
  ],
  outcomes: [
    { icon: "trending-up", label: "Conversion Rate", value: "8-12%", sub: "Up from 3.1% within 8 weeks" },
    { icon: "bar-chart", label: "Monthly Revenue", value: "+$67K", sub: "Additional MRR from same trial volume" },
    { icon: "users", label: "Activated Users", value: "3.2x", sub: "More users reaching core value moment" },
    { icon: "zap", label: "Payback Period", value: "<30 days", sub: "ROI positive within the first month" },
  ],
  proof: [
    { company: "TaskPilot", metric: "+214%", quote: "Conversion went from 4.2% to 11.8% in 8 weeks after implementing behavioral email sequences and activation tracking. 2,800 trials/mo." },
    { company: "DeployStack", metric: "+89%", quote: "The activation prompts alone recovered 340 users/month that were dropping off at Day 2. We didn't change the product — just the experience around it." },
  ],
  quickWins: [
    { title: "Fix your welcome email", description: "Replace the generic 'Welcome to FlowBoard' with a direct link to a pre-built project template. Takes 5 minutes, lifts activation by 15-20%.", effort: "5 min" as const },
    { title: "Add a Day 3 nudge", description: "Set up a simple in-app notification for users who haven't created a project yet. 'Need help getting started?' with a template link.", effort: "30 min" as const },
    { title: "Turn on exit-intent", description: "When trial users hit the expiry page, offer 7 more days free. Recovers 22% of churning trials on average.", effort: "1 hour" as const },
  ],
  cta: {
    label: "See pricing & get started",
    sublabel: "Everything above is ready to deploy. Pick a plan and we'll launch within 48 hours.",
    href: "https://example.com/pricing",
  },
};

// ─── PROSPECT AUDIT (Sales Blueprint - Phase 1) ──────────────

const prospectAuditData = {
  company: {
    name: "Acme SaaS",
    url: "acmesaas.com",
    industry: "B2B SaaS",
    tagline: "Project management platform for mid-market teams. Currently targeting multiple segments with generic messaging.",
  },
  overallScore: 41,
  auditDate: "Mar 28, 2026",
  flow: [
    { label: "ICP Definition", status: "weak" as const, metric: "48/100" },
    { label: "Positioning", status: "critical" as const, metric: "32/100" },
    { label: "Website Messaging", status: "critical" as const, metric: "28/100" },
    { label: "Content Engine", status: "weak" as const, metric: "45/100" },
    { label: "Sales Process", status: "weak" as const, metric: "52/100" },
    { label: "Outbound", status: "critical" as const, metric: "35/100" },
  ],
  dimensions: [
    {
      area: "ICP & Targeting",
      icon: "target",
      score: 48,
      current: {
        label: "ICP exists in a doc, not enforced",
        detail: "Targeting 4 segments simultaneously. No mandatory ICP fields in CRM. Outbound lists are broad with <2% reply rate.",
      },
      recommended: {
        label: "Single ICP enforced across all GTM",
        detail: "Pick one segment, enforce ICP fields in CRM, define anti-ICPs, and review pipeline by segment monthly.",
      },
      findings: [
        "Homepage speaks to multiple segments without clear prioritization",
        "CRM has no mandatory ICP qualification fields",
        "Cannot articulate who they do NOT serve",
      ],
    },
    {
      area: "Positioning",
      icon: "layers",
      score: 32,
      current: {
        label: "Buyers don't know what to compare against",
        detail: "Homepage says \"AI-powered project management.\" Prospects ask \"Is this like Asana?\" No clear category anchor or status quo named.",
      },
      recommended: {
        label: "Clear category + differentiation defined",
        detail: "Choose use-case or category positioning. Name the status quo you replace. Articulate 2-3 sharp talking points vs. competitor clusters.",
      },
      findings: [
        "No primary anchor — category positioning undefined",
        "Differentiation sounds generic (\"faster, smarter, better\")",
        "No alternatives/comparison pages on website",
      ],
    },
    {
      area: "Website Messaging",
      icon: "messaging",
      score: 28,
      current: {
        label: "Vague homepage, no clear value prop",
        detail: "Hero copy: \"Powering the future of work.\" No mention of ICP, specific problem solved, or status quo replaced.",
      },
      recommended: {
        label: "ICP-specific hero with clear outcome",
        detail: "\"We help [ICP] do [use case] without [pain point].\" Call out who it's for, what it replaces, and the measurable outcome.",
      },
      findings: [
        "Hero section has no ICP callout or specific use case",
        "Features page is a generic list, not mapped to pain points",
        "No social proof visible above the fold",
      ],
    },
    {
      area: "Content Strategy",
      icon: "content",
      score: 45,
      current: {
        label: "Generic content, no ICP focus",
        detail: "Blog posts are top-of-funnel only: \"Best project management tips in 2026.\" Zero bottom-of-funnel comparison or case study content.",
      },
      recommended: {
        label: "ICP-specific content tied to pain points",
        detail: "Prioritize BOFU: alternatives pages, comparison guides, case studies. Transform real sales objections into content. Measure by meetings influenced.",
      },
      findings: [
        "No comparison or alternatives pages exist",
        "Content topics don't map to ICP pain points",
        "Zero lead magnets targeting in-market buyers",
      ],
    },
    {
      area: "Sales Process",
      icon: "bar-chart",
      score: 52,
      current: {
        label: "Demos are product tours, not conversations",
        detail: "Same demo script for every prospect. No structured discovery. Pricing discussed reactively. 60% post-demo ghost rate.",
      },
      recommended: {
        label: "Structured demo with tailored discovery",
        detail: "10-step flow: Intro → Discovery → Buy-in → Tailored demo → Pricing → Next steps. Segment demos by ICP. Get reconfirmation before pricing.",
      },
      findings: [
        "No discovery phase — jumps straight to feature walkthrough",
        "Same demo regardless of persona or use case",
        "No mutual action plan or defined next steps",
      ],
    },
    {
      area: "Outbound & Outreach",
      icon: "outreach",
      score: 35,
      current: {
        label: "High volume, low relevance",
        detail: "Sending 500+ emails/week with generic templates. 1.8% reply rate. No personalization beyond {first_name}. No multi-channel sequences.",
      },
      recommended: {
        label: "Targeted sequences with custom pain points",
        detail: "Reduce volume, increase relevance. Lead with specific insight about their business. Multi-channel: email → LinkedIn → email. Personalize around ICP pain.",
      },
      findings: [
        "Email templates have zero company-specific personalization",
        "No LinkedIn touchpoints in outreach sequences",
        "No follow-up after initial non-response",
      ],
    },
  ],
  insights: [
    "Overall GTM score of 41/100 indicates foundational gaps — ICP and positioning must be fixed before scaling outbound.",
    "Website messaging (28) is the weakest link. Every prospect that visits the site gets a generic experience that doesn't convert.",
    "Sales process (52) is the strongest area — with proper discovery and ICP-tailored demos, close rate could double.",
    "Outbound at 35 is burning budget. Reducing volume by 60% and increasing personalization would yield better results.",
  ],
  recommendations: [
    "Fix positioning first — define category anchor and name the status quo you replace",
    "Rewrite homepage hero with ICP-specific messaging",
    "Add 3 bottom-of-funnel content pieces: alternatives page, comparison guide, case study",
    "Restructure sales demo with 10-step discovery-first flow",
  ],
};

// ─── SECTIONS ───────────────────────────────────────────────

type Section = { title: string; type: string; data: Record<string, unknown> };
interface Category { label: string; description: string; color: string; items: Section[] }

const CATEGORIES: Category[] = [
  {
    label: "Sales",
    description: "Pipeline, outreach, prospecting, and deal management",
    color: "#DA4E24",
    items: [
      { title: "Sales Pipeline", type: "kanban", data: kanbanData },
      { title: "Sales Funnel", type: "funnel", data: funnelData },
      { title: "Outreach Sequence", type: "sequence", data: sequenceData },
      { title: "Lead Qualification Flow", type: "decision_tree", data: decisionTreeData },
      { title: "Prospect Audit -Acme SaaS GTM Review", type: "prospect_audit", data: prospectAuditData },
      { title: "Sales Blueprint -FlowBoard Strategy Session", type: "sales_blueprint", data: salesBlueprintData },
      { title: "Post-Call Blueprint -FlowBoard Deliverable", type: "post_call_blueprint", data: postCallBlueprintData },
      { title: "Lead Magnet -Web Agency → Restaurant", type: "lead_magnet", data: leadMagnetAgencyData },
      { title: "Lead Magnet -SaaS Founder → Prospect", type: "lead_magnet", data: leadMagnetSaasData },
      { title: "Sales Proposal", type: "structured_doc", data: proposalData },
      { title: "Outbound Tech Stack -10 Categories", type: "data_table", data: outboundStackCategories },
      { title: "Outbound Stack -3-Phase Implementation", type: "timeline", data: outboundPhases },
      { title: "Outbound Phase 1 -Target Metrics", type: "score_card", data: outboundMetrics },
      { title: "Outbound Stack -Tool Selection Flow", type: "decision_tree", data: outboundDecisionTree },
      { title: "Outbound Stack -Setup Checklist", type: "checklist", data: outboundChecklist },
    ],
  },
  {
    label: "Marketing",
    description: "Positioning, messaging, content strategy, and GTM",
    color: "#3b82f6",
    items: [
      { title: "Competitor Battle Map", type: "comparison_table", data: comparisonData },
      { title: "Pricing Comparison", type: "pricing_cards", data: pricingData },
      { title: "Channel Priority Matrix", type: "matrix", data: matrixData },
      { title: "GTM Readiness Audit", type: "checklist", data: checklistData },
      { title: "GTM SWOT Analysis", type: "swot_grid", data: swotGridData },
      { title: "GTM Readiness Radar", type: "radar_chart", data: radarChartData },
      { title: "Positioning Canvas", type: "positioning_map", data: positioningData },
      { title: "Primary Positioning Anchors -Comparison", type: "data_table", data: positioningAnchorComparison },
      { title: "The 4 Types of Positioning -Examples", type: "data_table", data: positioningExamplesTable },
      { title: "Positioning Decision Tree -Choose Your Anchor", type: "decision_tree", data: positioningDecisionTreeData },
      { title: "Secondary Angles -Differentiation", type: "text_cards", data: secondaryAnglesData },
      { title: "Combined Positioning -Primary + Secondary", type: "data_table", data: combinedPositioningExamples },
      { title: "One-Sentence Positioning Templates", type: "text_cards", data: positioningStatementTemplates },
      { title: "Positioning Worksheet", type: "checklist", data: positioningWorksheetChecklist },
      { title: "Messaging: Market Context", type: "infographic", data: messagingMarketData },
      { title: "Messaging: ICP & Sales Story", type: "infographic", data: messagingICPStoryData },
      { title: "Messaging: Competitive Alternatives", type: "data_table", data: messagingAlternativesData },
      { title: "Messaging: Product -Category, Capabilities, Features", type: "data_table", data: messagingProductData },
      { title: "Messaging: Value Proposition", type: "infographic", data: messagingValuePropData },
      { title: "Messaging: Full Framework Simulator", type: "carousel", data: messagingFrameworkCarousel },
      { title: "ICP -When to Analyze (Timing Thresholds)", type: "data_table", data: icpTimingThresholds },
      { title: "ICP -Winning Indicators Framework", type: "infographic", data: icpWinningIndicators },
      { title: "ICP -Data Collection Checklist", type: "checklist", data: icpDataCollectionChecklist },
      { title: "ICP -Segment Scoring Matrix", type: "data_table", data: icpScoringMatrix },
      { title: "ICP -Deep-Dive Segmentation Variables", type: "text_cards", data: icpDeepDiveVariables },
      { title: "ICP -5-Step Discovery Flow", type: "decision_tree", data: icpDiscoveryFlow },
      { title: "ICP -Case Studies (Locaboo & SalesAutoPilot)", type: "data_table", data: icpCaseStudies },
    ],
  },
  {
    label: "Content",
    description: "Calendars, hooks, social media, and content creation",
    color: "#22c55e",
    items: [
      { title: "Content Calendar", type: "content_calendar", data: calendarData },
      { title: "Hook Generator", type: "text_cards", data: hookCardsData },
    ],
  },
  {
    label: "Financials",
    description: "Revenue tracking, metrics, cap tables, and growth assessment",
    color: "#a855f7",
    items: [
      { title: "Revenue Trend (Line Chart)", type: "chart", data: lineChartData },
      { title: "Feature Scores (Bar Chart)", type: "chart", data: barChartData },
      { title: "Market Share (Pie Chart)", type: "chart", data: pieChartData },
      { title: "SaaS Growth Metrics Infographic", type: "infographic", data: infographicData },
      { title: "Cap Table -Post Series A", type: "data_table", data: capTableData },
      { title: "Traction Dashboard -3 Stages to €1M ARR", type: "metrics_dashboard", data: tractionData },
      { title: "Growth Assessment -8 Dimensions (Radar)", type: "radar_chart", data: growthAssessmentRadar },
      { title: "Growth Assessment -Overall Health", type: "score_card", data: growthAssessmentScoreCard },
      { title: "Growth Assessment -Score Distribution", type: "chart", data: growthAssessmentPieBreakdown },
    ],
  },
  {
    label: "Fundraising",
    description: "Pitch decks, timelines, SEO audits, and company milestones",
    color: "#f59e0b",
    items: [
      { title: "SEO Health Check", type: "score_card", data: scoreCardData },
      { title: "Company Roadmap", type: "timeline", data: timelineData },
    ],
  },
];

// ─── PAGE ───────────────────────────────────────────────────

export default function CanvasDemoPage() {
  const totalItems = CATEGORIES.reduce((sum, c) => sum + c.items.length, 0);

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white p-6 lg:p-10">
      <div className="max-w-5xl mx-auto space-y-16">
        {/* Header */}
        <div className="space-y-3 pt-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#DA4E24] to-[#DA4E24]/60 flex items-center justify-center text-white font-black text-sm">
              U
            </div>
            <div>
              <h1 className="text-2xl font-black text-white tracking-tight">Ultron Canvas</h1>
              <p className="text-xs text-white/30 mt-0.5">{totalItems} templates &middot; {CATEGORIES.length} categories</p>
            </div>
          </div>
          <p className="text-sm text-white/40 max-w-xl leading-relaxed">
            Rich visual outputs for chat, deployments, and client portals. Each component is data-driven and renders from structured JSON.
          </p>

          {/* Category nav */}
          <div className="flex flex-wrap gap-2 pt-2">
            {CATEGORIES.map((cat) => (
              <a
                key={cat.label}
                href={`#${cat.label.toLowerCase()}`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] transition-all text-xs text-white/70 hover:text-white"
              >
                <span className="w-2 h-2 rounded-full" style={{ background: cat.color }} />
                {cat.label}
                <span className="text-white/30 tabular-nums">{cat.items.length}</span>
              </a>
            ))}
          </div>
        </div>

        {/* Categories */}
        {CATEGORIES.map((category) => (
          <div key={category.label} id={category.label.toLowerCase()} className="space-y-8">
            {/* Category header */}
            <div className="space-y-1.5 border-b border-white/[0.06] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-1.5 h-6 rounded-full" style={{ background: category.color }} />
                <h2 className="text-lg font-bold text-white tracking-tight">{category.label}</h2>
                <span className="text-xs text-white/30 tabular-nums">{category.items.length} templates</span>
              </div>
              <p className="text-xs text-white/40 ml-4">{category.description}</p>
            </div>

            {/* Items */}
            {category.items.map((section) => (
              <div key={section.title} className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-1 h-4 rounded-full" style={{ background: category.color, opacity: 0.5 }} />
                  <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest">{section.title}</h3>
                </div>
                <CanvasBlock type={section.type} data={section.data} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
