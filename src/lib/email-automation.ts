/**
 * Email automation primitives (ported from inbox-zero, minimum viable).
 *
 * Three independent pieces:
 *   1. Sender groups + matcher  — classify senders (newsletter, cold, vendor, etc.)
 *   2. Execution history        — log every automation run for audit + user review
 *   3. Scheduled actions queue  — pending approvals + delayed/scheduled work
 *
 * Provider-agnostic: callers pass in the raw email (from/domain/subject) and
 * receive group ids or action records. Actual execution (archive via Gmail API,
 * send via Brevo, etc.) is the caller's job — we just track state.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

// ── Types ─────────────────────────────────────────────────────────────────

export type GroupKind =
  | "custom"
  | "newsletter"
  | "cold_email"
  | "receipt"
  | "notification"
  | "vendor"
  | "internal"
  | "auto";

export type MatchType = "email" | "domain" | "pattern" | "subject";
export type ItemSource =
  | "manual"
  | "ai"
  | "unsubscribe_header"
  | "imported"
  | "inferred";

export interface SenderGroup {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string | null;
  kind: GroupKind;
  created_at: string;
  updated_at: string;
}

export interface SenderGroupItem {
  id: string;
  group_id: string;
  user_id: string;
  match_type: MatchType;
  value: string;
  exclude: boolean;
  source: ItemSource;
  reason: string | null;
  created_at: string;
}

export type TriggerType =
  | "email_received"
  | "email_sent"
  | "schedule"
  | "manual"
  | "webhook"
  | "ai_classify";

export type ExecutedRuleStatus =
  | "pending_approval"
  | "approved"
  | "executed"
  | "error"
  | "skipped"
  | "rolled_back";

export interface RuleAction {
  type: string; // 'archive' | 'label' | 'reply' | 'unsubscribe' | 'forward' | 'draft' | custom
  [k: string]: unknown;
}

export interface ExecutedRule {
  id: string;
  user_id: string;
  rule_id: string | null;
  rule_name: string;
  rule_snapshot: Record<string, unknown> | null;
  trigger_type: TriggerType;
  subject_kind: string | null;
  subject_id: string | null;
  subject_summary: string | null;
  match_metadata: Record<string, unknown> | null;
  actions: RuleAction[];
  status: ExecutedRuleStatus;
  error_message: string | null;
  executed_at: string;
}

export type ScheduledActionStatus =
  | "pending"
  | "approved"
  | "executing"
  | "executed"
  | "cancelled"
  | "error";

export interface ScheduledAction {
  id: string;
  user_id: string;
  action_type: string;
  action_payload: Record<string, unknown>;
  source_rule_id: string | null;
  source_executed_rule_id: string | null;
  subject_kind: string | null;
  subject_id: string | null;
  description: string | null;
  scheduled_for: string | null;
  status: ScheduledActionStatus;
  requires_approval: boolean;
  approved_at: string | null;
  executed_at: string | null;
  error_message: string | null;
  retries: number;
  max_retries: number;
  created_at: string;
  updated_at: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. SENDER GROUPS + MATCHER
// ═══════════════════════════════════════════════════════════════════════════

export async function createSenderGroup(
  admin: SupabaseClient,
  userId: string,
  opts: { name: string; description?: string; color?: string; kind?: GroupKind }
): Promise<SenderGroup> {
  const { data, error } = await admin
    .from("sender_groups")
    .insert({
      user_id: userId,
      name: opts.name,
      description: opts.description || null,
      color: opts.color || null,
      kind: opts.kind || "custom",
    })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to create group: ${error.message}`);
  return data as SenderGroup;
}

export async function listSenderGroups(
  admin: SupabaseClient,
  userId: string
): Promise<(SenderGroup & { item_count: number })[]> {
  const { data, error } = await admin
    .from("sender_groups")
    .select("*, sender_group_items(count)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to list groups: ${error.message}`);
  return (data || []).map((g: Record<string, unknown>) => ({
    ...(g as unknown as SenderGroup),
    item_count:
      (g.sender_group_items as { count: number }[] | undefined)?.[0]?.count ?? 0,
  }));
}

export async function addSenderToGroup(
  admin: SupabaseClient,
  userId: string,
  groupId: string,
  opts: {
    matchType: MatchType;
    value: string;
    exclude?: boolean;
    source?: ItemSource;
    reason?: string;
  }
): Promise<SenderGroupItem> {
  const { data, error } = await admin
    .from("sender_group_items")
    .insert({
      group_id: groupId,
      user_id: userId,
      match_type: opts.matchType,
      value: opts.value.trim(),
      exclude: !!opts.exclude,
      source: opts.source || "manual",
      reason: opts.reason || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to add sender: ${error.message}`);
  return data as SenderGroupItem;
}

export async function removeSenderGroupItem(
  admin: SupabaseClient,
  userId: string,
  itemId: string
): Promise<void> {
  await admin
    .from("sender_group_items")
    .delete()
    .eq("id", itemId)
    .eq("user_id", userId);
}

export async function deleteSenderGroup(
  admin: SupabaseClient,
  userId: string,
  groupId: string
): Promise<void> {
  await admin
    .from("sender_groups")
    .delete()
    .eq("id", groupId)
    .eq("user_id", userId);
}

/** Incoming email signal we try to match against groups. */
export interface SenderSignal {
  from: string;   // "Foo Bar <foo@bar.com>" OR "foo@bar.com"
  subject?: string;
}

