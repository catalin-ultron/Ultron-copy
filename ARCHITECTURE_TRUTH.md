# Ultron Architecture Truth — Auto-loaded by Claude Code

> Last updated: 2026-04-19
> Source: Read from branch `claude/ultron-production-updates-dYqgn` (HEAD sha `a19f90d743e9bb93bc18d84bdaf175e72e2b2ed8`)
> Purpose: Prevent Claude Code from touching dead/legacy code or making wrong deployment assumptions.
>
> **PRODUCTION BRANCH (non-negotiable): `claude/ultron-production-updates-dYqgn`**
> **Every push to this branch triggers a GCP Cloud Build that deploys to Cloud Run.**
> **`main` is DEAD. Do not develop on it. Do not merge to it. Ignore it entirely.**

---

## ACTIVE STACK — What is real and deployed

| Surface | What it is | Where it deploys | Key files |
|---|---|---|---|
| Next.js 14 app | Main web UI + all API routes | GCP Cloud Run (`europe-west1`) via Cloud Build trigger | `src/`, `Dockerfile`, `cloudbuild.yaml` |
| Chat v2 route | Active AI chat endpoint with activity tabs, brain context, tools, E2B | GCP Cloud Run | `src/app/api/chat/v2/route.ts` (104 KB) |
| Brain API | File ingestion + embeddings pipeline | GCP Cloud Run | `src/app/api/brain/files/` |
| Tools / Skills | Parallel skill execution, Claude Code CLI in E2B sandbox | GCP Cloud Run | `src/app/api/chat/v2/route.ts`, `src/app/api/complex-execution-engine/route.ts` |
| E2B sandbox | Runs Claude Code CLI (`claude` shim) inside isolated sandbox; puppeteer MCP baked in via stdio | E2B cloud (template built by GitHub Actions) | `e2b.Dockerfile`, `.github/workflows/build-e2b-template.yml` |
| Cloudflare Workers AI | Bulk text processing with Gemma 4 26B and other CF models; delegated from Opus via `cf` CLI | Cloudflare (serverless, no deploy step) | env var `CLOUDFLARE_AI_TOKEN`, `.claude/agents/cf` |
| fundraising-worker | Cloudflare Worker: investor outreach, Apify research pipeline, Stripe SAFE payments | Cloudflare Workers (`ultron-fundraising`) via `wrangler deploy` | `fundraising-worker/`, `fundraising-worker/wrangler.toml` |
| Supabase | Primary database (Postgres + pgvector for embeddings), Auth | Supabase cloud | env vars `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| MCP proxy route | Server-side proxy to remote MCP servers (Composio, Notion, Slack, etc.) | GCP Cloud Run | `src/app/api/mcp/route.ts` |
| Cron jobs | Automation runner, publish scheduler, sequences, pipeline | GCP Cloud Run (self-invoked HTTP crons — NOT Vercel crons) | `src/app/api/cron/` |

---

## DEAD CODE — DO NOT TOUCH OR REFERENCE

**If you find yourself editing any path or pattern below, STOP and ask the user first.**

| Path / Pattern | Why it's dead | Notes |
|---|---|---|
| `hetzner/` | Legacy Hetzner VPS infrastructure, replaced entirely by GCP Cloud Run + E2B | Contains `docker-compose.yml`, `setup.sh`, `ghunt/` sub-service. Do not add services here. The VPS may still physically exist for GHunt SMTP-verify only — see note below. |
| `cron-bridge/` | Node.js bridge that ran on Hetzner to call OpenClaw; OpenClaw is deprecated | Contains `openclaw-gateway.service`, `server.js`, `skills.js`, `agent-loop.js`. None of this runs. |
| `cron-bridge/openclaw-gateway.service` | systemd unit for OpenClaw gateway on Hetzner | Dead service definition, not deployed |
| `src/app/api/chat/route.ts` | Chat **v1** route — superseded by v2 | File still exists (79 KB) but v2 is the active endpoint. Do NOT add features here. Do NOT call this route from the frontend. |
| `src/lib/openclaw.ts` | OpenClaw API client library | Still present in `src/lib/` but should not be imported in new code |
| `src/app/api/webhook/openclaw/` | Webhook receiver for OpenClaw task results | OpenClaw is dead; this webhook will never fire in production |
| `src/app/dashboard/mission-control/` | Mission Control UI (legacy task/agent dashboard) | Pages still exist: `page.tsx`, `queue/`, `actions/`, `tasks/`, `revenue/`. Not linked in active nav per user guidance. Do not build new features here. |
| `src/components/mission-control/` | React components for Mission Control UI | e.g. `ActivityFeed.tsx`. Orphaned — mission-control UI is dead. |
| `vercel.json` | Vercel cron configuration | File still exists at root but Vercel is NOT the deployment platform. Crons defined here DO NOT run. GCP Cloud Run has no Vercel integration. The cron paths (`/api/cron/publish`, `/api/cron/automations`, `/api/cron/run-scheduled`) are real routes invoked by a separate scheduler — but `vercel.json` is NOT the trigger mechanism. |
| `.vercel-trigger` | Vestigial file used to force Vercel redeploys | Ignored entirely; no Vercel deployment exists |
| `vercel/vercel-speed-insights-to-nextj-nihg0o` branch | Dead Vercel integration branch | Do not merge |
| `vercel/vercel-web-analytics-to-nextjs-759uur` branch | Dead Vercel integration branch | Do not merge |
| `vercel/vercel-web-analytics-to-nextjs-xon6bm` branch | Dead Vercel integration branch | Do not merge |

### Important nuance: Hetzner GHunt SMTP-verify

The `fundraising-worker/wrangler.toml` still references `SMTP_VERIFY_URL = http://<HETZNER_IP>:3012/verify` — a GHunt service on Hetzner that verifies Gmail existence. This single service on Hetzner may still be live. **Do not assume all Hetzner is gone** — but do not add new services to `hetzner/` either. The `hetzner/` directory is legacy scaffolding.

