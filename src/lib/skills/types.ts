/**
 * Skill Types — The contract every skill follows.
 *
 * Architecture:
 * - Skills are SKILL.md files (markdown) loaded at runtime
 * - Frontmatter (YAML) contains metadata + trigger conditions
 * - Body contains the full prompt (persona, methodology, quality gate)
 * - Skills declare which tools they need; engine injects only those
 * - Skills run as sub-agents: fresh context, parallel execution, report back
 */

// ─── Skill Definition (parsed from SKILL.md frontmatter) ────────────────────

export interface SkillMeta {
  /** Unique identifier, kebab-case (e.g. 'competitive-analysis') */
  id: string;
  /** Human-readable name */
  name: string;
  /** Category for organization */
  category: SkillCategory;
  /**
   * Trigger description — ONLY describes WHEN to use this skill.
   * Must start with "Use when..." or similar.
   * NEVER summarizes the workflow (Claude follows description instead of reading full skill).
   */
  description: string;
  /** Which tools this skill can access (subset of all available) */
  tools: ToolName[];
  /** Model to run on — skills choose their own model based on task complexity */
  model: string;
  /** Max tool-use loop turns */
  maxTurns: number;
  /** Author (for marketplace) */
  author?: string;
  /** Version string */
  version?: string;
  /** License */
  license?: string;
  /** Tags for search/filtering */
  tags?: string[];
}

export type SkillCategory =
  | "research"
  | "lead-gen"
  | "sales"
  | "content"
  | "ops"
  | "design";

// ─── Full Skill (meta + loaded content) ─────────────────────────────────────

export interface Skill extends SkillMeta {
  /** The full SKILL.md body (markdown), used as system prompt */
  content: string;
}

// ─── Tool Names (what skills can request) ────────────────────────────────────

export type ToolName =
  // Research tools
  | "web_search"
  | "web_search_multiple"
  | "scrape_url"
  // Enrichment tools (external APIs)
  | "enrich_lead"
  | "search_people"
  | "search_companies"
  | "verify_email"
  // Data tools (read from Supabase)
  | "search_memory"
  | "lookup_leads"
  | "get_pipeline_stats"
  | "get_company_profile"
  | "calculate"
  // Action tools (write to Supabase)
  | "save_lead"
  | "update_lead"
  | "save_content"
  | "create_task"
  | "update_task"
  // Communication tools (external APIs)
  | "send_email"
  | "send_brevo_email"
  | "create_event"
  // Social / community tools
  | "search_reddit"
  | "get_subreddit_posts"
  | "scrape_reddit"
  // Notion tools
  | "notion_action"
  // Content generation tools
  | "render_slides"
  // System tools (auto-injected for every skill)
  | "log_activity"
  | "save_memory"
  | "delegate_subagents";

/** Tools automatically injected into every skill run */
export const SYSTEM_TOOLS: ToolName[] = ["log_activity", "save_memory", "delegate_subagents"];

// ─── Mission (a skill execution instance) ────────────────────────────────────

export interface Mission {
  id: string;
  userId: string;
  skillId: string;
  objective: string;
  status: MissionStatus;
  /** Orchestrator plan (if multi-step) */
  plan?: MissionPlan;
  /** Results from sub-tasks */
  taskResults: Record<string, MissionTaskResult>;
  tasksTotal: number;
  tasksCompleted: number;
  model: string;
  createdAt: string;
  completedAt?: string;
  /** Final synthesized result */
  result?: string;
  /** Error message if failed */
  error?: string;
}

export type MissionStatus =
  | "running"
  | "complete"
  | "failed";

export interface MissionPlan {
  summary: string;
  subTasks: MissionSubTask[];
}

export interface MissionSubTask {
  id: string;
  instruction: string;
  dependsOn: string[];
}

export interface MissionTaskResult {
  instruction: string;
  result: string;
  status: "pending" | "running" | "complete" | "failed";
  startedAt?: string;
  completedAt?: string;
}

// ─── Memory Types ────────────────────────────────────────────────────────────

export interface MemoryEntry {
  id?: string;
  userId: string;
  agent: string;
  text: string;
  tags: string[];
  metadata?: Record<string, unknown>;
  createdAt?: string;
}

export interface SessionContext {
  /** Layer 1: User profile (always loaded, ~300 tokens) */
  profile: string;
  /** Layer 3: Recent memories (~500 tokens) */
  recentMemories: string;
  /** Layer 3: Pinned/key memories (~200 tokens) */
  keyMemories: string;
}

// ─── Skill Routing (for chat intent detection) ──────────────────────────────

export interface SkillRoute {
  id: string;
  name: string;
  category: SkillCategory;
  /** Short trigger description for the routing table */
  description: string;
}

// ─── Conversation Compression ────────────────────────────────────────────────

export interface CompressedMessage {
  role: "system";
  content: string;
  /** Original message count that was compressed */
  compressedCount: number;
  /** Timestamp of compression */
  compressedAt: string;
}