export interface GroupMatch {
  groupId: string;
  groupName: string;
  kind: GroupKind;
  matchedItemId: string;
  matchedBy: MatchType;
  matchedValue: string;
}

/**
 * Match a sender against all of a user's groups.
 * Returns all matched groups (a sender can belong to multiple).
 * Honors `exclude` items (they PREVENT matching even if another item matches).
 */
export async function matchSenderToGroups(
  admin: SupabaseClient,
  userId: string,
  signal: SenderSignal
): Promise<GroupMatch[]> {
  const email = extractEmail(signal.from);
  if (!email) return [];
  const domain = email.split("@")[1]?.toLowerCase() || "";
  const subject = (signal.subject || "").toLowerCase();

  // Load all user's group items + groups (one query)
  const { data: items } = await admin
    .from("sender_group_items")
    .select("*, sender_groups!inner(id, name, kind)")
    .eq("user_id", userId);

  if (!items || items.length === 0) return [];

  // Per-group: find positive matches AND whether any exclude fires
  const byGroup = new Map<
    string,
    { excluded: boolean; match: GroupMatch | null; name: string; kind: GroupKind }
  >();

  for (const raw of items) {
    const item = raw as unknown as SenderGroupItem & {
      sender_groups: { id: string; name: string; kind: GroupKind };
    };
    const g = item.sender_groups;
    const bucket =
      byGroup.get(g.id) ||
      { excluded: false, match: null as GroupMatch | null, name: g.name, kind: g.kind };

    const hit = itemMatches(item, email, domain, subject);
    if (hit) {
      if (item.exclude) bucket.excluded = true;
      else if (!bucket.match)
        bucket.match = {
          groupId: g.id,
          groupName: g.name,
          kind: g.kind,
          matchedItemId: item.id,
          matchedBy: item.match_type,
          matchedValue: item.value,
        };
    }
    byGroup.set(g.id, bucket);
  }

  const result: GroupMatch[] = [];
  byGroup.forEach((b) => {
    if (b.match && !b.excluded) result.push(b.match);
  });
  return result;
}

function extractEmail(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).toLowerCase().trim();
}

