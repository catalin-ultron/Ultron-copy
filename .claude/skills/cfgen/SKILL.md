---
name: cfgen
description: One-shot delegation to CF Workers AI. Routes to the right model automatically. Usage: /cfgen <task>  |  /cfgen --model=qwen3 --exec <task>  |  /cfgen --json <task>
---

Send a generation task to Cloudflare Workers AI via the verified `cf` wrapper. Default model is `@cf/qwen/qwen2.5-coder-32b-instruct` (Mode 1 codegen). Routes through `/home/user/ultron/.claude/agents/cf`.

Task: $ARGUMENTS

## Flag parsing

Inspect $ARGUMENTS for these flags (everything else is the task body):
- `--model=<short>` — short→full mapping:
  - `qwen-coder` → `@cf/qwen/qwen2.5-coder-32b-instruct`
  - `qwen3` → `@cf/qwen/qwen3-30b-a3b-fp8`
  - `gemma` → `@cf/google/gemma-3-12b-it`
  - `gemma4` → `@cf/google/gemma-4-26b-a4b-it`
  - `llama` → `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
  - `llama8` → `@cf/meta/llama-3.1-8b-instruct`
  - `oss` → `@cf/openai/gpt-oss-20b`
  - `oss120` → `@cf/openai/gpt-oss-120b`
  - `mistral` → `@cf/mistralai/mistral-small-3.1-24b-instruct`
- `--exec` — preset=exec (agentic, CF model writes files itself)
- `--http` — preset=http (agentic + http_get tool)
- `--json` — force model=gemma, preset=none, prepend "Output ONLY valid JSON, no markdown fences, no prose."

Defaults: model=qwen-coder, preset=none.

If `--exec`/`--http` is passed but `--model` is not, override model to `qwen3` (best agentic model verified on this account).

## Execute

1. Strip flags from $ARGUMENTS to get the bare task.
2. Write the task to a temp file via the Write tool.
3. Run via Bash:
   ```bash
   /home/user/ultron/.claude/agents/cf "<RESOLVED_MODEL>" "<RESOLVED_PRESET>" "<TASK_FILE>"
   ```
4. Read the `CF_OUT=...` path from the Bash result, then Read that file.
5. Present the output to the user. For exec/http modes, also show the iteration log (last few lines of CF_ERR).

## Examples
- `/cfgen write a Postgres function to slugify a text column` → qwen-coder, Mode 1
- `/cfgen --exec scaffold a vitest setup in /tmp/foo with one passing test` → qwen3, Mode 2
- `/cfgen --json extract names and emails from: <pasted text>` → gemma, JSON output
- `/cfgen --model=llama explain ZK proofs to a 12-year-old in one paragraph` → llama-3.3-70b, Mode 1
- `/cfgen --http fetch https://example.com and summarize the headlines` → qwen3, Mode 2 + http_get