---

## DEAD ENV VARS — Do not use in new code

These appear in `.env.example` or codebase but reference deprecated systems:

| Env var | Why dead |
|---|---|
| `OPENCLAW_API_URL` | OpenClaw LLM gateway is deprecated; replaced by direct Anthropic API + CF Workers AI |
| `OPENCLAW_AUTH_TOKEN` | Same — OpenClaw is dead |
| `OPENCLAW_MODEL` | Same |
| `OPENCLAW_CRON_MODEL` | Same |
| `PUPPETEER_MCP_URL` | Old Hetzner-hosted Puppeteer MCP server. Now replaced by `@modelcontextprotocol/server-puppeteer` baked into the E2B Docker image (system chromium). Do not set or reference this var in new code. |

### Active env vars to use instead

| Purpose | Correct env var |
|---|---|
| AI in E2B / chat route | `OPENROUTER_PROVISIONING_KEY` or direct Anthropic via SDK |
| Bulk text AI | `CLOUDFLARE_AI_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` |
| Browser automation | E2B sandbox (puppeteer MCP is local inside sandbox, no URL needed) |
| Database | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Embeddings | `OPENAI_API_KEY` (text-embedding-3-small) |

---

## API ROUTES MAP (production branch)

All routes live under `src/app/api/`. Each directory maps to a Next.js App Router route handler.

### Core AI / Chat

| Route | Description |
|---|---|
| `POST /api/chat/v2` | **Active chat endpoint** — full AI pipeline: brain context retrieval, tool execution, Claude Code via E2B, parallel skills, streaming SSE |
| `POST /api/chat` | **Chat v1 — DEAD. Do not route to this.** Legacy; file exists but v2 supersedes it |
| `POST /api/chat/title` | Generates a title for a chat session |
| `POST /api/chat/mission-result` | Receives async mission/task result callbacks |
| `GET/POST /api/chat/tasks` | Task management associated with chat sessions |
| `POST /api/complex-execution-engine` | Parallel tool/skill execution engine used by v2 |
| `POST /api/mcp` | Server-side proxy to remote MCP tool servers |
| `POST /api/ai/editor` | AI-assisted rich-text editor suggestions |

