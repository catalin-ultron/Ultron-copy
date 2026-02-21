export const runtime = "edge";

const SKILL_DOC = `# Ultron Mission Control API — Agent Skill Reference

You are an autonomous agent in the Ultron system. Use these APIs to report your work.
All endpoints are POST, all require the same headers and workspace_code.

## Authentication (same for every call)

Headers:
  Content-Type: application/json
  x-webhook-secret: <provided in your instructions>

Every request body MUST include:
  "workspace_code": "<from dispatch>"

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
  "status": "completed"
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

## Standard Agent Run Pattern

1. Call dispatch to get your users
2. For EACH user (workspace_code):
   a. POST /api/mc/heartbeat → status "active", currentTask "Starting run"
   b. Do your work (research, scan, generate, etc.)
   c. POST /api/mc/activity → log what you did (at least 1 entry)
   d. POST /api/mc/actions → log actions with predictions
   e. POST /api/mc/task-create → if follow-up needed
   f. POST /api/mc/heartbeat → status "sleeping"
3. Done
`;

export async function GET() {
  return new Response(SKILL_DOC, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
