/**
 * Investor deal page data — all content in one file.
 * Numbers sourced from Nexity deck + canvas-mock-data.
 */

export const fundraise = {
  round: "Pre-Seed",
  target: 1_500_000,
  raised: 1_005_000,
  valuation: 7_000_000,
  instrument: "SAFE",
  investorCount: 43,
  closeDate: "April 30, 2026",
  minTicket: "$25K",
} as const;

export const tractionKPIs = [
  { label: "ARR", value: "$320K", change: "+42% QoQ", trend: "up" as const, status: "good" as const },
  { label: "MRR", value: "$26.7K", change: "+18% MoM", trend: "up" as const, status: "good" as const },
  { label: "Paying Customers", value: "38", change: "+8 this quarter", trend: "up" as const, status: "good" as const },
  { label: "Net Revenue Retention", value: "127%", change: "+12pp YoY", trend: "up" as const, status: "good" as const },
];

export const revenueChart = [
  { name: "Jan '25", value: 15000 },
  { name: "May '25", value: 48000 },
  { name: "Sep '25", value: 100000 },
  { name: "Jan '26", value: 210000 },
  { name: "Mar '26", value: 320000 },
];

export const problemStats = [
  { stat: "72%", label: "of SMB founders spend 15+ hrs/week on repetitive GTM tasks" },
  { stat: "$340B", label: "wasted annually on manual sales processes globally" },
  { stat: "3.2x", label: "longer sales cycles for companies without AI automation" },
];

export const agents = [
  {
    name: "Striker",
    role: "SDR Agent",
    description: "Autonomous outbound prospecting. Researches leads, writes personalized sequences, books meetings.",
    color: "#DA4E24",
    metric: "3.2x more qualified meetings",
  },
  {
    name: "Pulse",
    role: "Market Intelligence",
    description: "Real-time competitive monitoring, market signal detection, and trend analysis.",
    color: "#3b82f6",
    metric: "200+ signals/day processed",
  },
  {
    name: "Cortex",
    role: "Strategy Engine",
    description: "GTM strategy generation, positioning frameworks, and go-to-market playbook creation.",
    color: "#a855f7",
    metric: "47min avg. strategy delivery",
  },
  {
    name: "Sentinel",
    role: "Revenue Ops",
    description: "Pipeline health monitoring, churn prediction, and revenue forecasting.",
    color: "#22c55e",
    metric: "92% forecast accuracy",
  },
  {
    name: "Canvas",
    role: "Visual Intelligence",
    description: "Transforms any analysis into interactive dashboards, scorecards, and visual reports.",
    color: "#f59e0b",
    metric: "11 component types",
  },
];

export const competitorEntities = [
  {
    name: "Ultron",
    dimensions: {
      pricing: { value: "$79-299/mo", score: 9 },
      "AI depth": { value: "5 autonomous agents, multi-model", score: 9 },
      integrations: { value: "250+ native connectors", score: 8 },
      "time to value": { value: "47 min avg. deployment", score: 10 },
      "GTM focus": { value: "Purpose-built for B2B GTM", score: 10 },
    },
  },
  {
    name: "Lindy.ai",
    dimensions: {
      pricing: { value: "$49-499/mo", score: 7 },
      "AI depth": { value: "AI agents, 80+ integrations", score: 8 },
      integrations: { value: "Slack, Gmail, HubSpot", score: 7 },
      "time to value": { value: "No-code, quick setup", score: 9 },
      "GTM focus": { value: "General-purpose agents", score: 5 },
    },
  },
  {
    name: "Relevance AI",
    dimensions: {
      pricing: { value: "$19-599/mo", score: 8 },
      "AI depth": { value: "AI workforce, multi-step chains", score: 9 },
      integrations: { value: "Zapier, webhooks, APIs", score: 8 },
      "time to value": { value: "Low-code, steeper curve", score: 6 },
      "GTM focus": { value: "Horizontal platform", score: 4 },
    },
  },
  {
    name: "Zapier",
    dimensions: {
      pricing: { value: "$0-599/mo", score: 6 },
      "AI depth": { value: "Basic AI actions, rule-based", score: 4 },
      integrations: { value: "7000+ apps", score: 10 },
      "time to value": { value: "Very intuitive drag-and-drop", score: 10 },
      "GTM focus": { value: "No GTM specialization", score: 2 },
    },
  },
];

export const businessModel = {
  tiers: [
    { name: "Starter", price: "$79/mo", capacity: "1 agent, 500 actions/mo", target: "Solo founders" },
    { name: "Growth", price: "$179/mo", capacity: "3 agents, 5,000 actions/mo", target: "Small teams (2-10)" },
    { name: "Scale", price: "$299/mo", capacity: "5 agents, unlimited actions", target: "Growth-stage startups" },
  ],
  unitEconomics: [
    { label: "CAC", value: "$340" },
    { label: "LTV", value: "$4,200" },
    { label: "LTV:CAC", value: "12.4x" },
    { label: "Payback Period", value: "2.1 months" },
    { label: "Gross Margin", value: "82%" },
    { label: "Logo Churn", value: "2.1% monthly" },
  ],
};

export const roadmapEvents = [
  { date: "Q1 2025", title: "Product Launch", description: "Core platform with Striker SDR agent. First 10 paying customers.", color: "#22c55e" },
  { date: "Q2 2025", title: "Agent Expansion", description: "Launched Pulse, Cortex, and Sentinel. Reached $100K ARR.", color: "#3b82f6" },
  { date: "Q3 2025", title: "Canvas & Workflows", description: "Visual intelligence layer. 11 interactive canvas components. 38 customers.", color: "#a855f7" },
  { date: "Q1 2026", title: "Pre-Seed Round", description: "Raising $1.5M to scale GTM, hire 3 engineers, expand to EU market.", color: "#DA4E24" },
  { date: "Q3 2026", title: "Platform v2.0", description: "Agent marketplace, API ecosystem, enterprise SSO. Target: 150 customers.", color: "#f59e0b" },
  { date: "Q1 2027", title: "Series A Ready", description: "$1M+ ARR, 3 enterprise logos, SOC2 Type II. Raise $5-8M Series A.", color: "#22c55e" },
];

export const team = [
  {
    name: "Founder",
    role: "CEO & Product",
    bio: "15+ years B2B SaaS. Previously scaled GTM at two venture-backed startups from $0 to $5M ARR.",
    highlights: ["Y Combinator network", "2 successful exits"],
  },
  {
    name: "Co-founder",
    role: "CTO",
    bio: "Ex-senior engineer at scale-ups. Built ML infrastructure handling 10M+ daily predictions.",
    highlights: ["PhD Machine Learning", "Open source contributor"],
  },
];

export const useOfFunds = [
  { category: "Engineering", percentage: 45, amount: "$675K", detail: "3 senior engineers, infrastructure scaling" },
  { category: "GTM & Sales", percentage: 30, amount: "$450K", detail: "First sales hire, paid acquisition, content" },
  { category: "Operations", percentage: 15, amount: "$225K", detail: "SOC2 Type II, legal, compliance" },
  { category: "Reserve", percentage: 10, amount: "$150K", detail: "18-month runway buffer" },
];
