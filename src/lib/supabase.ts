import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Browser client — stores auth in cookies so middleware can read it
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);

export type Profile = {
  id: string;
  full_name: string | null;
  business_name: string | null;
  website_url: string | null;
  business_description: string | null;
  icp_description: string | null;
  icp_template: string | null;
  platforms: string[] | null;
  voice_tone: string | null;
  voice_samples: string[] | null;
  company_size: string | null;
  company_stage: string | null;
  industry: string | null;
  strategy: string | null;
  competitors: string[] | null;
  business_profile: Record<string, unknown> | null;
  workspace_code: string | null;
  plan: string;
  onboarding_completed: boolean;
  onboarding_wizard_dismissed: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  credit_balance: number;
  openrouter_key_id: string | null;
  openrouter_api_key: string | null;
  created_at: string;
  updated_at: string;
};

export type CreditTransaction = {
  id: string;
  user_id: string;
  amount: number;
  type: "purchase" | "usage";
  description: string | null;
  stripe_payment_id: string | null;
  created_at: string;
};

export type Integration = {
  id: string;
  user_id: string;
  provider: string;
  api_key_encrypted: string | null;
  status: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type Conversation = {
  id: string;
  user_id: string;
  title: string | null;
  skill_type: string | null;
  department: string | null;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  channel: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type Lead = {
  id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  title: string | null;
  company: string | null;
  company_domain: string | null;
  linkedin_url: string | null;
  company_size: string | null;
  industry: string | null;
  phone?: string | null;
  location: string | null;
  source?: string | null;
  score: number;
  status: string;
  research_summary: string | null;
  enrichment_data: Record<string, unknown> | null;
  outreach_history: Record<string, unknown>[];
  created_at: string;
  updated_at: string;
};

export type Campaign = {
  id: string;
  user_id: string;
  name: string;
  status: string;
  target_description: string | null;
  leads_count: number;
  emails_sent: number;
  opens: number;
  replies: number;
  meetings_booked: number;
  metrics: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type Content = {
  id: string;
  user_id: string;
  title: string | null;
  platform: string | null;
  content_type: string | null;
  body: string | null;
  hook: string | null;
  status: string;
  engagement_prediction: string | null;
  scheduled_date: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type Deal = {
  id: string;
  user_id: string;
  lead_id: string | null;
  company: string | null;
  contact_name: string | null;
  contact_email: string | null;
  value: number | null;
  stage: string;
  probability: number;
  next_action: string | null;
  last_contact_date: string | null;
  notes: string | null;
  loss_reason: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

// ── CRM Advanced Types ───────────────────────────────────────────────────────

export type LeadActivity = {
  id: string;
  user_id: string;
  lead_id: string;
  type: "note" | "email" | "call" | "meeting" | "task" | "status_change" | "score_change" | "enrichment" | "system";
  title: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type DealTask = {
  id: string;
  user_id: string;
  deal_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  completed: boolean;
  priority: "low" | "medium" | "high" | "urgent";
  created_at: string;
  updated_at: string;
};

export type EmailSequence = {
  id: string;
  user_id: string;
  name: string;
  status: "draft" | "active" | "paused" | "completed";
  steps: EmailSequenceStep[];
  enrolled_count: number;
  reply_count: number;
  sender_id?: string | null;
  created_at: string;
  updated_at: string;
};

export type EmailSequenceStep = {
  order: number;
  subject: string;
  body: string;
  delay_days: number;
  type: "email" | "wait" | "condition";
  /** "gmail" or "brevo" — defaults to "brevo" for campaign sequences */
  send_via?: "gmail" | "brevo";
  /** File attachments stored in Supabase Storage (path references) */
  attachments?: EmailStepAttachment[];
};

export type EmailStepAttachment = {
  /** Storage path in Supabase (e.g. "canvas-exports/user-id/lead-magnet.pdf") */
  storage_path: string;
  /** Display filename */
  name: string;
  /** MIME type */
  content_type: string;
  /** Byte size */
  size?: number;
};

export type EmailSequenceEnrollment = {
  id: string;
  user_id: string;
  sequence_id: string;
  lead_id: string;
  current_step: number;
  status: "active" | "completed" | "replied" | "bounced" | "unsubscribed";
  next_send_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LeadSegment = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  filters: SegmentFilter[];
  match_type: "all" | "any";
  lead_count: number;
  created_at: string;
  updated_at: string;
};

export type SegmentFilter = {
  field: string;
  operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "not_contains" | "starts_with" | "in" | "not_in" | "is_null" | "is_not_null";
  value: string | number | string[];
};

export type CrmWorkflow = {
  id: string;
  user_id: string;
  name: string;
  status: "active" | "paused" | "draft";
  trigger: WorkflowTrigger;
  actions: WorkflowAction[];
  run_count: number;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkflowTrigger = {
  type: "lead_created" | "lead_score_changed" | "lead_status_changed" | "deal_stage_changed" | "deal_created" | "task_due" | "email_replied";
  conditions: Record<string, unknown>;
};

export type WorkflowAction = {
  type: "update_lead" | "update_deal" | "create_task" | "send_email" | "add_tag" | "enroll_sequence" | "notify" | "webhook";
  config: Record<string, unknown>;
  order: number;
};

export type Agent = {
  id: string;
  user_id: string;
  name: string;
  agent_type: string;
  status: string;
  schedule: Record<string, unknown> | null;
  tasks_completed: number;
  tasks_assigned: number;
  performance_score: number | null;
  last_active: string | null;
  config: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type ChannelConnection = {
  id: string;
  user_id: string;
  channel: string;
  channel_user_id: string | null;
  channel_username: string | null;
  status: string;
  connected_at: string | null;
  created_at: string;
};

export type GoogleToken = {
  id: string;
  user_id: string;
  access_token: string;
  refresh_token: string;
  token_expiry: string;
  scopes: string;
  google_email: string | null;
  created_at: string;
  updated_at: string;
};

export type UserMemory = {
  id: string;
  user_id: string;
  key: string;
  value: string;
  created_at: string;
  updated_at: string;
};

// Mission Control types

export type McTask = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: "inbox" | "in_progress" | "review" | "done" | "blocked";
  assignee: string | null;
  priority: "P0" | "P1" | "P2";
  created_at: string;
  updated_at: string;
};

export type McActionLog = {
  id: string;
  user_id: string;
  agent: string;
  action: string;
  prediction: string | null;
  category: "outreach" | "content" | "code" | "research" | "other";
  status: "pending" | "success" | "failure" | "partial" | "unknown";
  outcome: string | null;
  lessons_learned: string | null;
  verified_at: string | null;
  auto_verify: { type: string; checkAfterMs: number } | null;
  created_at: string;
};

export type McBuildQueueItem = {
  id: string;
  user_id: string;
  source_id: string;
  title: string;
  description: string;
  priority: "P0" | "P1" | "P2";
  status: "queued" | "in_progress" | "shipped";
  sort_order: number;
  source_section: string | null;
  priority_overridden: boolean;
  status_overridden: boolean;
  created_at: string;
  updated_at: string;
};

export type McMetric = {
  id: string;
  user_id: string;
  key: string;
  value: number;
  updated_at: string;
};

export type McRevenue = {
  id: string;
  user_id: string;
  date: string;
  amount: number;
  product: string;
  source: string;
  stripe_payment_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

// Blueprint & Deployment types

export type BlueprintKnowledgeItem = {
  type: "text" | "file" | "url";
  name: string;
  content: string;
};

export type BlueprintClientVariable = {
  key: string;
  label: string;
  type: "text" | "number" | "boolean" | "select";
  default_value: string;
  required: boolean;
  options?: string[];
};

export type Blueprint = {
  id: string;
  user_id: string;
  name: string;
  description: string;
  icon: string | null;
  color: string | null;
  mission: string;
  role_behavior: string;
  enabled_tools: string[];
  knowledge: BlueprintKnowledgeItem[];
  schedule_defaults: Record<string, unknown>;
  output_rules: string;
  approval_defaults: "none" | "low" | "high" | "all";
  client_variables: BlueprintClientVariable[];
  status: "active" | "archived";
  deployment_count: number;
  created_at: string;
  updated_at: string;
};

export type Deployment = {
  id: string;
  user_id: string;
  blueprint_id: string | null;
  request_id: string | null;
  client_name: string;
  client_email: string | null;
  client_company: string | null;
  variable_overrides: Record<string, string>;
  tool_overrides: string[] | null;
  approval_overrides: string | null;
  schedule_overrides: Record<string, unknown> | null;
  status: "draft" | "active" | "paused" | "depleted" | "archived";
  credits_allocated: number;
  credits_used: number;
  warning_threshold: number;
  depleted_at: string | null;
  payment_link_url: string | null;
  payment_link_label: string;
  share_token: string | null;
  share_token_hash: string | null;
  share_token_active: boolean;
  created_at: string;
  updated_at: string;
};

export type DeploymentWithBlueprint = Deployment & {
  blueprint: Pick<Blueprint, "id" | "name" | "icon" | "color" | "mission"> | null;
};

// Deployment sub-entity types

export type DeploymentOutput = {
  id: string;
  user_id: string;
  deployment_id: string;
  title: string;
  output_type: "text" | "report" | "email_draft" | "spreadsheet" | "file" | "other";
  body: string | null;
  file_url: string | null;
  metadata: Record<string, unknown>;
  requires_approval: boolean;
  approval_status: "none" | "pending" | "approved" | "rejected";
  approved_by: string | null;
  approved_at: string | null;
  approval_note: string | null;
  client_visible: boolean;
  created_at: string;
};

export type DeploymentActivity = {
  id: string;
  user_id: string;
  deployment_id: string;
  actor_type: "operator" | "agent" | "client" | "system";
  actor_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  detail: string;
  metadata: Record<string, unknown>;
  client_visible: boolean;
  created_at: string;
};

export type DeploymentUsageEvent = {
  id: string;
  user_id: string;
  deployment_id: string;
  event_type: "agent_run" | "browser" | "search" | "email" | "other";
  credits_used: number;
  description: string;
  occurred_at: string;
};

export type DeploymentRun = {
  id: string;
  user_id: string;
  deployment_id: string;
  status: "queued" | "running" | "completed" | "failed";
  instruction_compiled: string | null;
  run_prompt: string | null;
  started_at: string | null;
  completed_at: string | null;
  error: string | null;
  credits_used: number;
  created_at: string;
};

export type PortalData = {
  client_name: string;
  client_company: string | null;
  status: string;
  credits_allocated: number;
  credits_used: number;
  warning_threshold: number;
  payment_link_url: string | null;
  payment_link_label: string;
  depleted_at: string | null;
};

// Social Content Platform types

export type SocialAccount = {
  id: string;
  user_id: string;
  provider: string;
  provider_account_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: string | null;
  scopes: string[];
  metadata: Record<string, unknown>;
  status: "active" | "expired" | "revoked" | "error";
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type SocialPost = {
  id: string;
  user_id: string;
  title: string | null;
  body: Record<string, unknown>;
  plain_text: string | null;
  media_urls: string[];
  platforms: string[];
  platform_variants: Record<string, unknown>;
  status: "draft" | "scheduled" | "publishing" | "published" | "failed" | "cancelled";
  scheduled_at: string | null;
  published_at: string | null;
  publish_results: Record<string, unknown>;
  tags: string[];
  set_id: string | null;
  repeat_rule: Record<string, unknown> | null;
  approval_status: "approved" | "pending" | "rejected";
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type PostAnalytics = {
  id: string;
  user_id: string;
  post_id: string;
  platform: string;
  platform_post_id: string | null;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  engagement_rate: number;
  followers_gained: number;
  extra_metrics: Record<string, unknown>;
  measured_at: string;
  created_at: string;
};

export type AccountAnalytics = {
  id: string;
  user_id: string;
  social_account_id: string;
  date: string;
  followers: number;
  following: number;
  posts_count: number;
  impressions: number;
  engagement: number;
  profile_views: number;
  extra_metrics: Record<string, unknown>;
  created_at: string;
};

export type AutomationRule = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  action_type: string;
  action_config: Record<string, unknown>;
  platforms: string[];
  is_active: boolean;
  last_triggered_at: string | null;
  trigger_count: number;
  created_at: string;
  updated_at: string;
};

export type ContentSet = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  post_count: number;
  created_at: string;
  updated_at: string;
};

export type MediaItem = {
  id: string;
  user_id: string;
  file_name: string;
  file_url: string;
  file_type: "image" | "video" | "gif" | "document";
  mime_type: string | null;
  file_size: number | null;
  width: number | null;
  height: number | null;
  thumbnail_url: string | null;
  tags: string[];
  created_at: string;
};
