/**
 * Skill Registry — hardcoded manifest + runtime loader.
 *
 * Skills live as SKILL.md files on disk. This module provides:
 * - SKILL_MANIFEST: lightweight metadata for all registered skills
 * - loadSkill(): reads + parses a SKILL.md into a full Skill object
 * - getSkillRoutes(): returns minimal routing table for chat intent detection
 * - getSkillsByCategory(): filter by category
 */

import fs from "fs";
import path from "path";
import type { Skill, SkillMeta, SkillCategory, SkillRoute } from "./types";

// ─── Hardcoded Manifest ──────────────────────────────────────────────────────

export const SKILL_MANIFEST: SkillMeta[] = [
  // ── Research ───────────────────────────────────────────────────────────────
  {
    id: "competitive-analysis",
    name: "Competitive Analysis",
    category: "research",
    description:
      "Use when comparing your product against competitors, preparing for competitive deals, or building battlecards. Also use when user mentions 'competitor', 'alternative', 'vs', 'battlecard', 'win/loss', or 'competitive landscape'.",
    tools: ["web_search_multiple", "scrape_url", "scrape_reddit", "search_memory", "get_company_profile", "save_memory"],
    model: "haiku",
    maxTurns: 8,
    tags: ["competitors", "market", "analysis"],
  },
  {
    id: "company-deep-dive",
    name: "Company Deep Dive",
    category: "research",
    description:
      "Use when the user wants a thorough research report on a specific company — funding, leadership, tech stack, recent news.",
    tools: ["web_search", "web_search_multiple", "scrape_url", "scrape_reddit", "search_memory", "search_companies"],
    model: "sonnet",
    maxTurns: 12,
    tags: ["company", "research", "due-diligence"],
  },
  {
    id: "pricing-research",
    name: "Pricing Research",
    category: "research",
    description:
      "Use when the user asks about competitor pricing, pricing models, or wants to benchmark their pricing.",
    tools: ["web_search", "web_search_multiple", "scrape_url", "scrape_reddit", "calculate"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["pricing", "benchmarking"],
  },
  {
    id: "meeting-prep",
    name: "Meeting Prep",
    category: "research",
    description:
      "Use when the user has an upcoming meeting and needs a briefing on the attendee, their company, and talking points.",
    tools: ["web_search", "web_search_multiple", "scrape_url", "scrape_reddit", "search_memory", "lookup_leads", "search_companies"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["meeting", "prep", "briefing"],
  },

  // ── Lead Gen ───────────────────────────────────────────────────────────────
  {
    id: "find-decision-makers",
    name: "Find Decision Makers",
    category: "lead-gen",
    description:
      "Use when the user wants to find key contacts or decision makers at a target company.",
    tools: ["web_search", "scrape_url", "search_people", "search_companies", "enrich_lead", "save_lead"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["leads", "contacts", "prospecting"],
  },
  {
    id: "lead-scoring",
    name: "Lead Scoring",
    category: "lead-gen",
    description:
      "Use when the user wants to score or prioritize existing leads based on fit and engagement signals.",
    tools: ["lookup_leads", "search_memory", "get_company_profile", "web_search", "calculate", "update_lead"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["scoring", "qualification", "prioritization"],
  },
  {
    id: "icp-deep-match",
    name: "ICP Deep Match",
    category: "lead-gen",
    description:
      "Use when the user wants to evaluate whether a company or lead matches their ideal customer profile.",
    tools: ["web_search", "scrape_url", "search_companies", "get_company_profile", "lookup_leads", "calculate"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["icp", "qualification", "fit"],
  },
  {
    id: "trigger-events",
    name: "Trigger Events",
    category: "lead-gen",
    description:
      "Use when the user wants to find recent trigger events (funding, hiring, product launches) for target accounts.",
    tools: ["web_search", "web_search_multiple", "scrape_url", "lookup_leads", "search_companies"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["triggers", "signals", "timing"],
  },
  {
    id: "specter-cold-outreach",
    name: "Specter Cold Outreach Campaign",
    category: "lead-gen",
    description:
      "Use when the user wants to run a cold outreach campaign — research prospects and craft personalized cold email sequences. Triggered by '/specter' cold outreach sequence. Do NOT use for investor or fundraising outreach — use fundraising_outreach for that.",
    tools: ["web_search", "web_search_multiple", "scrape_url", "search_people", "search_companies", "enrich_lead", "lookup_leads", "search_memory", "get_company_profile", "save_lead", "save_content", "save_memory"],
    model: "sonnet",
    maxTurns: 12,
    tags: ["specter", "cold-outreach", "campaign", "email"],
  },
  {
    id: "specter-lead-research",
    name: "Specter Lead Research & Enrichment",
    category: "lead-gen",
    description:
      "Use when the user wants to find and enrich decision-makers at target companies, or build a qualified prospect list. Triggered by '/specter' lead research sequence. Do NOT use for investor, VC, angel, or fundraising research — use fundraising_outreach for that.",
    tools: ["web_search", "web_search_multiple", "scrape_url", "search_people", "search_companies", "enrich_lead", "lookup_leads", "search_memory", "get_company_profile", "save_lead", "save_memory"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["specter", "lead-research", "enrichment", "prospecting"],
  },

  // ── Sales ──────────────────────────────────────────────────────────────────
  {
    id: "cold-email",
    name: "Cold Email",
    category: "sales",
    description:
      "Use when the user wants to write, improve, or build a sequence of B2B cold outreach emails. Also use when they mention 'cold email,' 'cold outreach,' 'prospecting email,' 'SDR email,' 'first touch,' or 'email prospecting.'",
    tools: ["web_search", "scrape_url", "lookup_leads", "search_memory", "get_company_profile", "save_content"],
    model: "sonnet",
    maxTurns: 8,
    tags: ["email", "outreach", "cold"],
  },
  {
    id: "follow-up",
    name: "Follow-Up Email",
    category: "sales",
    description:
      "Use when the user wants to write a follow-up email after a meeting, demo, call, conference, or previous interaction. Also use when they mention 'follow up,' 'thank you email,' 'post-meeting,' 'recap email,' or 'next steps email.'",
    tools: ["search_memory", "lookup_leads", "get_company_profile", "save_content"],
    model: "sonnet",
    maxTurns: 6,
    tags: ["email", "follow-up"],
  },
  {
    id: "objection-handler",
    name: "Objection Handler",
    category: "sales",
    description:
      "Use when the user is facing a sales objection and needs talking points, a response strategy, or help reframing. Also use when they mention 'objection,' 'pushback,' 'they said no,' 'too expensive,' 'not the right time,' or 'need to think about it.'",
    tools: ["web_search", "search_memory", "get_company_profile", "lookup_leads"],
    model: "sonnet",
    maxTurns: 6,
    tags: ["objections", "negotiation", "sales"],
  },
  {
    id: "striker-pre-call",
    name: "Striker Pre-Call Research",
    category: "sales",
    description:
      "Use when the user wants to prepare for a sales call — research the prospect for lead magnet and sales blueprint canvases. Triggered by '/striker' pre-call sequence or mentions of 'pre-call,' 'call prep,' 'sales deck,' 'lead magnet for a call.'",
    tools: ["web_search", "web_search_multiple", "scrape_url", "lookup_leads", "search_memory", "get_company_profile", "save_memory"],
    model: "sonnet",
    maxTurns: 12,
    tags: ["striker", "pre-call", "research"],
  },
  {
    id: "striker-post-call",
    name: "Striker Post-Call Research",
    category: "sales",
    description:
      "Use when the user wants to build a post-call deliverable — gather context for the 'we already started building for you' package. Triggered by '/striker' post-call sequence or mentions of 'post-call,' 'after the call,' 'call deliverable,' 'follow-up package.'",
    tools: ["web_search", "web_search_multiple", "scrape_url", "lookup_leads", "search_memory", "get_company_profile", "save_memory"],
    model: "sonnet",
    maxTurns: 12,
    tags: ["striker", "post-call", "research"],
  },
  {
    id: "striker-follow-up",
    name: "Striker Follow-Up Sequence",
    category: "sales",
    description:
      "Use when the user wants to draft follow-up emails after a sales call — post-discovery, post-demo, re-engagement sequences. Triggered by '/striker' follow-up sequence.",
    tools: ["web_search", "lookup_leads", "search_memory", "get_company_profile", "save_content"],
    model: "sonnet",
    maxTurns: 8,
    tags: ["striker", "follow-up", "email", "sequence"],
  },

  // ── Content ────────────────────────────────────────────────────────────────
  {
    id: "linkedin-post",
    name: "LinkedIn Post",
    category: "content",
    description:
      "Use when the user wants to write a LinkedIn post — thought leadership, engagement bait, announcement, or story. Also use when they mention 'LinkedIn,' 'post on LinkedIn,' 'thought leadership post,' or 'professional social media.'",
    tools: ["web_search", "search_memory", "get_company_profile", "save_content"],
    model: "sonnet",
    maxTurns: 6,
    tags: ["linkedin", "social", "thought-leadership"],
  },
  {
    id: "social-content",
    name: "Social Content",
    category: "content",
    description:
      "Use when the user wants to create social media content for Twitter/X, Instagram, TikTok, Facebook, or multi-platform campaigns. Also use when they mention 'tweet,' 'thread,' 'reel,' 'social media calendar,' or 'content plan.'",
    tools: ["web_search", "search_memory", "get_company_profile", "save_content"],
    model: "sonnet",
    maxTurns: 6,
    tags: ["social", "twitter", "content"],
  },
  {
    id: "blog-outline",
    name: "Blog Outline",
    category: "content",
    description:
      "Use when the user wants to create a blog post outline, article structure, long-form content plan, or SEO content brief. Also use when they mention 'blog post,' 'article,' 'content brief,' 'SEO content,' or 'long-form.'",
    tools: ["web_search", "web_search_multiple", "scrape_url", "search_memory", "save_content"],
    model: "sonnet",
    maxTurns: 8,
    tags: ["blog", "content", "writing"],
  },

  // ── Ops ────────────────────────────────────────────────────────────────────
  {
    id: "pipeline-review",
    name: "Pipeline Review",
    category: "ops",
    description:
      "Use when the user wants a summary or analysis of their sales pipeline, deal health, forecast accuracy, or stage-by-stage breakdown. Also use when they mention 'pipeline,' 'deals,' 'forecast,' 'close rate,' 'deal velocity,' or 'stuck deals.'",
    tools: ["lookup_leads", "get_pipeline_stats", "search_memory", "calculate"],
    model: "sonnet",
    maxTurns: 8,
    tags: ["pipeline", "deals", "forecast"],
  },
  {
    id: "morning-briefing",
    name: "Morning Briefing",
    category: "ops",
    description:
      "Use when the user wants a daily briefing, status update, or summary of what needs attention today. Also use when they mention 'morning briefing,' 'daily update,' 'what's happening today,' 'priorities,' or 'start my day.'",
    tools: ["lookup_leads", "get_pipeline_stats", "search_memory", "web_search"],
    model: "haiku",
    maxTurns: 6,
    tags: ["briefing", "daily", "summary"],
  },

  // ── Design ─────────────────────────────────────────────────────────────────
  {
    id: "canvas-intelligence",
    name: "Canvas Intelligence",
    category: "design",
    description:
      "Use when the user wants to create a visual deliverable, canvas, chart, infographic, dashboard, comparison table, SWOT, funnel, timeline, carousel, or any structured visual output. Also use when they say 'show me,' 'visualize,' 'create a canvas,' 'build a chart,' or 'make an infographic.'",
    tools: ["web_search", "web_search_multiple", "scrape_url", "search_memory", "get_company_profile", "save_content", "calculate"],
    model: "sonnet",
    maxTurns: 10,
    tags: ["design", "canvas", "visual"],
  },
];

// ─── Loader ──────────────────────────────────────────────────────────────────

const SKILLS_DIR = path.join(process.cwd(), "src", "lib", "skills");

/**
 * Parse YAML frontmatter from a SKILL.md file.
 * Returns { frontmatter, content } where content is everything after the second ---.
 */
function parseFrontmatter(raw: string): { frontmatter: Record<string, string>; content: string } {
  const lines = raw.split("\n");
  if (lines[0]?.trim() !== "---") {
    return { frontmatter: {}, content: raw };
  }

  let endIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === "---") {
      endIndex = i;
      break;
    }
  }

  if (endIndex === -1) {
    return { frontmatter: {}, content: raw };
  }

  // Simple YAML parser for flat key: value pairs
  const frontmatter: Record<string, string> = {};
  for (let i = 1; i < endIndex; i++) {
    const match = lines[i]?.match(/^(\w[\w-]*):\s*(.*)$/);
    if (match) {
      frontmatter[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }

  const content = lines.slice(endIndex + 1).join("\n").trim();
  return { frontmatter, content };
}

/**
 * Load a full Skill by ID — reads the SKILL.md file from disk, parses it,
 * and merges with manifest metadata.
 */
export function loadSkill(id: string): Skill {
  const meta = SKILL_MANIFEST.find((s) => s.id === id);
  if (!meta) {
    throw new Error(`Skill not found in manifest: ${id}`);
  }

  const filePath = path.join(SKILLS_DIR, meta.category, id, "SKILL.md");

  let raw: string;
  try {
    raw = fs.readFileSync(filePath, "utf-8");
  } catch (err) {
    throw new Error(
      `Failed to read skill file at ${filePath}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const { frontmatter, content } = parseFrontmatter(raw);

  // Frontmatter can override manifest values, but manifest is the source of truth
  // for tools, model, maxTurns. Frontmatter is primarily for SKILL.md self-documentation.
  return {
    ...meta,
    // Allow frontmatter to provide name/description overrides if present
    name: frontmatter.name || meta.name,
    description: frontmatter.description || meta.description,
    content,
  };
}

// ─── Query Helpers ───────────────────────────────────────────────────────────

/**
 * Returns lightweight routing table for chat intent detection.
 * Used by the router to decide which skill to invoke.
 */
export function getSkillRoutes(): SkillRoute[] {
  return SKILL_MANIFEST.map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    description: s.description,
  }));
}

/**
 * Filter skills by category.
 */
export function getSkillsByCategory(category: SkillCategory): SkillMeta[] {
  return SKILL_MANIFEST.filter((s) => s.category === category);
}
