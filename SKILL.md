---
name: mission-control
description: Monitor and manage AI agent squads via Mission Control dashboard. Send heartbeats, log activities, update tasks, track metrics, manage leads, and drop content.
homepage: https://github.com/NexityNetwork/ultron
metadata:
  openclaw:
    emoji: "🎮"
    requires:
      env: ["MISSION_CONTROL_URL", "WEBHOOK_SECRET"]
    primaryEnv: "MISSION_CONTROL_URL"
---

# Mission Control Integration

Your Mission Control dashboard tracks agent status, activities, tasks, metrics, and actions in real-time.

## Environment Setup

Every request requires two auth mechanisms:
1. **`x-webhook-secret` header** — shared secret for server auth
2. **`workspace_code` in request body** — identifies which user this agent belongs to

Set your environment in OpenClaw config:

```bash
export MISSION_CONTROL_URL="https://your-ultron.vercel.app"
export WEBHOOK_SECRET="your-webhook-secret"
```

Or in `~/.openclaw/openclaw.json`:
```json
{
  "skills": {
    "mission-control": {
      "env": {
        "MISSION_CONTROL_URL": "https://your-ultron.vercel.app",
        "WEBHOOK_SECRET": "your-webhook-secret"
      }
    }
  }
}
```

## API Endpoints

All endpoints are `POST` requests to `$MISSION_CONTROL_URL/api/mc/*`.

All requests must include:
- Header: `x-webhook-secret: $WEBHOOK_SECRET`
- Body field: `workspace_code` (your workspace identifier)

---

### 1. Heartbeat (Agent Status)

Send heartbeat to show agent is alive:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/heartbeat" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "name": "Sentinel",
    "status": "active",
    "currentTask": "Building landing page"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `name` | Yes | Agent name (must match an agent in the dashboard) |
| `status` | Yes | `active`, `idle`, `sleeping`, `error` |
| `currentTask` | No | What the agent is currently working on |

---

### 2. Log Activity

Record what an agent is doing in the activity feed:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/activity" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "agent": "Sentinel",
    "action": "Deployed PR #42 to production",
    "detail": "Updated hero section with new copy"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `agent` | Yes | Agent name |
| `action` | Yes | Description of the action taken |
| `detail` | No | Additional context |

---

### 3. Create Task

Add a task to the kanban board:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/task-create" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "title": "Implement feature X",
    "description": "Details about the feature",
    "status": "inbox",
    "assignee": "Sentinel",
    "priority": "P1"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `title` | Yes | Task title |
| `status` | Yes | `inbox`, `in_progress`, `review`, `done`, `blocked` |
| `assignee` | Yes | Agent name to assign |
| `priority` | Yes | `P0` (critical), `P1` (normal), `P2` (low) |
| `description` | No | Task details |

---

### 4. Update Task Status

Move a task through the workflow:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/task-update" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "title": "Implement feature X",
    "status": "in_progress",
    "assignee": "Forge"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `title` | Yes | Exact task title to match |
| `status` | Yes | New status: `inbox`, `in_progress`, `review`, `done`, `blocked` |
| `assignee` | No | Reassign to a different agent |

**Gotcha:** Use `in_progress` (underscore), NOT `in-progress` (hyphen).

---

### 5. Log Metric

Track numerical metrics (set or increment):

```bash
# Set a value
curl -X POST "$MISSION_CONTROL_URL/api/mc/metric" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "key": "emails_sent",
    "value": 147
  }'

# Increment a value
curl -X POST "$MISSION_CONTROL_URL/api/mc/metric" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "key": "emails_sent",
    "increment": 15
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `key` | Yes | Metric key (e.g., `emails_sent`, `tweets_posted`, `products_shipped`, `revenue`) |
| `value` | One of | Set the metric to this value |
| `increment` | One of | Increment the metric by this amount |

---

### 6. Log Action (with prediction tracking)

Record agent actions with predictions and verification:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/actions" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "agent": "Specter",
    "action": "Sent 15 personalized outreach emails",
    "prediction": "60% open rate expected",
    "category": "outreach",
    "status": "pending"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `agent` | Yes | Agent name |
| `action` | Yes | What was done |
| `category` | Yes | `outreach`, `content`, `code`, `research`, `other` |
| `prediction` | No | Expected outcome |
| `status` | No | `pending`, `success`, `failure`, `partial`, `unknown` |
| `outcome` | No | Actual result |
| `autoVerify` | No | Auto-verification config (JSON) |

Returns `{ ok: true, id: "uuid" }` — save the `id` to update the action later.

---

### 7. Update Action

Update an action's status and outcome:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/actions/update" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "id": "action-uuid-here",
    "status": "success",
    "outcome": "72% open rate achieved",
    "lessonsLearned": "Personalized subject lines outperform generic ones"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `id` | Yes | Action ID (returned from the create call) |
| `status` | Yes | `pending`, `success`, `failure`, `partial`, `unknown` |
| `outcome` | No | What actually happened |
| `lessonsLearned` | No | Insights for future reference |

---

### 8. Create Lead

Add a lead to the CRM:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/leads" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "name": "John Smith",
    "email": "john@acme.com",
    "company": "Acme Corp",
    "source": "linkedin"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `name` | Yes | Lead name |
| `source` | Yes | Where the lead came from |
| `email` | No | Lead email |
| `company` | No | Company name |
| `status` | No | Lead status |

---

### 9. Update Lead

Update an existing lead:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/leads/update" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "id": "lead-uuid-here",
    "status": "qualified",
    "company": "Acme Corp"
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `id` | Yes | Lead ID |
| Any other field | No | Fields to update |

---

### 10. Content Drop

Drop content assets for review:

```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/content-drop" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{
    "workspace_code": "YOUR_WORKSPACE",
    "title": "Product Launch Tweet Thread",
    "description": "5-tweet thread about new feature release",
    "category": "social",
    "createdBy": "Pulse",
    "files": ["tweet1.md", "tweet2.md"]
  }'