### Brain (File Ingestion + Embeddings)

| Route | Description |
|---|---|
| `POST /api/brain/files` | Upload files → extract text → generate embeddings → store in Supabase pgvector |

### Memory & Context

| Route | Description |
|---|---|
| `GET/POST /api/memory` | User/org memory management (facts, preferences stored in Supabase) |
| `GET/POST /api/context` | Retrieves assembled context for AI calls |

### Auth

| Route | Description |
|---|---|
| `GET/POST /api/auth/[...nextauth]` | NextAuth.js handler (Google OAuth + email/password via Supabase) |

### Admin

| Route | Description |
|---|---|
| `GET/POST /api/admin/...` | Admin-only endpoints (user management, org management) |

### CRM / Leads / Outreach

| Route | Description |
|---|---|
| `GET/POST /api/crm/...` | CRM record management |
| `GET/POST /api/marketing/...` | Marketing campaign management |
| `POST /api/email/...` | Transactional + campaign email via Brevo |

### Fundraising

| Route | Description |
|---|---|
| `GET/POST /api/fundraising/...` | Investor fundraising pipeline endpoints |
| `GET/POST /api/invest/...` | Investor portal / SAFE checkout flow (Stripe) |
| `GET/POST /api/agreements/...` | SAFE agreement management |
| `GET/POST /api/approvals/...` | Approval workflows for fundraising docs |

### Content / Publishing

| Route | Description |
|---|---|
| `GET/POST /api/content/...` | Content creation and scheduling |
| `POST /api/canvas-exports/...` | Export canvas/design artifacts |
| `POST /api/canvas-upload/...` | Upload assets for canvas |
| `POST /api/generate-doc/...` | AI document generation |
| `POST /api/share/...` | Share links for canvas/content |

### Integrations / OAuth

| Route | Description |
|---|---|
| `GET/POST /api/integrations/oauth/...` | OAuth consent flow for user-facing integrations (Slack, HubSpot, Notion, Airtable, ClickUp, Calendly) |
| `GET/POST /api/integrations/credentials/...` | Store/retrieve encrypted OAuth tokens |
| `GET /api/integrations/list` | List available integrations and connection status |
| `POST /api/integrations/validate` | Validate a stored credential is still valid |
| `GET/POST /api/integrations/github/...` | GitHub-specific integration endpoints |

### Google / Workspace

| Route | Description |
|---|---|
| `GET/POST /api/google/...` | Google Workspace OAuth callbacks and Drive/Calendar/Gmail access |

### Payments

| Route | Description |
|---|---|
| `POST /api/stripe/...` | Stripe payment intents, subscriptions, webhook handler |
| `GET/POST /api/credits/...` | User credit balance management |
| `GET/POST /api/revenue/...` | Revenue reporting |

### Ops / Internal

| Route | Description |
|---|---|
| `GET /api/health` | Simple health check — returns 200 OK |
| `GET /api/ops/health` | Detailed health/status check |
| `GET /api/ops/heartbeat` | Heartbeat ping |
| `POST /api/ops/cron-trigger` | Manual cron trigger (admin use) |
| `POST /api/ops/cron-sync` | Sync cron state |
| `POST /api/ops/cron-fix` | Fix stuck/failed cron jobs |
| `POST /api/ops/cron-health` | Check cron job health (references Hetzner in code — read-only health check only) |
| `POST /api/ops/briefing` | Generate daily briefing |
| `POST /api/ops/standup` | Standup summary generation |
| `POST /api/ops/seed-leads` | Seed lead data (dev/admin) |
| `POST /api/ops/cleanup` | Cleanup stale records |