function itemMatches(
  item: SenderGroupItem,
  email: string,
  domain: string,
  subject: string
): boolean {
  const v = item.value.toLowerCase().trim();
  switch (item.match_type) {
    case "email":
      return email === v;
    case "domain":
      return domain === v || domain.endsWith(`.${v}`);
    case "pattern":
      try {
        return new RegExp(item.value, "i").test(email);
      } catch {
        return false;
      }
    case "subject":
      return subject.includes(v);
    default:
      return false;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. EXECUTION HISTORY LOG
// ═══════════════════════════════════════════════════════════════════════════

export interface LogExecutionInput {
  userId: string;
  ruleId?: string;
  ruleName: string;
  ruleSnapshot?: Record<string, unknown>;
  triggerType: TriggerType;
  subjectKind?: string;
  subjectId?: string;
  subjectSummary?: string;
  matchMetadata?: Record<string, unknown>;
  actions: RuleAction[];
  status?: ExecutedRuleStatus;
  errorMessage?: string;
}

export async function logRuleExecution(
  admin: SupabaseClient,
  input: LogExecutionInput
): Promise<ExecutedRule> {
  const { data, error } = await admin
    .from("executed_rules")
    .insert({
      user_id: input.userId,
      rule_id: input.ruleId || null,
      rule_name: input.ruleName,
      rule_snapshot: input.ruleSnapshot || null,
      trigger_type: input.triggerType,
      subject_kind: input.subjectKind || null,
      subject_id: input.subjectId || null,
      subject_summary: input.subjectSummary || null,
      match_metadata: input.matchMetadata || null,
      actions: input.actions,
      status: input.status || "executed",
      error_message: input.errorMessage || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to log execution: ${error.message}`);
  return data as ExecutedRule;
}

export async function updateExecutionStatus(
  admin: SupabaseClient,
  executedRuleId: string,
  patch: { status?: ExecutedRuleStatus; errorMessage?: string | null }
): Promise<void> {
  const updates: Record<string, unknown> = {};
  if (patch.status) updates.status = patch.status;
  if (patch.errorMessage !== undefined)
    updates.error_message = patch.errorMessage;
  if (Object.keys(updates).length === 0) return;
  await admin.from("executed_rules").update(updates).eq("id", executedRuleId);
}

export async function listExecutions(
  admin: SupabaseClient,
  userId: string,
  opts: {
    status?: ExecutedRuleStatus;
    triggerType?: TriggerType;
    ruleId?: string;
    limit?: number;
    since?: Date;
  } = {}
): Promise<ExecutedRule[]> {
  let q = admin
    .from("executed_rules")
    .select("*")
    .eq("user_id", userId)
    .order("executed_at", { ascending: false })
    .limit(opts.limit || 50);
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.triggerType) q = q.eq("trigger_type", opts.triggerType);
  if (opts.ruleId) q = q.eq("rule_id", opts.ruleId);
  if (opts.since) q = q.gte("executed_at", opts.since.toISOString());
  const { data, error } = await q;
  if (error) throw new Error(`Failed to list executions: ${error.message}`);
  return (data || []) as ExecutedRule[];
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. SCHEDULED / PENDING ACTIONS QUEUE
// ═══════════════════════════════════════════════════════════════════════════

export interface ScheduleActionInput {
  userId: string;
  actionType: string;
  actionPayload: Record<string, unknown>;
  sourceRuleId?: string;
  sourceExecutedRuleId?: string;
  subjectKind?: string;
  subjectId?: string;
  description?: string;
  scheduledFor?: Date;
  requiresApproval?: boolean;
  maxRetries?: number;
}

export async function scheduleAction(
  admin: SupabaseClient,
  input: ScheduleActionInput
): Promise<ScheduledAction> {
  const { data, error } = await admin
    .from("scheduled_actions")
    .insert({
      user_id: input.userId,
      action_type: input.actionType,
      action_payload: input.actionPayload,
      source_rule_id: input.sourceRuleId || null,
      source_executed_rule_id: input.sourceExecutedRuleId || null,
      subject_kind: input.subjectKind || null,
      subject_id: input.subjectId || null,
      description: input.description || null,
      scheduled_for: input.scheduledFor ? input.scheduledFor.toISOString() : null,
      requires_approval: !!input.requiresApproval,
      max_retries: input.maxRetries ?? 3,
    })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to schedule action: ${error.message}`);
  return data as ScheduledAction;
}

export async function listPendingActions(
  admin: SupabaseClient,
  userId: string,
  opts: {
    requiresApproval?: boolean;
    status?: ScheduledActionStatus;
    limit?: number;
  } = {}
): Promise<ScheduledAction[]> {
  let q = admin
    .from("scheduled_actions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(opts.limit || 50);
  if (opts.status) q = q.eq("status", opts.status);
  else q = q.in("status", ["pending", "approved"]);
  if (opts.requiresApproval !== undefined)
    q = q.eq("requires_approval", opts.requiresApproval);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to list pending: ${error.message}`);
  return (data || []) as ScheduledAction[];
}

/** Fetch actions ready to execute (status=approved OR (pending AND !requires_approval), past scheduled_for). */
export async function fetchDueActions(
  admin: SupabaseClient,
  opts: { userId?: string; limit?: number } = {}
): Promise<ScheduledAction[]> {
  const now = new Date().toISOString();
  let q = admin
    .from("scheduled_actions")
    .select("*")
    .or(
      "status.eq.approved,and(status.eq.pending,requires_approval.eq.false)"
    )
    .or(`scheduled_for.is.null,scheduled_for.lte.${now}`)
    .lt("retries", 3) // skip exhausted
    .limit(opts.limit || 100);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to fetch due: ${error.message}`);
  return (data || []) as ScheduledAction[];
}

export async function approveAction(
  admin: SupabaseClient,
  userId: string,
  actionId: string
): Promise<void> {
  const { error } = await admin
    .from("scheduled_actions")
    .update({ status: "approved", approved_at: new Date().toISOString() })
    .eq("id", actionId)
    .eq("user_id", userId)
    .eq("status", "pending");
  if (error) throw new Error(`Failed to approve: ${error.message}`);
}

export async function cancelAction(
  admin: SupabaseClient,
  userId: string,
  actionId: string
): Promise<void> {
  const { error } = await admin
    .from("scheduled_actions")
    .update({ status: "cancelled" })
    .eq("id", actionId)
    .eq("user_id", userId)
    .in("status", ["pending", "approved"]);
  if (error) throw new Error(`Failed to cancel: ${error.message}`);
}

export async function markActionExecuting(
  admin: SupabaseClient,
  actionId: string
): Promise<void> {
  await admin
    .from("scheduled_actions")
    .update({ status: "executing" })
    .eq("id", actionId)
    .eq("status", "approved");
}

export async function markActionExecuted(
  admin: SupabaseClient,
  actionId: string
): Promise<void> {
  await admin
    .from("scheduled_actions")
    .update({ status: "executed", executed_at: new Date().toISOString() })
    .eq("id", actionId);
}

export async function markActionError(
  admin: SupabaseClient,
  actionId: string,
  message: string
): Promise<void> {
  // increment retries; if under max, keep as approved to retry; else mark error
  const { data } = await admin
    .from("scheduled_actions")
    .select("retries, max_retries")
    .eq("id", actionId)
    .maybeSingle();

  const retries = (data?.retries || 0) + 1;
  const maxRetries = data?.max_retries || 3;
  const finalStatus = retries >= maxRetries ? "error" : "approved";

  await admin
    .from("scheduled_actions")
    .update({
      retries,
      error_message: message,
      status: finalStatus,
    })
    .eq("id", actionId);
}

// ═══════════════════════════════════════════════════════════════════════════
// Convenience: end-to-end "run a rule + schedule its actions"
// ═══════════════════════════════════════════════════════════════════════════

export interface RunRuleInput {
  userId: string;
  ruleName: string;
  ruleId?: string;
  triggerType: TriggerType;
  subjectKind?: string;
  subjectId?: string;
  subjectSummary?: string;
  matchMetadata?: Record<string, unknown>;
  actions: RuleAction[];
  /** If true, log as pending_approval and queue each action with requires_approval=true */
  requiresApproval?: boolean;
  /** If set, queue actions for future execution instead of immediate */
  scheduleFor?: Date;
}

/**
 * Convenience helper: log an execution AND queue each of its actions.
 * Returns the executed_rule and the scheduled action rows.
 */
export async function runRule(
  admin: SupabaseClient,
  input: RunRuleInput
): Promise<{ executedRule: ExecutedRule; scheduled: ScheduledAction[] }> {
  const executedRule = await logRuleExecution(admin, {
    userId: input.userId,
    ruleId: input.ruleId,
    ruleName: input.ruleName,
    triggerType: input.triggerType,
    subjectKind: input.subjectKind,
    subjectId: input.subjectId,
    subjectSummary: input.subjectSummary,
    matchMetadata: input.matchMetadata,
    actions: input.actions,
    status: input.requiresApproval ? "pending_approval" : "executed",
  });

  const scheduled: ScheduledAction[] = [];
  for (const action of input.actions) {
    const sa = await scheduleAction(admin, {
      userId: input.userId,
      actionType: action.type,
      actionPayload: action,
      sourceRuleId: input.ruleId,
      sourceExecutedRuleId: executedRule.id,
      subjectKind: input.subjectKind,
      subjectId: input.subjectId,
      description: `${action.type} for ${input.subjectSummary || "email"}`,
      scheduledFor: input.scheduleFor,
      requiresApproval: input.requiresApproval,
    });
    scheduled.push(sa);
  }

  return { executedRule, scheduled };
}
