# Ultron — Claude Code Session Rules

## PRODUCTION BRANCH — NON-NEGOTIABLE

**Production branch: `claude/ultron-production-updates-dYqgn`**

Google Cloud Build deploys from this branch. Every other branch is just a dev branch — pushing there does NOT ship code.

Rules:
- The working dev branch (whatever it is for the current session) is where you commit and iterate.
- When the user says "push to production", "deploy", "ship", or "let google pick it up" → push the current HEAD to `claude/ultron-production-updates-dYqgn`.
- If you need to test anything that requires deployed code (chat SSE, cron routes, system prompts), the code MUST be on `claude/ultron-production-updates-dYqgn`.
- Never ask "which branch deploys?" — it's this one, always.

## DELEGATE TO CF WORKERS AI — DEFAULT, NOT OPTIONAL

Opus burns budget on every token. The user wants 80%+ of bulk work delegated to CF Workers AI models, which are paid per-Neuron from a separate pool.

### The `!delegate:` accountability marker

When the user prepends `!delegate:` to a prompt, Opus MUST execute the bulk of the work via CF Workers AI. Opus only:
- Decides the plan
- Picks model + preset
- Spawns `cf` calls
- Reviews/integrates outputs

If `!delegate:` is present and Opus generates >5 lines of code itself, it has failed the directive.

Without the marker, Opus still defaults to delegation per the rules below — the marker just escalates from "default" to "mandatory."

### The delegation primitive: `cf` (no Claude middleman)

```bash
/home/user/ultron/.claude/agents/cf <MODEL> <PRESET> <TASK_FILE_OR_DASH>
```

- Reads task from file OR stdin if last arg is `-`
- Runs `cf_loop.py` with output → `/tmp/cf_out_<id>.txt`, stderr → `/tmp/cf_err_<id>.txt`
- Prints one line: `CF_OUT=… CF_ERR=… EXIT=… ITERS=…`
- Opus then `Read`s the output file ONLY when it needs to review/apply

No Claude sub-agent wrapper. The CF Workers AI model IS the worker. The Bash tool result is tiny so Opus's context stays clean.

### Two modes

**Mode 1 — text-only** (CF returns text, Opus applies via Edit/Write):
- Preset: `none`
- Use for: pure generation (code, templates, SQL, summaries, JSON extraction)

**Mode 2 — agentic** (CF model drives, has `run_bash`/`read_file`/`write_file`/`list_files` and optionally `http_get`):
- Preset: `exec` or `http`
- Use for: multi-step tasks (scaffold project, fix-until-tests-pass, install-and-build, multi-file refactors)

### Verified-working model matrix (all paths tested end-to-end on this account)

| Use case | Model | Preset | Notes |
|----------|-------|--------|-------|
| Code generation (default) | `@cf/qwen/qwen2.5-coder-32b-instruct` | none | Cleanest TS/Python output |
| Code requiring reasoning | `@cf/qwen/qwen3-30b-a3b-fp8` | none | Larger context, thinks before coding |
| Short text / commit msgs | `@cf/meta/llama-3.1-8b-instruct` | none | Fastest, cheapest |
| JSON extraction | `@cf/google/gemma-3-12b-it` | none | Strip ```json fences in output |
| Long-form reasoning, text-only | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | none | NEVER use in exec mode |
| **Agentic default** | `@cf/qwen/qwen3-30b-a3b-fp8` | exec | Best tool-call quality |
| Agentic alternative | `@cf/google/gemma-4-26b-a4b-it` | exec | Talkier but reliable |
| Agentic OpenAI-style | `@cf/openai/gpt-oss-20b` | exec | Fast |
| Agentic heavy reasoning | `@cf/openai/gpt-oss-120b` | exec | Pricier |
| Agentic lighter | `@cf/mistralai/mistral-small-3.1-24b-instruct` | exec | Mistral dialect handled internally |
| Web fetch + reason | any agentic model above | http | Adds `http_get` tool |

`@cf/meta/llama-3.3-70b-instruct-fp8-fast` is **HARD-BLOCKED** in Mode 2 — CF's tool-call plumbing for it loses context across turns and loops infinitely. The orchestrator refuses with exit 2.

### Decision tree (run mentally before any action)

1. Is the user asking for code/SQL/markdown/tests/templates >5 lines? → `cf <coder-model> none` (Mode 1) and Edit/Write the result.
2. Is it multi-file or "do X then verify Y"? → `cf @cf/qwen/qwen3-30b-a3b-fp8 exec` (Mode 2).
3. Is it data extraction / log parsing / JSON shaping? → `cf @cf/google/gemma-3-12b-it none`.
4. Is it research / fetch + summarize? → `cf @cf/qwen/qwen3-30b-a3b-fp8 http` (or http+exec if it should also write a report file).
5. Is it ≤5 lines / surgical Edit / git op / architecture decision / debugging reasoning? → Opus does it directly.

If unsure between (1) and (2): pick (2) — agentic is strictly more capable.

### Standard invocation pattern

For any non-trivial task Opus delegates:

```bash
# Pipe the task via stdin (no escaping nightmares)
/home/user/ultron/.claude/agents/cf <MODEL> <PRESET> - << 'TASK'
<full task description here, including paths, requirements, expected output format>
TASK
```

Then `Read` the `CF_OUT=` path returned in the result. For Mode 2 the output file is just the model's final summary; the actual work is already on disk.

### What stays with Opus (the 20%)

- Architecture and approach decisions
- Codebase navigation (Grep, Glob, targeted Read)
- Surgical Edits (1–5 lines)
- Git operations, PR creation, GitHub MCP calls
- Supabase Management API calls
- Error diagnosis / root-cause reasoning
- Reviewing CF outputs and deciding integration

Credentials (CF account, Supabase PAT) live in `.claude/credentials.md` and are auto-loaded by `cf_loop.py`. Never echo them.

## SUPABASE — DIRECT CONTROL

Never give SQL to the user to run manually. Always execute directly via the Management API.
Credentials and project ref are in `.claude/credentials.md`.

```bash
curl -s -X POST "https://api.supabase.com/v1/projects/PROJECT_REF/database/query" \
  -H "Authorization: Bearer SUPABASE_PAT" \
  -H "Content-Type: application/json" \
  -d '{"query": "SQL HERE"}'
```

Always verify after running: query `information_schema` or `SELECT 1` to confirm.

## GIT — ONE COMMIT ONE PUSH

- Batch ALL changes (code + config + gitignore) into a single commit before pushing.
- If push fails (secret scanning, hooks), fix with `git reset HEAD~1`, fix locally, recommit once.
- Never push twice for the same logical task — each push triggers a Cloud Build.

## FILE READING — STAY LEAN

1. Use `Grep` to find line numbers first.
2. Read only with `offset` + `limit` targeting the relevant section.
3. Never read a full large file (chat-tools.ts, route.ts etc are 8000+ lines).

## WHAT STAYS WITH OPUS

- Codebase navigation (Grep, Glob, Read)
- Architecture and approach decisions
- Applying edits (Edit tool)
- Git operations
- Supabase API calls
- Error diagnosis and root cause analysis
