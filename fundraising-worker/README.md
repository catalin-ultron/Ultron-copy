# ultron-fundraising Worker

Async fundraising-outreach pipeline. Triggered on-demand by Ultron via HTTP.
All compute and AI inference run on Cloudflare credits.

## Pipeline

```
POST /run
  → start LinkedIn Prospector (Apify) + Twitter Angels (Apify) in parallel
  → return job_id immediately
  ↓
Apify webhook → POST /webhook/{jobId}/linkedin (or /twitter)
  → store leads in fundraising_jobs
  → if both done: dedupe + start Email Finder (Apify)
  ↓
Apify webhook → POST /webhook/{jobId}/email-finder
  → merge enriched emails
  → score each lead via Gemma 4 26B (Workers AI binding)
  → upsert A/B-tier leads to CRM (workspace-scoped)
  → create outreach_campaigns row
  → enroll in sequence (cron sender takes over)
```

## Deploy

```bash
cd fundraising-worker
npm install
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_SERVICE_KEY
wrangler secret put APIFY_TOKEN
wrangler secret put WORKER_SECRET
wrangler secret put WORKER_URL   # the public URL of THIS worker, e.g. https://ultron-fundraising.<acct>.workers.dev
npm run deploy
```

Ultron must have these env vars to call the worker:
- `FUNDRAISING_WORKER_URL` — same as WORKER_URL above
- `FUNDRAISING_WORKER_SECRET` — same as WORKER_SECRET above
