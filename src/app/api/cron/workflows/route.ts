/**
 * GET /api/cron/workflows
 *
 * Workflow execution engine — called every 5 minutes by ultron-cron-scheduler.
 * Finds events in the last 5 minutes, matches active workflows, runs actions.
 */

import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const cronSecret = process.env.CRON_SECRET!;
const brevoApiKey = process.env.BREVO_API_KEY!;

function getDb() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

interface WorkflowTrigger {
  type: string;
  conditions?: Record<string, unknown>;
}

interface WorkflowAction {
  type: string;
  config?: Record<string, unknown>;
}

interface Workflow {
  id: string;
  user_id: string;
  name: string;
  trigger: WorkflowTrigger;
  actions: WorkflowAction[];
  run_count: number;
}

// ─── Event fetchers ──────────────────────────────────────────────────────────

async function getRecentLeads(db: ReturnType<typeof getDb>, since: string) {
  const { data } = await db
    .from("leads")
    .select("id, user_id, name, email, company, title, industry, score, status, created_at")
    .gte("created_at", since);
  return data || [];
}

async function getRecentlyUpdatedLeads(db: ReturnType<typeof getDb>, since: string) {
  const { data } = await db
    .from("leads")
    .select("id, user_id, name, email, company, title, score, status, updated_at")
    .gte("updated_at", since)
    .lt("created_at", since); // updated but not just created
  return data || [];
}

async function getDueTasks(db: ReturnType<typeof getDb>) {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const { data } = await db
    .from("tasks")
    .select("id, user_id, title, due_at, priority, status, lead_id")
    .lte("due_at", in24h)
    .gte("due_at", now.toISOString())
    .eq("status", "pending");
  return data || [];
}

interface EventLead {
  id: string;
  user_id: string;
  name?: string;
  email?: string;
  company?: string;
  title?: string;
  score?: number;
  status?: string;
  enrichment_data?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

interface EventTask {
  id: string;
  user_id: string;
  title?: string;
  due_at?: string;
  priority?: string;
  status?: string;
  lead_id?: string;
}

// ─── Trigger matching ────────────────────────────────────────────────────────

function matchesTrigger(
  workflow: Workflow,
  events: { leads_created: EventLead[]; leads_updated: EventLead[]; tasks_due: EventTask[] }
): (EventLead | EventTask)[] {
  const { type, conditions } = workflow.trigger;

  switch (type) {
    case "lead_created":
      return events.leads_created.filter(
        (l) => l.user_id === workflow.user_id
      );

    case "lead_score_changed": {
      const minScore = Number(conditions?.min_score ?? 0);
      return events.leads_updated.filter(
        (l) => l.user_id === workflow.user_id && (l.score ?? 0) >= minScore
      );
    }

    case "lead_status_changed": {
      const toStatus = conditions?.to_status as string;
      return events.leads_updated.filter(
        (l) => l.user_id === workflow.user_id && (!toStatus || l.status === toStatus)
      );
    }

    case "task_due":
      return events.tasks_due.filter((t) => t.user_id === workflow.user_id);

    default:
      return [];
  }
}

// ─── Action executors ────────────────────────────────────────────────────────

async function executeAction(
  db: ReturnType<typeof getDb>,
  action: WorkflowAction,
  entity: EventLead | EventTask,
  workflow: Workflow
): Promise<void> {
  const cfg = action.config || {};

  switch (action.type) {
    case "update_lead": {
      if (!entity.id || !cfg.field) break;
      await db.from("leads").update({ [cfg.field as string]: cfg.value }).eq("id", entity.id);
      break;
    }

    case "create_task": {
      const dueAt = new Date();
      dueAt.setDate(dueAt.getDate() + Number(cfg.due_in_days ?? 1));
      await db.from("tasks").insert({
        user_id: workflow.user_id,
        title: cfg.title || "Follow up",
        due_at: dueAt.toISOString(),
        priority: cfg.priority || "medium",
        status: "pending",
        lead_id: entity.id || null,
      });
      break;
    }

    case "send_email": {
      if (!entity.email || !brevoApiKey) break;
      await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoApiKey, "content-type": "application/json" },
        body: JSON.stringify({
          sender: { email: "noreply@51ultron.com", name: "Ultron" },
          to: [{ email: entity.email, name: entity.name || "" }],
          subject: cfg.subject || "Following up",
          htmlContent: cfg.body || "",
        }),
      });
      break;
    }

    case "enroll_sequence": {
      const sequenceId = cfg.sequence_id as string;
      if (!sequenceId || !entity.id) break;
      const { data: existing } = await db
        .from("crm_sequence_enrollments")
        .select("id")
        .eq("lead_id", entity.id)
        .eq("sequence_id", sequenceId)
        .eq("status", "active")
        .limit(1);
      if (!existing?.length) {
        await db.from("crm_sequence_enrollments").insert({
          user_id: workflow.user_id,
          sequence_id: sequenceId,
          lead_id: entity.id,
          status: "active",
          current_step: 0,
        });
      }
      break;
    }

    case "add_tag": {
      const tag = cfg.tag as string;
      if (!entity.id || !tag) break;
      const { data: lead } = await db.from("leads").select("enrichment_data").eq("id", entity.id).single();
      const enrichment = lead?.enrichment_data || {};
      const tags: string[] = enrichment.tags || [];
      if (!tags.includes(tag)) {
        await db.from("leads").update({ enrichment_data: { ...enrichment, tags: [...tags, tag] } }).eq("id", entity.id);
      }
      break;
    }

    case "webhook": {
      const url = cfg.url as string;
      if (!url) break;
      await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workflow_id: workflow.id, entity }),
      }).catch(() => {});
      break;
    }

    default:
      break;
  }
}