### Cron Jobs (HTTP endpoints, invoked by external scheduler)

| Route | Schedule (per vercel.json — reference only, actual trigger is external) | Description |
|---|---|---|
| `POST /api/cron/publish` | every minute | Publish scheduled content |
| `POST /api/cron/automations` | every 5 min | Run automation rules |
| `POST /api/cron/run-scheduled` | every 15 min | Run scheduled agent tasks |
| `POST /api/cron/dispatch` | — | Dispatch queued tasks to agents |
| `POST /api/cron/pipeline` | — | Outreach pipeline runner |
| `POST /api/cron/sequences` | — | Email sequence step runner |
| `POST /api/cron/task-update` | — | Sync task status updates |

### Webhooks

| Route | Description |
|---|---|
| `POST /api/webhook/connect` | OAuth connect callback (integration linking) |
| `POST /api/webhook/openclaw` | **DEAD** — OpenClaw result webhook, never fires |
| `POST /api/webhook/telegram-message` | Telegram bot message handler |
| `POST /api/webhooks/...` | Stripe and other external service webhooks |

### Mission Control (MC) — LEGACY, DO NOT EXTEND

These routes exist and are wired to the dead Mission Control UI. They still function as internal APIs but the UI is not actively developed.

`/api/mc/actions`, `/api/mc/activity`, `/api/mc/brevo`, `/api/mc/browser`, `/api/mc/calendar`, `/api/mc/content`, `/api/mc/content-drop`, `/api/mc/fire-agent`, `/api/mc/gmail`, `/api/mc/heartbeat`, `/api/mc/leads`, `/api/mc/memory`, `/api/mc/metric`, `/api/mc/revenue`, `/api/mc/skill`, `/api/mc/task-by-id`, `/api/mc/task-create`, `/api/mc/task-update`, `/api/mc/tasks`

### Portal / User-facing

| Route | Description |
|---|---|
| `GET/POST /api/portal/...` | Investor portal backend |
| `GET/POST /api/profile/...` | User profile management |
| `GET/POST /api/onboarding/...` | Onboarding flow state |
| `GET /api/s/...` | Short-link / redirect handler |
| `GET/POST /api/scheduled-tasks/...` | User-created scheduled task management |
| `GET/POST /api/deployments/...` | Deployment tracking (internal) |
| `GET/POST /api/blueprints/...` | Automation blueprint CRUD |

---

## DEPLOYMENT PIPELINE

### Next.js App → GCP Cloud Run

```
push to claude/ultron-production-updates-dYqgn  ← PRODUCTION BRANCH
  → Cloud Build trigger fires (configured in GCP Console, NOT in repo)
  → cloudbuild.yaml executes:
      step 0: docker pull (layer cache)
      step 1: docker build --build-arg NEXT_PUBLIC_* (bakes env vars into JS bundle)
      step 2: docker push to Artifact Registry (europe-west1)
      step 3: gcloud run deploy ultron --region europe-west1
  → live at https://app.51ultron.com
```

Key substitutions set in the GCP Cloud Build trigger UI (not in the repo):
- `_NEXT_PUBLIC_SUPABASE_URL`
- `_NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `_NEXT_PUBLIC_APP_URL` (default: empty)
- `_NEXT_PUBLIC_APP_NAME` (default: "Ultron")
- `_SERVICE_NAME` (default: "ultron")
- `_DEPLOY_REGION` (default: "europe-west1")
- `_AR_REPO` (default: "cloud-run-source-deploy")

All runtime secrets (non-public env vars) are set directly on the Cloud Run service, not in cloudbuild.yaml.

### Cloudflare Worker (fundraising-worker)

```
cd fundraising-worker/
wrangler deploy   ← manual, no CI trigger
```

Worker name: `ultron-fundraising`. Uses Cloudflare Workers AI binding (`AI`). Secrets set via `wrangler secret put`.

### E2B Template (Claude Code sandbox)

```
GitHub Actions → .github/workflows/build-e2b-template.yml
  → trigger: workflow_dispatch ONLY (manual, never automatic)
  → runs: npx @e2b/cli template build --dockerfile e2b.Dockerfile --name ultron-claude-code
  → requires secret: E2B_ACCESS_TOKEN
