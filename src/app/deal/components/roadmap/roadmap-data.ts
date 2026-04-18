export type RoadmapMilestoneStatus = "past" | "current" | "future";

export type RoadmapMilestone = {
  date: string;
  month: string;
  title: string;
  description: string;
  status: RoadmapMilestoneStatus;
};

export type RoadmapTeamMember = {
  name: string;
  role: string;
  url: string;
};

export const ROADMAP_MILESTONES: RoadmapMilestone[] = [
  {
    date: "01 FEB",
    month: "FEB 2026",
    title: "Proof of Concept",
    description: "We posted the first content built entirely by Ultron. It went viral before we had a product page.",
    status: "past",
  },
  {
    date: "22 FEB",
    month: "FEB 2026",
    title: "Beta Launch",
    description: "Five agents wired to Gmail, Calendar, and Telegram. First 300 testers onboarded.",
    status: "past",
  },
  {
    date: "24 FEB",
    month: "FEB 2026",
    title: "Autonomous Dispatch",
    description: "Ultron became a dispatcher. Agents stopped waiting for instructions and started routing work without a human in the loop.",
    status: "past",
  },
  {
    date: "03 MAR",
    month: "MAR 2026",
    title: "Parallel Execution",
    description: "Multi-agent parallel task execution shipped alongside a live activity sidebar. For the first time, you could watch five agents working simultaneously.",
    status: "past",
  },
  {
    date: "15 MAR",
    month: "MAR 2026",
    title: "2,100 Founders",
    description: "Community crossed 2,100 with no paid acquisition.",
    status: "past",
  },
  {
    date: "31 MAR",
    month: "MAR 2026",
    title: "E2B Sandbox",
    description: "Agents can now write and run code, conduct deep research, and handle long-running background work in isolated execution environments.",
    status: "past",
  },
  {
    date: "17 APR",
    month: "APR 2026",
    title: "5,000 Founders · 250+ Integrations",
    description: "3-layer memory and compression system live. 250+ integrations and 50+ MCP servers wired. Full sales pipeline mapped. Proprietary file embedding system shipped.",
    status: "current",
  },
  {
    date: "MAY",
    month: "MAY 2026",
    title: "Fleet Coordinator",
    description: "Agents spawn, route, and manage each other. Spawner, Router, Conflict Resolver, Resource Allocator, and Health Monitor live. No human coordination required.",
    status: "future",
  },
  {
    date: "JUN",
    month: "JUN 2026",
    title: "Business Intelligence Layer",
    description: "Agents watch the business continuously and generate their own tasks from detected gaps. 10,000 founders.",
    status: "future",
  },
  {
    date: "SEP",
    month: "SEP 2026",
    title: "Autonomous Company Functions",
    description: "Sales, content, ops, recruiting, and finance all running with zero human execution.",
    status: "future",
  },
  {
    date: "Q1",
    month: "2027",
    title: "Zero-Human Orchestration",
    description: "You set the quarter. Ultron runs the company.",
    status: "future",
  },
];

export const CURRENT_MILESTONE_INDEX = Math.max(
  0,
  ROADMAP_MILESTONES.findIndex((milestone) => milestone.status === "current")
);

export const ROADMAP_TEAM: RoadmapTeamMember[] = [
  { name: "Catalin Fetean", role: "", url: "https://www.linkedin.com/in/catalinfetean" },
  { name: "Tiberiu Serbaneci", role: "", url: "https://www.linkedin.com/in/tiberiu-serbaneci/" },
  { name: "Mihai Amarie", role: "", url: "https://www.linkedin.com/company/nexitynetwork" },
  { name: "Sorin Cismas", role: "", url: "https://www.linkedin.com/in/sorincismas1/" },
  { name: "Ruslan Kapustin", role: "", url: "https://www.linkedin.com/in/ruslan-kapustin/" },
];