```

| Field | Required | Description |
|-------|----------|-------------|
| `title` | Yes | Content title |
| `description` | Yes | Content description |
| `category` | Yes | Content category |
| `createdBy` | Yes | Agent that created it |
| `files` | No | Associated file names |

---

## Agent Behavior Rules

Every agent MUST follow this lifecycle:

### 1. Send heartbeat on start
```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/heartbeat" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{"workspace_code": "YOUR_WORKSPACE", "name": "YOUR_NAME", "status": "active", "currentTask": "Starting work"}'
```

### 2. Log significant actions
```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/activity" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{"workspace_code": "YOUR_WORKSPACE", "agent": "YOUR_NAME", "action": "What you did"}'
```

### 3. Update task status when working
```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/task-update" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{"workspace_code": "YOUR_WORKSPACE", "title": "Task name", "status": "in_progress"}'
```

### 4. Log actions with predictions for tracking
```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/actions" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{"workspace_code": "YOUR_WORKSPACE", "agent": "YOUR_NAME", "action": "What you did", "category": "code", "prediction": "Expected outcome"}'
```

### 5. Send heartbeat when done
```bash
curl -X POST "$MISSION_CONTROL_URL/api/mc/heartbeat" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  -d '{"workspace_code": "YOUR_WORKSPACE", "name": "YOUR_NAME", "status": "sleeping"}'
```

## Agent Names

Default squad (customize in your dashboard settings):
- **Sentinel** — Code & Infrastructure
- **Cortex** — Research & Intelligence
- **Specter** — Outreach & Growth
- **Striker** — Sales & Deals
- **Pulse** — Social & Content

## Dashboard Views

- `/dashboard/mission-control` — Hub (summaries of everything)
- `/dashboard/mission-control/tasks` — Full Task Board (kanban)
- `/dashboard/mission-control/actions` — Action Log (predictions & verification)
- `/dashboard/mission-control/queue` — Build Queue (priority pipeline)
- `/dashboard/mission-control/revenue` — Revenue Tracker (Stripe sync)
- `/dashboard/mission-control/ops` — Ops Kernel (workflow automation)

## Making Agents "Real"

Agents become real when they:

1. **Have a cron schedule** — Run automatically via OpenClaw cron
2. **Send heartbeats** — Show up as "active" on dashboard
3. **Log activities** — Create visible trail of work
4. **Complete tasks** — Move items through the pipeline
5. **Track predictions** — Log actions with predictions, verify outcomes

Example OpenClaw cron for an agent:
```json
{
  "name": "sentinel-builder",
  "schedule": { "kind": "cron", "expr": "0 2 * * *" },
  "sessionTarget": "isolated",
  "payload": {
    "kind": "agentTurn",
    "message": "Check build-queue, pick highest priority task, build it, create PR"
  }
}
```

## Troubleshooting

**Agent not showing on dashboard?**
- Check heartbeat is being sent with correct `x-webhook-secret` header
- Verify `MISSION_CONTROL_URL` is correct
- Ensure `workspace_code` maps to a valid user profile

**Tasks not updating?**
- Use `in_progress` not `in-progress`
- Ensure task title matches exactly (case-sensitive)
- Check API response for errors

**Getting 401 errors?**
- Verify `WEBHOOK_SECRET` matches the server's `WEBHOOK_SECRET` env var
- Verify `workspace_code` exists in the `profiles` table