```

The E2B template installs:
- A custom Claude Code CLI (from `nexitynetwork/claude-code-working`) with all feature flags disabled
- Bun runtime
- Chromium (for puppeteer MCP)
- Stdio MCP servers: `@modelcontextprotocol/server-fetch`, `-filesystem`, `-memory`, `-puppeteer`, `-github`, `-brave-search`
- Most MCPs are remote HTTP servers (Composio, Notion, Slack, Miro, Canva, etc.) — no local install needed

### Cloudflare Workers AI (bulk delegation)

No deployment step. Accessed via REST API using `CLOUDFLARE_AI_TOKEN`. The `.claude/agents/cf` script delegates bulk work to CF models. This is a dev-time tool for Claude Code sessions — not a deployed service.

---

## BRANCH GUIDE

| Branch | Status | Notes |
|---|---|---|
| `claude/ultron-production-updates-dYqgn` | **PRODUCTION — GCP Cloud Build deploys from THIS branch.** | All development goes here. Every push triggers a Cloud Run deploy. NEVER develop on main. NEVER assume another branch is production. |
| `main` | **DEAD / IGNORED** | Not wired to Cloud Build. Any auto-merge workflows pointing at it are legacy noise. Do not develop here, do not assume it matters. |
| `claude/ultron-production-updates-S9CGj` | Older production branch | Likely superseded by `dYqgn` variant |
| `claude/build-ultron-dashboard-W79j3` | Legacy dashboard build branch | Auto-merges to `main` via GitHub Action — do not use for new work |
| `claude/deploy-fix-W79j3` | Legacy deploy fix | Do not use |
| `claude/fix-chat-api-model-BQoQQ` | One-off fix branch | Do not use |
| `claude/ultron-production-work-47yjO` | Legacy production work branch | Do not use |
| `claude/ultron-production-work-47yjO-5TzHA` | Legacy production work branch | Do not use |
| `claude/ultron-work-kxXi9` | Legacy work branch | Do not use |
| `vercel/vercel-speed-insights-to-nextj-nihg0o` | **DEAD** — Vercel integration | Do not merge or reference |
| `vercel/vercel-web-analytics-to-nextjs-759uur` | **DEAD** — Vercel integration | Do not merge or reference |
| `vercel/vercel-web-analytics-to-nextjs-xon6bm` | **DEAD** — Vercel integration | Do not merge or reference |
| All other `claude/*` branches | Transient/one-off Claude Code sessions | Treat as throwaway unless user specifies otherwise |

---

## APP PAGE STRUCTURE (src/app/)

Active pages and routes in the Next.js app:

| Path | Description |
|---|---|
| `src/app/(home)/` | Public marketing/landing pages |
| `src/app/login/` | Login page |
| `src/app/signup/` | Signup page |
| `src/app/forgot-password/` | Password reset |
| `src/app/onboarding/` | Onboarding flow |
| `src/app/dashboard/` | Authenticated dashboard shell |
| `src/app/dashboard/chat/` | **Active chat UI** (calls `/api/chat/v2`) |
| `src/app/dashboard/agents/` | Agents listing/management |
| `src/app/dashboard/blueprints/` | Automation blueprints |
| `src/app/dashboard/campaigns/` | Marketing campaigns |
| `src/app/dashboard/channels/` | Communication channels |
| `src/app/dashboard/content/` | Content hub |
| `src/app/dashboard/deals/` | Deal pipeline / CRM |
| `src/app/dashboard/deployments/` | Deployment tracking |
| `src/app/dashboard/integrations/` | Integration management (OAuth connect) |
| `src/app/dashboard/leads/` | Leads management |
| `src/app/dashboard/memory/` | User memory/facts viewer |
| `src/app/dashboard/settings/` | User/org settings |
| `src/app/dashboard/mission-control/` | **LEGACY** — do not add features here |
| `src/app/deal/` | Public deal/pitch page |
| `src/app/enterprise/` | Enterprise landing |
| `src/app/portal/` | Investor portal |
| `src/app/sign/` | Document signing flow |
| `src/app/preview/` | Preview/share pages |
| `src/app/canvas-demo/` | Canvas demo |

---

## KEY THIRD-PARTY SERVICES (active)

| Service | Purpose | How connected |
|---|---|---|
| Supabase | PostgreSQL DB, pgvector embeddings, Auth | `SUPABASE_*` env vars |
| Anthropic / Claude | Primary AI model in chat v2 | Via OpenRouter or direct SDK |
| Cloudflare Workers AI | Bulk text processing (Gemma, Qwen, Llama models) | `CLOUDFLARE_AI_TOKEN` |
| E2B | Claude Code CLI sandboxes | `E2B_API_KEY` (in Cloud Run secrets) |
| Stripe | Payments: subscriptions + SAFE investor checkout | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Google OAuth | Auth + Workspace APIs (Drive, Gmail, Calendar) | `GOOGLE_CLIENT_ID/SECRET`, `GOOGLE_WORKSPACE_*` |
| Brevo | Transactional + campaign email | `BREVO_API_KEY` |
| Apify | Research actor for outreach pipeline | `APIFY_TOKEN`, actor `catalinfetean~ultron-research` |
| Apollo | Lead enrichment | `APOLLO_API_KEY` |
| Brave Search | Web search in E2B sandbox | `BRAVE_API_KEY` |
| OpenAI | Text embeddings only (`text-embedding-3-small`) | `OPENAI_API_KEY` |
| OpenRouter | LLM routing for chat | `OPENROUTER_PROVISIONING_KEY` |
| Cloudflare DNS | Auto domain verification | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DNS_TOKEN` |
| Telegram | Bot notifications + message handling | `TELEGRAM_BOT_TOKEN` |
| Twitter/X, TikTok, YouTube, LinkedIn | Social publishing (Content Hub) | Respective OAuth creds in `.env.example` |
| Slack, HubSpot, Notion, Airtable, ClickUp, Calendly | User-facing OAuth integrations | Respective `_CLIENT_ID`/`_CLIENT_SECRET` pairs |

---

## CLAUDE CODE SESSION RULES (from CLAUDE.md)

- **Delegate bulk work to CF Workers AI** — use `.claude/agents/cf <MODEL> <PRESET>` for any code/SQL/templates >5 lines
- **Supabase**: always execute SQL directly via Management API, never hand SQL to user
- **Git**: one commit, one push per logical task — each push triggers Cloud Build
- **File reading**: use Grep first (find line numbers), then targeted Read with offset+limit — never read full large files (`chat/v2/route.ts` is 104 KB, `chat/route.ts` is 79 KB)
- Credentials live in `.claude/credentials.md` — never echo them

---

## FILES TO NEVER MODIFY WITHOUT EXPLICIT INSTRUCTION

| File | Reason |
|---|---|
| `cloudbuild.yaml` | Controls production deploy pipeline |
| `Dockerfile` | Production container image |
| `e2b.Dockerfile` | E2B sandbox image — rebuild is manual GitHub Action |
| `supabase/` | Database migrations — run carefully |
| `fundraising-worker/wrangler.toml` | CF Worker config — `wrangler deploy` is manual |
| `.github/workflows/build-e2b-template.yml` | E2B build workflow |
| `.github/workflows/merge-to-main.yml` | Auto-merges dashboard branch to main |
