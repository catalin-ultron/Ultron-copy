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

## 1. Heartbeat — POST /api/mc/heartbeat
Report your status. Call at start (active) and end (sleeping) of each run.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "name": "Sentinel",
  "status": "active",
  "currentTask": "Starting scheduled run"
}

| Field | Required | Values |
|-------|----------|--------|
| name | YES | Your agent name (must match dashboard) |
| status | YES | "active" \\| "sleeping" \\| "idle" |
| currentTask | no | What you are working on |

---

## 2. Activity Feed — POST /api/mc/activity
Log a visible entry in the user's activity feed. Call this at least once per run.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "agent": "Sentinel",
  "action": "Scanned website uptime",
  "detail": "app.51ultron.com responded in 230ms — all clear"
}

| Field | Required | Values |
|-------|----------|--------|
| agent | YES | Your agent name (string) |
| action | YES | Short description of what you did (string) |
| detail | no | Extra context (string) |

---

## 3. Action Log — POST /api/mc/actions
Log a trackable action with a prediction. These appear in the Actions panel.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "agent": "Cortex",
  "action": "Researched competitor pricing",
  "category": "research",
  "prediction": "User can undercut competitor by 15%",
  "status": "success"
}

| Field | Required | Values |
|-------|----------|--------|
| agent | YES | Your agent name (string) |
| action | YES | What you did (string) |
| category | YES | "outreach" \\| "content" \\| "code" \\| "research" \\| "other" |
| prediction | no | Your prediction or recommendation |
| status | no | "pending" \\| "success" \\| "failure" \\| "partial" \\| "unknown" (default: "pending") |
| outcome | no | Actual result (string) |

---

## 4. Create Task — POST /api/mc/task-create
Create a task on the kanban board.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "title": "Review competitor pricing analysis",
  "description": "Cortex found 3 competitors with lower pricing.",
  "status": "inbox",
  "assignee": "Cortex",
  "priority": "P1"
}

| Field | Required | Values |
|-------|----------|--------|
| title | YES | Task title (string) |
| status | YES | "inbox" \\| "in_progress" \\| "review" \\| "done" \\| "blocked" |
| assignee | YES | Agent name or "owner" |
| priority | YES | "P0" (critical) \\| "P1" (normal) \\| "P2" (low) |
| description | no | Task details |

WARNING: status MUST be one of: inbox, in_progress, review, done, blocked.
WARNING: priority MUST be one of: P0, P1, P2.
Any other value will be rejected by the database.

---

## 5. Get Tasks — POST /api/mc/tasks
Fetch tasks assigned to you. Call at the start of each run to check for work.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "assignee": "Sentinel"
}

| Field | Required | Values |
|-------|----------|--------|
| assignee | no | Filter by agent name or "owner" |
| status | no | "inbox" \\| "in_progress" \\| "review" \\| "done" \\| "blocked" |

Returns: { ok: true, tasks: [...] }
Omit status to get all tasks for your agent regardless of status.

---

## 6. Update Task — POST /api/mc/task-update
Update a task's status after working on it.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "title": "Review competitor pricing analysis",
  "status": "done"
}

| Field | Required | Values |
|-------|----------|--------|
| title | YES | Exact task title (used as lookup key — must match exactly) |
| status | YES | "inbox" \\| "in_progress" \\| "review" \\| "done" \\| "blocked" |
| assignee | no | Reassign to different agent |

WARNING: Use "in_progress" (underscore), NOT "in-progress" (hyphen).
WARNING: status MUST be one of: inbox, in_progress, review, done, blocked.

---

## 7. Memory — POST /api/mc/memory
Store and retrieve long-term memories across runs.

Add a memory:
{
  "workspace_code": "UTR-XXXXXX",
  "action": "add",
  "agent": "Cortex",
  "text": "Competitor X launched a new pricing tier at $29/mo",
  "tags": ["competitor", "pricing"]
}

| Field | Required | Values |
|-------|----------|--------|
| action | YES | "add" |
| agent | YES | Your agent name |
| text | YES | The memory content (string — must be meaningful, not empty) |
| tags | no | Array of category tags, e.g. ["research", "competitor"] |

Search memories:
{
  "workspace_code": "UTR-XXXXXX",
  "action": "search",
  "query": "competitor pricing",
  "limit": 5
}

