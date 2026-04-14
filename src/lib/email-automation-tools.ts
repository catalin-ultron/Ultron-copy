/**
 * Email automation chat tools — expose sender groups, history log, and
 * pending-actions queue to Ultron.
 *
 * Wire into chat-tools.ts:
 *   import { EMAIL_AUTOMATION_TOOLS, executeEmailAutomationTool } from "@/lib/email-automation-tools";
 *   ...EMAIL_AUTOMATION_TOOLS in CHAT_TOOLS
 *   case "email_groups_manage":
 *   case "email_automation_history":
 *   case "email_pending_actions":
 *     return executeEmailAutomationTool(name, args, ctx);
 */

import type { ToolContext } from "@/lib/chat-tools";
import {
  createSenderGroup,
  listSenderGroups,
  addSenderToGroup,
  removeSenderGroupItem,
  deleteSenderGroup,
  matchSenderToGroups,
  listExecutions,
  listPendingActions,
  approveAction,
  cancelAction,
  type GroupKind,
  type MatchType,
  type ExecutedRuleStatus,
  type TriggerType,
} from "@/lib/email-automation";

export const EMAIL_AUTOMATION_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "email_groups_manage",
      description:
        "Manage sender groups — categories of email senders (newsletters, cold emails, vendors, etc.) used by rules to bulk-classify or act on incoming mail. Actions: list, create, add_sender, remove_sender, delete_group, test_sender (check which groups a sender belongs to).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: [
              "list",
              "create",
              "add_sender",
              "remove_sender",
              "delete_group",
              "test_sender",
            ],
          },
          group_id: { type: "string", description: "Group ID (for add_sender/remove_sender/delete_group)." },
          name: { type: "string", description: "Group name (for create)." },
          description: { type: "string", description: "Group description (for create)." },
          kind: {
            type: "string",
            enum: [
              "custom",
              "newsletter",
              "cold_email",
              "receipt",
              "notification",
              "vendor",
              "internal",
              "auto",
            ],
            description: "Group kind (for create).",
          },
          match_type: {
            type: "string",
            enum: ["email", "domain", "pattern", "subject"],
            description: "How to match (for add_sender).",
          },
          value: {
            type: "string",
            description: "The match value — full email, domain, regex, or subject substring (for add_sender).",
          },
          exclude: {
            type: "boolean",
            description: "If true, this item EXCLUDES the sender from the group.",
          },
          item_id: { type: "string", description: "Group item ID (for remove_sender)." },
          // test_sender
          from: {
            type: "string",
            description: "Sender to test (for test_sender), e.g. 'foo@bar.com' or 'Foo <foo@bar.com>'.",
          },
          subject: { type: "string", description: "Optional subject for test_sender." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "email_automation_history",
      description:
        "View the log of automation rules that have executed — what ran, on which email, whether it succeeded, and why it matched. Use this to audit automations or review recent activity.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: [
              "pending_approval",
              "approved",
              "executed",
              "error",
              "skipped",
              "rolled_back",
            ],
            description: "Filter by status.",
          },
          trigger_type: {
            type: "string",
            enum: [
              "email_received",
              "email_sent",
              "schedule",
              "manual",
              "webhook",
              "ai_classify",
            ],
            description: "Filter by trigger type.",
          },
          limit: {
            type: "number",
            description: "Max rows to return (default: 20, max: 100).",
          },
          since_hours: {
            type: "number",
            description: "Only rows from the last N hours.",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "email_pending_actions",
      description:
        "Manage the queue of pending or scheduled email actions — actions waiting for user approval, or scheduled for future execution. Actions: list, approve, cancel. Use this to review what Ultron is about to do on the user's behalf.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "approve", "cancel"],
          },
          action_id: {
            type: "string",
            description: "Scheduled action ID (for approve/cancel).",
          },
          only_awaiting_approval: {
            type: "boolean",
            description: "For list: only show items awaiting user approval.",
          },
          limit: { type: "number", description: "Max rows (default: 20)." },
        },
        required: ["action"],
      },
    },
  },
];

export async function executeEmailAutomationTool(
  name: string,
  args: Record<string, unknown>,
  ctx?: ToolContext
): Promise<string> {
  if (!ctx) return "Internal error: no database context.";

  switch (name) {
    case "email_groups_manage":
      return handleGroupsManage(args, ctx);
    case "email_automation_history":
      return handleHistory(args, ctx);
    case "email_pending_actions":
      return handlePending(args, ctx);
    default:
      return `Unknown email automation tool: ${name}`;
  }
}

