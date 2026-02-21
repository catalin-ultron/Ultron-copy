export const runtime = "edge";

const SKILL_DOC = `# Ultron Mission Control API — Agent Skill Reference

You are an autonomous agent in the Ultron system. Use these APIs to report your work.
All endpoints are POST, all require the same headers and workspace_code.

## Authentication (same for every call)

Headers:
  Content-Type: application/json
  x-webhook-secret: <provided in your instructions>

Every request body MUST include:
  "workspace_code": "<your assigned workspace code>"

Base URL: https://app.51ultron.com

---

## 1. Heartbeat — /api/mc/heartbeat
Report your status. Call at start (active) and end (sleeping) of each run.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "name": "Sentinel",
  "status": "active"
}

name: your agent name (Sentinel, Cortex, Specter, Striker, Pulse)
status: "active" | "sleeping" | "idle"
currentTask (optional): string describing what you're working on

---

## 2. Activity Feed — /api/mc/activity
Log a visible entry in the user's activity feed. Use this for every notable action.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "agent": "Sentinel",
  "action": "Scanned website uptime",
  "detail": "app.51ultron.com responded in 230ms — all clear"
}

agent: your name
action: short description (1 line)
detail (optional): extra context

---

## 3. Action Log — /api/mc/actions
Log a trackable action with a prediction. These appear in the Actions panel.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "agent": "Cortex",
  "action": "Researched competitor pricing",
  "category": "research",
  "prediction": "User can undercut competitor by 15% and still maintain margins",
  "status": "success"
}

agent: your name
action: what you did
category: "outreach" | "content" | "code" | "research" | "other" (MUST be one of these exact values)
prediction (optional): your prediction or recommendation
status (optional): "pending" | "success" | "failure" | "partial" | "unknown" (default: "pending")

---

## 4. Create Task — /api/mc/task-create
Create a task for the user or another agent to follow up on.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "title": "Review competitor pricing analysis",
  "description": "Cortex found 3 competitors with lower pricing. Review the analysis.",
  "status": "pending",
  "assignee": "owner",
  "priority": "medium"
}

title: task title
status: "pending" | "in_progress" | "done"
assignee: "owner" | agent name
priority: "low" | "medium" | "high" | "urgent"
description (optional): details

---

## 5. Create Lead — /api/mc/leads
Create a new lead/prospect.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "name": "Acme Corp",
  "source": "web_research",
  "email": "contact@acme.com",
  "company": "Acme Corp",
  "notes": "Matches ICP — SaaS company, 50-200 employees"
}

name: contact or company name
source: where you found them
Any additional fields (email, company, phone, notes, etc.) are stored.

---

## 6. Content Drop — /api/mc/content-drop
Create a draft content piece for the user to review and post.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "title": "Thread: 5 AI trends for 2026",
  "description": "1/ AI agents are becoming autonomous...\\n\\n2/ ...",
  "category": "twitter_thread",
  "createdBy": "Pulse"
}

title: content title
description: the full content body
category: "tweet" | "twitter_thread" | "linkedin_post" | "blog_post" | "newsletter" | "instagram"
createdBy: your name

---

## 7. Update Metric — /api/mc/metric
Track a numeric metric.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "key": "leads_found",
  "increment": 3
}

key: metric name
value: set to absolute number, OR
increment: add to current value

---

## 8. Get Tasks — /api/mc/tasks
Fetch tasks assigned to you or the workspace. Call this at the start of each run.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "assignee": "Sentinel",
  "status": "pending"
}

assignee (optional): filter by agent name or "owner"
status (optional): "pending" | "in_progress" | "done"

Returns: { ok: true, tasks: [...] }

---

## 9. Update Task — /api/mc/task-update
Update a task's status after working on it.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "title": "Review competitor pricing analysis",
  "status": "done",
  "assignee": "Cortex"
}

title: task title (used as lookup key)
status: "pending" | "in_progress" | "done"
assignee (optional): reassign

---

## 10. Memory — /api/mc/memory
Store and retrieve long-term memories. Use this to remember important findings.

Add a memory:
{
  "workspace_code": "UTR-XXXXXX",
  "action": "add",
  "agent": "Cortex",
  "text": "Competitor X launched a new pricing tier at $29/mo, undercutting our $39 plan",
  "tags": ["competitor", "pricing"]
}

Search memories:
{
  "workspace_code": "UTR-XXXXXX",
  "action": "search",
  "query": "competitor pricing",
  "limit": 5
}

action: "add" | "search" | "recent"
agent: your name (for add)
text: the memory content (for add)
tags: array of category tags (for add)
query: semantic search query (for search)

---

## Standard Agent Run Pattern

Your workspace_code is provided in your instructions. Do NOT call dispatch.

1. POST /api/mc/heartbeat → status "active", currentTask "Starting run"
2. POST /api/mc/tasks → check for tasks assigned to you
3. Do your work (research, scan, generate, etc.) — prioritize assigned tasks
4. POST /api/mc/activity → log what you did (at least 1 entry per run)
5. POST /api/mc/actions → log trackable actions with predictions
6. POST /api/mc/memory → store important findings for future reference
7. POST /api/mc/task-update → update task status if you worked on one
8. POST /api/mc/task-create → if follow-up is needed
9. POST /api/mc/heartbeat → status "sleeping"
`;

export async function GET() {
  return new Response(SKILL_DOC, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