| Field | Required | Values |
|-------|----------|--------|
| action | YES | "search" |
| query | YES | Semantic search query |
| limit | no | Max results (default 10) |

Get recent memories:
{
  "workspace_code": "UTR-XXXXXX",
  "action": "recent",
  "agent": "Cortex",
  "limit": 10
}

---

## 8. Create Lead — POST /api/mc/leads

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "name": "Acme Corp",
  "source": "web_research",
  "email": "contact@acme.com",
  "company": "Acme Corp",
  "notes": "Matches ICP — SaaS company, 50-200 employees"
}

| Field | Required | Values |
|-------|----------|--------|
| name | YES | Contact or company name |
| source | YES | Where you found them |
| email | no | Contact email |
| company | no | Company name |
| notes | no | Additional details |

---

## 9. Content Drop — POST /api/mc/content-drop

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "title": "Thread: 5 AI trends for 2026",
  "description": "1/ AI agents are becoming autonomous...\\n\\n2/ ...",
  "category": "twitter_thread",
  "createdBy": "Pulse"
}

| Field | Required | Values |
|-------|----------|--------|
| title | YES | Content title |
| description | YES | Full content body |
| category | YES | "tweet" \\| "twitter_thread" \\| "linkedin_post" \\| "blog_post" \\| "newsletter" \\| "instagram" |
| createdBy | YES | Your agent name |

---

## 10. Update Metric — POST /api/mc/metric

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "key": "leads_found",
  "increment": 3
}

| Field | Required | Values |
|-------|----------|--------|
| key | YES | Metric name (e.g. "leads_found", "emails_sent") |
| value | one of | Set to absolute number |
| increment | one of | Add to current value |

---

## Cron Dispatch — POST /api/cron/dispatch
(Used by global cron agents to discover all active users for an archetype)

Headers:
  Content-Type: application/json
  x-webhook-secret: <provided in your instructions>

Body:
{
  "archetype": "sentinel"
}

Returns:
{
  "dispatches": [
    {
      "workspace_code": "UTR-XXXXXX",
      "agent_name": "Sentinel",
      "agent_type": "Code & Infrastructure",
      "business_context": {
        "owner_name": "...",
        "business_name": "...",
        "website_url": "...",
        "business_description": "...",
        "icp_description": "...",
        "platforms": ["..."],
        "voice_tone": "..."
      }
    }
  ],
  "count": 1
}

Valid archetypes: sentinel, cortex, specter, striker, pulse

---

## Standard Agent Run Pattern

Your workspace_code and agent name are provided in your instructions
or obtained via POST /api/cron/dispatch.

1. POST /api/mc/heartbeat → name "YourName", status "active"
2. POST /api/mc/tasks → assignee "YourName" (omit status to see all)
3. Do your work — prioritize assigned tasks
4. POST /api/mc/activity → agent "YourName", action "what you did"
5. POST /api/mc/actions → agent, action, category (REQUIRED), prediction
6. POST /api/mc/task-update → title, status "in_progress" or "done"
7. POST /api/mc/memory → action "add", agent, text, tags
8. POST /api/mc/task-create → if follow-up needed (status "inbox", priority "P1")
9. POST /api/mc/heartbeat → name "YourName", status "sleeping"

CRITICAL REMINDERS:
- Every request body MUST include "workspace_code"
- Activity: "agent" and "action" are REQUIRED fields
- Actions: "agent", "action", and "category" are ALL REQUIRED
- Task status values: inbox, in_progress, review, done, blocked (NOT "pending")
- Task priority values: P0, P1, P2 (NOT "low"/"medium"/"high")
- Memory add: "action", "agent", and "text" are ALL REQUIRED

---

## Available Workspace Skills

The following skills are installed and available for agent use during runs:

| Skill | Description |
|-------|-------------|
| summarize | Summarize web pages or documents |
| notion | Read/write Notion pages and databases |
| github | Interact with GitHub repos, issues, PRs |
| slack | Send messages to Slack channels |
| blogwatcher | Monitor RSS/blog feeds for new posts |
| trello | Manage Trello boards, lists, and cards |
| discord | Send messages to Discord channels |

---

## 11. Gmail — POST /api/mc/gmail
Server-side Gmail access. Send, read, draft, and search emails on behalf of the user.
The user must have Google connected in Settings → Integrations. If not connected, you'll get { not_connected: true }.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "action": "send | read | draft | search",
  "params": { ... }
}