async function handleGroupsManage(
  args: Record<string, unknown>,
  ctx: ToolContext
): Promise<string> {
  const action = (args.action as string) || "list";
  try {
    switch (action) {
      case "list": {
        const groups = await listSenderGroups(ctx.supabase, ctx.userId);
        if (groups.length === 0)
          return "No sender groups yet. Use action 'create' to add one.";
        return `Sender groups (${groups.length}):\n${groups
          .map(
            (g) =>
              `\u2022 [${g.id.slice(0, 8)}] ${g.name} (${g.kind}) \u2014 ${g.item_count} sender${g.item_count === 1 ? "" : "s"}${g.description ? ` \u2014 ${g.description}` : ""}`
          )
          .join("\n")}`;
      }

      case "create": {
        const groupName = args.name as string;
        if (!groupName) return "Error: name is required.";
        const g = await createSenderGroup(ctx.supabase, ctx.userId, {
          name: groupName,
          description: args.description as string | undefined,
          kind: (args.kind as GroupKind) || "custom",
        });
        return `Created group "${g.name}" (${g.kind}). ID: ${g.id}`;
      }

      case "add_sender": {
        const groupId = args.group_id as string;
        const matchType = args.match_type as MatchType;
        const value = args.value as string;
        if (!groupId || !matchType || !value)
          return "Error: group_id, match_type, and value are required.";
        const item = await addSenderToGroup(ctx.supabase, ctx.userId, groupId, {
          matchType,
          value,
          exclude: !!args.exclude,
          source: "manual",
        });
        return `Added ${matchType}="${value}"${args.exclude ? " (EXCLUDE)" : ""} to group ${groupId.slice(0, 8)}. Item ID: ${item.id}`;
      }

      case "remove_sender": {
        const itemId = args.item_id as string;
        if (!itemId) return "Error: item_id is required.";
        await removeSenderGroupItem(ctx.supabase, ctx.userId, itemId);
        return `Removed item ${itemId.slice(0, 8)}.`;
      }

      case "delete_group": {
        const groupId = args.group_id as string;
        if (!groupId) return "Error: group_id is required.";
        await deleteSenderGroup(ctx.supabase, ctx.userId, groupId);
        return `Deleted group ${groupId.slice(0, 8)} (and all its sender items).`;
      }

      case "test_sender": {
        const from = args.from as string;
        if (!from) return "Error: from is required.";
        const matches = await matchSenderToGroups(ctx.supabase, ctx.userId, {
          from,
          subject: args.subject as string | undefined,
        });
        if (matches.length === 0)
          return `"${from}" matches no groups.`;
        return `"${from}" matches:\n${matches
          .map(
            (m) =>
              `\u2022 ${m.groupName} (${m.kind}) \u2014 matched by ${m.matchedBy}="${m.matchedValue}"`
          )
          .join("\n")}`;
      }

      default:
        return `Unknown action: ${action}`;
    }
  } catch (err) {
    return `Failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleHistory(
  args: Record<string, unknown>,
  ctx: ToolContext
): Promise<string> {
  try {
    const limit = Math.min(Number(args.limit) || 20, 100);
    const sinceHours = Number(args.since_hours);
    const since = sinceHours
      ? new Date(Date.now() - sinceHours * 3_600_000)
      : undefined;

    const rows = await listExecutions(ctx.supabase, ctx.userId, {
      status: args.status as ExecutedRuleStatus | undefined,
      triggerType: args.trigger_type as TriggerType | undefined,
      limit,
      since,
    });

    if (rows.length === 0) return "No automation executions match those filters.";

    return `Automation history (${rows.length}):\n${rows
      .map((r) => {
        const actionSummary = r.actions
          .map((a) => a.type)
          .slice(0, 3)
          .join(",");
        const when = new Date(r.executed_at).toISOString();
        return `\u2022 [${r.id.slice(0, 8)}] ${when} \u2014 ${r.rule_name} \u2014 ${r.trigger_type} \u2014 ${r.status}${r.subject_summary ? ` \u2014 ${r.subject_summary}` : ""}${actionSummary ? ` [${actionSummary}]` : ""}${r.error_message ? ` ERROR: ${r.error_message}` : ""}`;
      })
      .join("\n")}`;
  } catch (err) {
    return `Failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handlePending(
  args: Record<string, unknown>,
  ctx: ToolContext
): Promise<string> {
  const action = (args.action as string) || "list";
  try {
    switch (action) {
      case "list": {
        const rows = await listPendingActions(ctx.supabase, ctx.userId, {
          requiresApproval: (args.only_awaiting_approval as boolean) || undefined,
          limit: Number(args.limit) || 20,
        });
        if (rows.length === 0) return "No pending actions.";
        return `Pending actions (${rows.length}):\n${rows
          .map(
            (a) =>
              `\u2022 [${a.id.slice(0, 8)}] ${a.action_type}${a.requires_approval ? " (NEEDS APPROVAL)" : ""} \u2014 ${a.status}${a.description ? ` \u2014 ${a.description}` : ""}${a.scheduled_for ? ` \u2014 scheduled for ${a.scheduled_for}` : ""}`
          )
          .join("\n")}`;
      }

      case "approve": {
        const actionId = args.action_id as string;
        if (!actionId) return "Error: action_id is required.";
        await approveAction(ctx.supabase, ctx.userId, actionId);
        return `Approved action ${actionId.slice(0, 8)}. It will execute on the next cron run.`;
      }

      case "cancel": {
        const actionId = args.action_id as string;
        if (!actionId) return "Error: action_id is required.";
        await cancelAction(ctx.supabase, ctx.userId, actionId);
        return `Cancelled action ${actionId.slice(0, 8)}.`;
      }

      default:
        return `Unknown action: ${action}`;
    }
  } catch (err) {
    return `Failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}
