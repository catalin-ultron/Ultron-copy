# Swarm knowledge scripts

Two-stage pipeline to load the D1 knowledge DB (`ultron-swarm-knowledge`):

1. **etl-hooks.py** — reads a raw hooks JSON (e.g. Gemini's pass with `{category, hook_template, tags}`) and enriches each row via CF Workers AI (Gemma 3 12B):
   - Stable `id` slug per category
   - Every placeholder normalized to `{snake_case}`
   - Typed `variables` array
   - ≥3 tags across structure/tone/audience/hook_mechanic families
   - Drops the "Random" junk-drawer category

   Input: `SRC` path (default `/tmp/assets-claude/viral_hooks_factory.json`)
   Output: `OUT` path (default `/tmp/viral_hooks_production.json`)

2. **ingest-d1.py** — bulk-inserts the enriched JSON into D1 via the HTTP API, batched at 15 rows / call to stay under D1's 100 bound-params-per-statement limit.

## Environment

Both scripts read these env vars:

- `CF_ACC`            Cloudflare account ID
- `CF_KEY`            Cloudflare global API key (not token)
- `CF_EMAIL`          Cloudflare account email
- `CF_AI_TOKEN`       CLOUDFLARE_AI_TOKEN (for etl-hooks.py; pulled from Cloud Run)
- `/tmp/d1_id`        Text file containing the D1 database UUID

## Run

```bash
python3 scripts/etl-hooks.py      # raw → enriched
python3 scripts/ingest-d1.py      # enriched → D1
```

## Extending

Same pattern applies to `captions` and `formats` — copy, adapt the prompt + schema.

## Captions pipeline

- **etl-captions.py** — reads Gemini-emitted captions (structure + variables + tags already clean), enriches via CF Workers AI with the 4 missing metadata fields (`category`, `tone`, `cta_type`, `length_target`) plus expanded tags. Uses the provided variable examples to infer.
- **ingest-captions-d1.py** — bulk-inserts into the `captions` table (batch=10, 8 cols).

**Note**: the `platform` column was dropped. Captions (and hooks, formats) are treated as platform-agnostic — Director retrieval never filters by platform.

## Current state of D1 `ultron-swarm-knowledge`

| Table | Rows | Populated via |
|---|---|---|
| `hooks` | 992 | etl-hooks.py + ingest-d1.py |
| `captions` | 148 | etl-captions.py + ingest-captions-d1.py |
| `formats` | 0 | Built together with UI skills |