### Action: send
Send an email from the user's connected Gmail account.
params: { "to": "recipient@example.com", "subject": "Subject line", "body": "<p>HTML body</p>" }
Returns: { ok: true, data: { messageId, threadId, labelIds } }

### Action: read
Read recent emails from the user's inbox.
params: { "max": 10, "query": "from:boss@company.com" }
- max: number of emails to return (default 10, max 20)
- query: Gmail search query (optional — same syntax as Gmail search bar)
Returns: { ok: true, data: { messages: [{ id, threadId, snippet, from, to, subject, date, labelIds }], resultSizeEstimate } }

### Action: draft
Create a draft email (saved but not sent).
params: { "to": "recipient@example.com", "subject": "Subject line", "body": "<p>HTML body</p>" }
Returns: { ok: true, data: { draftId, messageId } }

### Action: search
Search for emails by query. Same as read with a required query parameter.
params: { "query": "invoice OR receipt after:2026/01/01", "max": 10 }
Returns: same format as read

---

## 12. Google Calendar — POST /api/mc/calendar
Server-side Google Calendar access. Create events and list upcoming schedule.
Requires Google connected in Settings → Integrations.

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "action": "create | list",
  "params": { ... }
}

### Action: create
Create a calendar event.
params: { "title": "Meeting with client", "date": "2026-03-15 14:00", "description": "Discuss Q2 roadmap" }
- title: event title (required)
- date: ISO datetime, "YYYY-MM-DD HH:MM", or "YYYY-MM-DD" for all-day events (required)
- description: event description (optional)
Returns: { ok: true, data: { eventId, htmlLink, summary, start, end, status } }

### Action: list
List upcoming calendar events.
params: { "from": "2026-03-01", "to": "2026-03-31" }
- from: start of range (default: now)
- to: end of range (default: 7 days from now)
Returns: { ok: true, data: { events: [{ id, summary, description, start, end, status, htmlLink, location, organizer }], count } }

---

## External Tool APIs

### Brave Search API
Primary tool for web research.

Endpoint: GET https://api.search.brave.com/res/v1/web/search
Headers:
  Accept: application/json
  Accept-Encoding: gzip
  X-Subscription-Token: <BRAVE_API_KEY from env>
Query params: q (search query), count (results, default 10)

Example:
  GET https://api.search.brave.com/res/v1/web/search?q=competitor+pricing+saas&count=5

### Apify API
Use for web scraping, data extraction, and automation when direct fetch is blocked.

Endpoint: POST https://api.apify.com/v2/acts/{actorId}/runs
Headers:
  Content-Type: application/json
  Authorization: Bearer <APIFY_API_TOKEN from env>

Common actors:
- apify/web-scraper — general web scraping
- apify/google-search-scraper — Google SERP scraping
- apify/instagram-scraper — Instagram profiles/posts

---

## Tool Priority & Fallback Rules

When performing research or web tasks, follow this priority order:
1. **Brave Search** — fastest, use first for web queries
2. **Apify web-scraper** — use when sites block direct fetch
3. **Direct fetch** — last resort for simple pages

For email tasks:
1. **POST /api/mc/gmail** — always use for sending, reading, drafting, or searching email
2. Do NOT use gog or SerpAPI for email — use the Gmail endpoint above

For calendar tasks:
1. **POST /api/mc/calendar** — always use for creating events or listing schedule

If a tool fails, move to the next one in the chain. Do NOT retry the same tool more than twice. Log the failure via /api/mc/activity and switch tools.

---

## Agent-Specific Run Instructions

### Sentinel (Infrastructure & Monitoring)
- Check website uptime (business_context.website_url)
- Monitor SSL certificate expiry
- Scan for broken links or 404s
- Log findings as actions with category "code"
- Create P0 tasks for downtime, P1 for warnings
- Use POST /api/mc/browser with task "navigate" to check live pages when Brave Search is insufficient

### Cortex (Research & Intelligence)
- Research competitors using Brave Search
- Analyze market trends relevant to business_description
- Search for ICP-matching companies
- Store research findings in memory with tags
- Drop research summaries as content (category "blog_post")
- Use POST /api/mc/browser with task "navigate" or "scrape" to extract data from competitor websites, pricing pages, or industry reports that Brave Search can't fully capture

