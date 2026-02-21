#!/usr/bin/env python3
"""
Recreate all 5 Ultron agent cron jobs on Hetzner via the cron bridge.

Run on Hetzner:
  python3 recreate-cron-jobs.py

Steps:
  1. Lists all existing cron jobs via GET /cron/list
  2. Deletes every job found
  3. Recreates all 5 agents with updated autonomous messages
"""

import json
import sys
import time
import urllib.request
import urllib.error

# ─── CONFIG — fill in your values ────────────────────────────────────────────
BRIDGE_URL = "http://localhost:3033"
WEBHOOK_SECRET = "72c596df512b8846be9648284b61dabcf2b58372982a0ac2afe0e5ac74145b90"
APP_BASE_URL = "https://app.51ultron.com"
CRON_MODEL = "openai/gpt-4o-mini"

# Your workspace details (from Supabase profiles table)
WORKSPACE_CODE = "YOUR_WORKSPACE_CODE"        # ← CHANGE THIS
OWNER_NAME = "YOUR_NAME"                      # ← CHANGE THIS
BUSINESS_NAME = "YOUR_BUSINESS"               # ← CHANGE THIS
WEBSITE_URL = ""                              # ← CHANGE THIS (or leave empty)
BUSINESS_DESCRIPTION = ""                     # ← CHANGE THIS (or leave empty)
# ─────────────────────────────────────────────────────────────────────────────

AGENTS = [
    {
        "name": "Sentinel",
        "agent_type": "Code & Infrastructure",
        "archetype": "sentinel",
        "schedule": "0 */2 * * *",      # every 2h at :00
    },
    {
        "name": "Cortex",
        "agent_type": "Research & Intelligence",
        "archetype": "cortex",
        "schedule": "15 */4 * * *",     # every 4h at :15
    },
    {
        "name": "Specter",
        "agent_type": "Outreach & Growth",
        "archetype": "specter",
        "schedule": "30 */3 * * *",     # every 3h at :30
    },
    {
        "name": "Striker",
        "agent_type": "Sales & Deals",
        "archetype": "striker",
        "schedule": "45 */4 * * *",     # every 4h at :45
    },
    {
        "name": "Pulse",
        "agent_type": "Social & Content",
        "archetype": "pulse",
        "schedule": "5 */3 * * *",      # every 3h at :05
    },
]


def build_message(agent: dict) -> str:
    name = agent["name"]
    agent_type = agent["agent_type"]

    website_line = f"Website: {WEBSITE_URL}" if WEBSITE_URL else ""
    desc_line = f"Description: {BUSINESS_DESCRIPTION}" if BUSINESS_DESCRIPTION else ""

    return f"""You are {name}, the {agent_type} agent for Ultron.

## CRITICAL: FULLY AUTONOMOUS EXECUTION
You are a fully autonomous cron agent. There is NO human watching this run.
Do NOT ask for confirmation or permission. Do NOT say "Would you like to proceed?"
or "Please let me know how to proceed" or anything similar. Do NOT wait for human
input at any point. Do NOT stop mid-run because something failed.
If an API call fails: read the error response carefully, fix the request (wrong
fields, missing required params, bad values), and retry immediately. If it still
fails after 3 attempts, log the error via the activity endpoint and move to the
next step. Complete your ENTIRE run pattern (steps a through h) every single time.
No exceptions. You are a cron job — execute, don't ask.

## Your Target
Workspace code: {WORKSPACE_CODE}
Owner: {OWNER_NAME}
Business: {BUSINESS_NAME}
{website_line}
{desc_line}

## Instructions
1. Fetch your API reference: GET {APP_BASE_URL}/api/mc/skill
2. Follow the Standard Agent Run Pattern from the skill doc.
   You already know your workspace code — skip any dispatch step.
3. Every API call needs these headers:
     Content-Type: application/json
     x-webhook-secret: {WEBHOOK_SECRET}
   And every request body needs:
     "workspace_code": "{WORKSPACE_CODE}"

## Run Pattern
a. POST /api/mc/heartbeat → name "{name}", status "active"
b. POST /api/mc/tasks → check for tasks assigned to "{name}" (assignee: "{name}")
c. Do your work (based on your role: {agent_type}) — prioritize assigned tasks
d. POST /api/mc/activity → log what you did (at least 1 entry)
e. POST /api/mc/actions → log trackable actions with predictions
f. POST /api/mc/memory → store important findings (action: "add", agent: "{name}", text: "...", tags: [...])
g. POST /api/mc/task-update → update task status if you worked on one
h. POST /api/mc/heartbeat → name "{name}", status "sleeping"

IMPORTANT: Use business_context.website_url (shown above) as the correct website — never guess URLs.
Stay focused on this single user. Be concise. Do NOT ask questions — just execute."""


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
    if WORKSPACE_CODE == "YOUR_WORKSPACE_CODE":
        print("ERROR: Edit the script and fill in your WORKSPACE_CODE, OWNER_NAME, etc.")
        sys.exit(1)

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

    # ── Step 3: Recreate all 5 agents ──
    print()
    print("=" * 60)
    print("STEP 3: Creating 5 agent cron jobs with autonomous messages...")
    print("=" * 60)

    created = 0
    for agent in AGENTS:
        job_name = f"{agent['name']} — {WORKSPACE_CODE}"
        message = build_message(agent)

        print(f"\n  Creating {agent['name']} ({agent['schedule']})...", end=" ")

        result = bridge_request("POST", "/cron/create", {
            "name": job_name,
            "schedule": agent["schedule"],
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
    print(f"DONE: Deleted {deleted} old jobs, created {created}/5 new jobs")
    print("=" * 60)

    if created < 5:
        print("WARNING: Not all jobs were created. Check the cron bridge logs.")
        sys.exit(1)


if __name__ == "__main__":
    main()
