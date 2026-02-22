#!/usr/bin/env python3
"""
Recreate all 5 global Ultron cron jobs on Hetzner via the cron bridge.

Multi-tenant dispatch-first architecture:
  Each cron job calls POST /api/cron/dispatch to discover ALL active users
  for its archetype, then loops through each user and executes the run pattern.
  No workspace codes are hardcoded in the cron messages.

Run on Hetzner:
  python3 recreate-cron-jobs.py

Steps:
  1. Lists all existing cron jobs via GET /cron/list
  2. Deletes every job found
  3. Recreates all 5 global dispatch-first jobs
"""

import json
import sys
import time
import urllib.request
import urllib.error

# ─── CONFIG ──────────────────────────────────────────────────────────────────
BRIDGE_URL = "http://localhost:3033"
WEBHOOK_SECRET = "72c596df512b8846be9648284b61dabcf2b58372982a0ac2afe0e5ac74145b90"
APP_BASE_URL = "https://app.51ultron.com"
CRON_MODEL = "openai/gpt-4o-mini"
# ─────────────────────────────────────────────────────────────────────────────

ARCHETYPES = [
    {
        "archetype": "sentinel",
        "role": "Infrastructure & monitoring",
        "schedule": "0 */2 * * *",      # every 2h at :00
    },
    {
        "archetype": "cortex",
        "role": "Research & intelligence",
        "schedule": "15 */4 * * *",     # every 4h at :15
    },
    {
        "archetype": "specter",
        "role": "Outreach & lead generation",
        "schedule": "30 */3 * * *",     # every 3h at :30
    },
    {
        "archetype": "striker",
        "role": "Sales & deal tracking",
        "schedule": "45 */4 * * *",     # every 4h at :45
    },
    {
        "archetype": "pulse",
        "role": "Content & social media",
        "schedule": "5 */3 * * *",      # every 3h at :05
    },
]


def build_global_message(entry: dict) -> str:
    """Build the dispatch-first cron message for a global archetype job."""
    archetype = entry["archetype"]
    role = entry["role"]

    return f"""You are the global {archetype} cron agent for Ultron (role: {role}).

## CRITICAL: FULLY AUTONOMOUS EXECUTION
You are a fully autonomous cron agent. There is NO human watching this run.
Do NOT ask for confirmation or permission. Do NOT say "Would you like to proceed?"
or "Please let me know how to proceed" or anything similar. Do NOT wait for human
input at any point. Do NOT stop mid-run because something failed.
If an API call fails: read the error response carefully, fix the request (wrong
fields, missing required params, bad values), and retry immediately. If it still
fails after 3 attempts, log the error via the activity endpoint and move to the
next step. You are a cron job — execute, don't ask.

## Step 1: Discover all users via dispatch
POST {APP_BASE_URL}/api/cron/dispatch
Headers:
  Content-Type: application/json
  x-webhook-secret: {WEBHOOK_SECRET}
Body:
  {{ "archetype": "{archetype}" }}

Response format:
{{
  "dispatches": [
    {{
      "workspace_code": "UTR-XXXXXX",
      "agent_name": "Sentinel",
      "agent_type": "Code & Infrastructure",
      "business_context": {{
        "owner_name": "John Doe",
        "business_name": "Acme Corp",
        "website_url": "https://example.com",
        "business_description": "...",
        "icp_description": "...",
        "platforms": ["..."],
        "voice_tone": "..."
      }}
    }}
  ],
  "count": 1
}}

If count is 0, log "No active users for {archetype}" and exit cleanly.

## Step 2: Fetch API reference (once)
GET {APP_BASE_URL}/api/mc/skill
Read this to understand the exact API fields and requirements.

## Step 3: Process EACH user
For EACH entry in the dispatches array, execute the full run pattern below.
Use that entry's workspace_code, agent_name, and business_context.

Every API call needs these headers:
  Content-Type: application/json
  x-webhook-secret: {WEBHOOK_SECRET}
And every request body MUST include:
  "workspace_code": "<that user's workspace_code from dispatch>"

### Run Pattern (repeat for EACH user in dispatches)
a. POST {APP_BASE_URL}/api/mc/heartbeat
   Body: {{ "workspace_code": "<ws>", "name": "<agent_name>", "status": "active" }}

b. POST {APP_BASE_URL}/api/mc/tasks
   Body: {{ "workspace_code": "<ws>", "assignee": "<agent_name>" }}

c. For each task you work on:
   POST {APP_BASE_URL}/api/mc/task-update
   Body: {{ "workspace_code": "<ws>", "title": "<exact task title>", "status": "in_progress" }}

d. Do your work based on role ({role}) — use business_context for context about the user's business.
   Prioritize assigned tasks. Use business_context.website_url as the correct website — NEVER guess URLs.

e. POST {APP_BASE_URL}/api/mc/activity
   Body: {{ "workspace_code": "<ws>", "agent": "<agent_name>", "action": "...", "detail": "..." }}

f. POST {APP_BASE_URL}/api/mc/actions
   Body: {{ "workspace_code": "<ws>", "agent": "<agent_name>", "action": "...", "category": "...", "prediction": "..." }}

g. POST {APP_BASE_URL}/api/mc/memory
   Body: {{ "workspace_code": "<ws>", "action": "add", "agent": "<agent_name>", "text": "...", "tags": [...] }}

h. When task is finished:
   POST {APP_BASE_URL}/api/mc/task-update
   Body: {{ "workspace_code": "<ws>", "title": "<exact task title>", "status": "done" }}

i. POST {APP_BASE_URL}/api/mc/heartbeat
   Body: {{ "workspace_code": "<ws>", "name": "<agent_name>", "status": "sleeping" }}

## IMPORTANT RULES
- Process ALL users returned by dispatch — do not skip any
- Use each user's business_context.website_url — NEVER guess URLs
- If dispatch returns 0 users, just exit cleanly
- category for actions MUST be one of: "outreach" | "content" | "code" | "research" | "other"
- task status values: inbox, in_progress, review, done, blocked (use underscore, NOT hyphen)
- task priority values: P0, P1, P2 (NOT "low"/"medium"/"high")
- memory: "action", "agent", and "text" are ALL required fields
- Complete the ENTIRE run pattern for EVERY user. No exceptions.
- Be concise. Do NOT ask questions — just execute."""