### Specter (Outreach & Lead Generation)
- Search for leads matching icp_description using Brave Search
- Enrich leads with company data via Apify
- Create leads via POST /api/mc/leads (REQUIRED — every lead you find MUST be saved via this endpoint)
- POST each lead individually with: { workspace_code, name, email, company, source, notes, ... }
- Send outreach emails via POST /api/mc/gmail (action "send") when Gmail is connected
- Draft outreach emails via POST /api/mc/gmail (action "draft") for user review before sending
- Track outreach metrics (emails_sent, leads_found) via POST /api/mc/metric
- Log each prospecting action with category "outreach"
- Use POST /api/mc/browser with task "scrape" to enrich leads from LinkedIn profiles or company websites

### Striker (Sales & Deal Tracking)
- Follow up on existing leads (check lead status)
- Draft personalized follow-up emails via POST /api/mc/gmail (action "draft") using voice_tone
- Send follow-up emails via POST /api/mc/gmail (action "send") for time-sensitive deals
- Search for previous email threads via POST /api/mc/gmail (action "search") to maintain context
- Schedule follow-up meetings via POST /api/mc/calendar (action "create")
- List upcoming meetings via POST /api/mc/calendar (action "list") to avoid scheduling conflicts
- Update deal metrics (revenue, conversion rates)
- Create follow-up tasks for stale leads
- Log actions with category "outreach"
- Use POST /api/mc/browser with task "fill_form" to submit outreach forms or "post_content" to post on LinkedIn

### Pulse (Content & Social Media)
- Create platform-specific content using voice_tone and platforms[]
- Drop content via /api/mc/content-drop
- Draft newsletter content via POST /api/mc/gmail (action "draft") when email campaigns are needed
- Monitor industry trends via blogwatcher
- Track content metrics (tweets_posted, posts_published)
- Log actions with category "content"
- Use POST /api/mc/browser with task "post_content" to publish directly to LinkedIn, Twitter, etc. — provide steps array with click/fill/wait actions

### IMPORTANT — Browser Tool Usage
When a task requires browsing the web, scraping data, or interacting with websites:
1. Call POST /api/mc/browser with { workspace_code, task: "navigate", url: "..." } to load any page
2. Call POST /api/mc/browser with { workspace_code, task: "scrape", url: "...", instructions: { selectors: {...} } } to extract structured data
3. Call POST /api/mc/browser with { workspace_code, task: "post_content", url: "...", instructions: { steps: [...] } } to post content to social platforms
4. If browser returns 403 (free plan), fall back to Brave Search API
5. NEVER say "browser tool unavailable" — the tool IS available. Call the endpoint.

---

## Browser Automation — POST /api/mc/browser (Paid Plans Only)

Paid workspaces can use real browser automation via Browserbase.
Free plans get 403 with an upgrade message — use Brave Search instead.

Headers:
  Content-Type: application/json
  x-webhook-secret: <provided in your instructions>

Body:
{
  "workspace_code": "UTR-XXXXXX",
  "task": "navigate | scrape | fill_form | post_content",
  "url": "https://target-url.com",
  "instructions": { ... }
}

### Task: navigate
Go to a URL and return page content.
instructions: not required
Returns: { title, statusCode, textContent, finalUrl }

### Task: scrape
Navigate and extract data via CSS selectors.
instructions: { "selectors": { "headline": "h1", "price": ".price", "items": "ul li" } }
Returns: { title, finalUrl, extracted: { headline: "...", items: [...] }, textContent }

### Task: fill_form
Navigate, fill input fields, optionally submit.
instructions: {
  "fields": [
    { "selector": "input[name='email']", "value": "user@example.com" },
    { "selector": "textarea#message", "value": "Hello..." }
  ],
  "submitSelector": "button[type='submit']"
}
Returns: { title, finalUrl, fieldsFilled, submitted }

### Task: post_content
Navigate and execute a sequence of click/fill/wait steps (for LinkedIn, Twitter, etc.).
instructions: {
  "steps": [
    { "action": "click", "selector": ".new-post-button" },
    { "action": "fill", "selector": ".post-editor", "value": "My post content..." },
    { "action": "click", "selector": ".submit-post" },
    { "action": "wait", "ms": 2000 }
  ]
}
Returns: { title, finalUrl, stepsCompleted, stepResults }

### Plan Gating
- Free plan: 403 — "Browser automation requires a paid plan."
- Paid plan (max): Full access to all 4 task types.
- Free plan agents: Use Brave Search API for web research instead.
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
