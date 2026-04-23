# Template contract

Every template lives under `templates/<format_id>/` and ships exactly three files:

```
templates/<format_id>/
  v1-preview.html     # full self-contained HTML carousel preview (1080x1350 per slide)
  meta.json           # format metadata (recipe, tags, style, jtbd, etc)
  slots.json          # slot schema — what the narrator can fill at render time
```

## `meta.json` shape

```jsonc
{
  "id": "claude_code_md",            // folder name = format_id
  "name": "CLAUDE_CODE.md Explainer",
  "version": 1,
  "source": "builtin",               // builtin | user | community
  "visibility": "public",            // public | private
  "recipe_id": "teach",              // one of Recipe IDs in types.ts
  "job_to_be_done": "explainer",     // case_study | listicle | tutorial | explainer | announcement | comparison
  "language": "en",
  "length_slides": 6,
  "slide_types": ["hook","body","list","body","stats","cta"],
  "tags": ["dark_ui","retro_os","founder_tone","claude_code"],
  "style_preset": {
    "font": "clean",
    "surface": "paper",
    "accent": "orange",
    "format": "instagram-square",
    "bgType": "grid"
  },
  "status": "published"
}
```

## `slots.json` shape

Slots are the fillable parts of the template. Each entry says what the narrator must produce.

```jsonc
{
  "slide_0": { "title": {"type": "string", "max": 28}, "subtitle": {"type": "string", "max": 60} },
  "slide_1": { "headline": {"type": "string", "max": 90}, "body": {"type": "string", "max": 220} },
  "slide_2": { "items": {"type": "array", "of": "string", "min": 3, "max": 6, "itemMax": 140} }
  // ... one entry per slide
}
```

## Why this contract

- One script (`scripts/ingest-templates.py`) walks this folder, uploads `v1-preview.html` to R2, and upserts a row in D1 `formats`.
- User-submitted templates go through the same script with `source: "user"` and an `owner_user_id`.
- Thumbnails are generated separately (Remotion studio).
- HTML lives in R2 (cheap blob storage); D1 stays as a fast metadata index.

## R2 layout

```
ultron-content-factory/
  formats/<format_id>/v<version>/template.html
  formats/<format_id>/v<version>/slots.json
  formats/<format_id>/v<version>/thumbnail.webp     (optional)
```