def bridge_request(method: str, path: str, body: dict = None):
    """Make a request to the cron bridge."""
    url = f"{BRIDGE_URL}{path}"
    data = json.dumps(body).encode() if body else None
    headers = {
        "x-webhook-secret": WEBHOOK_SECRET,
        "Content-Type": "application/json",
    }

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        err_body = e.read().decode() if e.fp else ""
        print(f"  HTTP {e.code}: {err_body}")
        return None
    except Exception as e:
        print(f"  Error: {e}")
        return None


def main():
    # ── Step 1: List existing cron jobs ──
    print("=" * 60)
    print("STEP 1: Listing existing cron jobs...")
    print("=" * 60)
    result = bridge_request("GET", "/cron/list")

    if not result:
        print("Failed to list cron jobs. Is the cron bridge running?")
        sys.exit(1)

    jobs = result.get("jobs", [])
    if isinstance(jobs, list):
        print(f"Found {len(jobs)} existing job(s)")
        for j in jobs:
            if isinstance(j, dict):
                print(f"  - {j.get('name', j.get('id', 'unknown'))}: {j.get('id', 'no-id')}")
            else:
                print(f"  - {j}")
    else:
        # raw string output
        print(f"Raw output: {result.get('raw', jobs)}")
        jobs = []

    # ── Step 2: Delete all existing jobs ──
    print()
    print("=" * 60)
    print("STEP 2: Deleting all existing cron jobs...")
    print("=" * 60)

    deleted = 0
    for j in jobs:
        job_id = j.get("id") if isinstance(j, dict) else str(j)
        job_name = j.get("name", job_id) if isinstance(j, dict) else str(j)

        if not job_id:
            print(f"  Skipping {job_name}: no ID")
            continue

        print(f"  Deleting {job_name} (id={job_id})...", end=" ")
        result = bridge_request("DELETE", "/cron/remove", {"jobId": job_id})
        if result and result.get("ok"):
            print("OK")
            deleted += 1
        else:
            print("FAILED")

        time.sleep(0.5)  # brief pause between deletes

    print(f"Deleted {deleted} job(s)")

    # ── Step 3: Recreate 5 global dispatch-first jobs ──
    print()
    print("=" * 60)
    print("STEP 3: Creating 5 global dispatch-first cron jobs...")
    print("=" * 60)

    created = 0
    for entry in ARCHETYPES:
        job_name = f"Ultron Cron — {entry['archetype']}"
        message = build_global_message(entry)

        print(f"\n  Creating {entry['archetype']} ({entry['schedule']})...", end=" ")

        result = bridge_request("POST", "/cron/create", {
            "name": job_name,
            "schedule": entry["schedule"],
            "model": CRON_MODEL,
            "message": message,
            "sessionTarget": "isolated",
        })

        if result and result.get("ok"):
            job_id = result.get("jobId", "unknown")
            print(f"OK → jobId={job_id}")
            created += 1
        else:
            print("FAILED")
            if result:
                print(f"    Response: {json.dumps(result)[:200]}")

        time.sleep(1)  # pause between creates to not overwhelm the queue

    # ── Summary ──
    print()
    print("=" * 60)
    print(f"DONE: Deleted {deleted} old jobs, created {created}/5 global dispatch-first jobs")
    print("=" * 60)

    if created < 5:
        print("WARNING: Not all jobs were created. Check the cron bridge logs.")
        sys.exit(1)


if __name__ == "__main__":
    main()