// ─── Route handler ──────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const since = new Date(Date.now() - 6 * 60 * 1000).toISOString(); // 6 min window

  const [leads_created, leads_updated, tasks_due] = await Promise.all([
    getRecentLeads(db, since),
    getRecentlyUpdatedLeads(db, since),
    getDueTasks(db),
  ]);

  const events = { leads_created, leads_updated, tasks_due };

  const { data: workflows } = await db
    .from("crm_workflows")
    .select("id, user_id, name, trigger, actions, run_count")
    .eq("status", "active");

  if (!workflows?.length) {
    return Response.json({ ok: true, workflows_checked: 0, triggers_fired: 0, actions_executed: 0 });
  }

  let triggers_fired = 0;
  let actions_executed = 0;

  for (const workflow of workflows as Workflow[]) {
    try {
      const matched = matchesTrigger(workflow, events);
      if (!matched.length) continue;

      for (const entity of matched) {
        triggers_fired++;
        let actionsOk = 0;

        for (const action of workflow.actions || []) {
          try {
            await executeAction(db, action, entity, workflow);
            actionsOk++;
            actions_executed++;
          } catch (e) {
            console.error(`[cron/workflows] action ${action.type} failed:`, e);
          }
        }

        await db.from("crm_workflow_runs").insert({
          workflow_id: workflow.id,
          user_id: workflow.user_id,
          trigger_data: { type: workflow.trigger.type, entity_id: entity.id },
          status: "completed",
          actions_completed: actionsOk,
        });
      }

      await db
        .from("crm_workflows")
        .update({ run_count: (workflow.run_count || 0) + matched.length, last_run_at: new Date().toISOString() })
        .eq("id", workflow.id);
    } catch (e) {
      console.error(`[cron/workflows] workflow ${workflow.id} failed:`, e);
      await db.from("crm_workflow_runs").insert({
        workflow_id: workflow.id,
        user_id: workflow.user_id,
        trigger_data: {},
        status: "failed",
        actions_completed: 0,
        error: String((e as Error).message ?? e),
      });
    }
  }

  return Response.json({ ok: true, workflows_checked: workflows.length, triggers_fired, actions_executed });
}
