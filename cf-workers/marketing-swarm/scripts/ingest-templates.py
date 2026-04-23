#!/usr/bin/env python3
"""
Ingest template folders from `templates/<format_id>/` into R2 + D1 `formats`.

Contract (see templates/README.md):
  templates/<format_id>/
    v<version>-preview.html
    meta.json
    slots.json

For each folder:
  1. Upload HTML to R2 at: formats/<format_id>/v<version>/template.html
  2. Upload slots.json to R2 at: formats/<format_id>/v<version>/slots.json
  3. UPSERT a row in D1.formats with metadata + R2 pointers.

Same script handles user-submitted templates: pass --source=user --owner-user-id=<uuid>
and point --root at that user's staging directory.

Credentials come from /home/user/ultron/.claude/credentials.md or CF_* env vars.
"""
import argparse, json, os, re, sys, time, hashlib
import urllib.request, urllib.error
from pathlib import Path

CREDS_PATH = "/home/user/ultron/.claude/credentials.md"
DB_ID = "baa71bd5-5cc6-4b57-8f51-70cd8c99e549"
BUCKET = "ultron-content-factory"

def load_creds():
    t = open(CREDS_PATH).read()
    def grab(key):
        m = re.search(rf"{key}[^:]*:\s*([^\s]+)", t)
        return m.group(1) if m else None
    return {
        "CF_KEY": grab("CF_KEY") or grab("API Key"),
        "CF_ACC": grab("CF_ACC") or grab("Account ID"),
        "CF_EMAIL": grab("CF_EMAIL") or grab("CF_EMAIL"),
    }

CREDS = load_creds()
CF_KEY = os.environ.get("CF_KEY") or CREDS["CF_KEY"]
CF_ACC = os.environ.get("CF_ACC") or CREDS["CF_ACC"]
CF_EMAIL = os.environ.get("CF_EMAIL") or CREDS["CF_EMAIL"]

AUTH_HEADERS = {
    "X-Auth-Key": CF_KEY,
    "X-Auth-Email": CF_EMAIL,
}

def d1_query(sql, params=None):
    url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACC}/d1/database/{DB_ID}/query"
    body = {"sql": sql}
    if params is not None:
        body["params"] = params
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        headers={**AUTH_HEADERS, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())

def r2_put(key, content_bytes, content_type):
    """PUT an object to R2 via the Cloudflare R2 S3-compatible-ish API."""
    url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACC}/r2/buckets/{BUCKET}/objects/{key}"
    req = urllib.request.Request(
        url,
        data=content_bytes,
        method="PUT",
        headers={**AUTH_HEADERS, "Content-Type": content_type},
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()

REQUIRED_META_FIELDS = {"id", "name", "version", "recipe_id", "job_to_be_done", "length_slides", "slide_types", "tags", "style_preset"}

def validate_meta(meta, folder_name):
    missing = REQUIRED_META_FIELDS - set(meta.keys())
    if missing:
        raise ValueError(f"{folder_name}: meta.json missing required keys: {missing}")
    if meta["id"] != folder_name:
        raise ValueError(f"{folder_name}: meta.json.id ({meta['id']}) must match folder name")
    if len(meta["slide_types"]) != meta["length_slides"]:
        raise ValueError(f"{folder_name}: slide_types length != length_slides")

def preview_html_filename(folder: Path, version: int) -> Path:
    """Find the html file for this version. Supports vN-preview.html and v<N>-preview.html."""
    candidates = [
        folder / f"v{version}-preview.html",
        folder / f"v{version:02d}-preview.html",
        folder / "v1-preview.html",  # fallback
    ]
    for c in candidates:
        if c.exists():
            return c
    raise FileNotFoundError(f"No preview HTML found in {folder} for version {version}")

def ingest_one(folder: Path, source: str, owner_user_id: str | None, dry_run: bool) -> dict:
    meta = json.loads((folder / "meta.json").read_text())
    slots = json.loads((folder / "slots.json").read_text())
    validate_meta(meta, folder.name)

    version = int(meta["version"])
    html_path = preview_html_filename(folder, version)
    html_bytes = html_path.read_bytes()

    # R2 keys
    html_key = f"formats/{meta['id']}/v{version}/template.html"
    slots_key = f"formats/{meta['id']}/v{version}/slots.json"

    if not dry_run:
        r2_put(html_key, html_bytes, "text/html; charset=utf-8")
        r2_put(slots_key, json.dumps(slots, indent=2).encode(), "application/json")

    # UPSERT into D1.formats
    row = {
        "id": meta["id"],
        "name": meta["name"],
        "category_fit": json.dumps(meta.get("category_fit", [])),
        "slides": json.dumps(meta["slide_types"]),
        "length_slides": meta["length_slides"],
        "tags": json.dumps(meta.get("tags", [])),
        "weight": float(meta.get("weight", 1.0)),
        "source": source,
        "owner_user_id": owner_user_id,
        "visibility": meta.get("visibility", "public"),
        "version": version,
        "parent_id": meta.get("parent_id"),
        "html_r2_key": html_key,
        "preview_url": meta.get("preview_url"),
        "thumbnail_r2_key": meta.get("thumbnail_r2_key"),
        "slots_schema": json.dumps(slots),
        "recipe_id": meta["recipe_id"],
        "style_preset": json.dumps(meta["style_preset"]),
        "job_to_be_done": meta["job_to_be_done"],
        "language": meta.get("language", "en"),
        "status": meta.get("status", "published"),
        "updated_at": int(time.time()),
    }

    sql = """
INSERT INTO formats
(id, name, category_fit, slides, length_slides, tags, weight,
 source, owner_user_id, visibility, version, parent_id, html_r2_key,
 preview_url, thumbnail_r2_key, slots_schema, recipe_id, style_preset,
 job_to_be_done, language, status, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?,  ?, ?, ?, ?, ?, ?,  ?, ?, ?, ?, ?,  ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name=excluded.name,
  category_fit=excluded.category_fit,
  slides=excluded.slides,
  length_slides=excluded.length_slides,
  tags=excluded.tags,
  weight=excluded.weight,
  source=excluded.source,
  owner_user_id=excluded.owner_user_id,
  visibility=excluded.visibility,
  version=excluded.version,
  parent_id=excluded.parent_id,
  html_r2_key=excluded.html_r2_key,
  preview_url=excluded.preview_url,
  thumbnail_r2_key=excluded.thumbnail_r2_key,
  slots_schema=excluded.slots_schema,
  recipe_id=excluded.recipe_id,
  style_preset=excluded.style_preset,
  job_to_be_done=excluded.job_to_be_done,
  language=excluded.language,
  status=excluded.status,
  updated_at=excluded.updated_at;
"""
    params = [
        row["id"], row["name"], row["category_fit"], row["slides"], row["length_slides"], row["tags"], row["weight"],
        row["source"], row["owner_user_id"], row["visibility"], row["version"], row["parent_id"], row["html_r2_key"],
        row["preview_url"], row["thumbnail_r2_key"], row["slots_schema"], row["recipe_id"], row["style_preset"],
        row["job_to_be_done"], row["language"], row["status"], row["updated_at"],
    ]

    if not dry_run:
        d1_query(sql, params)

    return {
        "id": meta["id"],
        "version": version,
        "html_key": html_key,
        "html_bytes": len(html_bytes),
        "slots_slides": len(slots),
    }

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/home/user/ultron/cf-workers/marketing-swarm/templates",
                    help="directory containing <format_id>/ subfolders")
    ap.add_argument("--source", default="builtin", choices=["builtin", "user", "community"])
    ap.add_argument("--owner-user-id", default=None)
    ap.add_argument("--only", default=None, help="only ingest this format_id")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    root = Path(args.root)
    results = []
    for folder in sorted(root.iterdir()):
        if not folder.is_dir():
            continue
        if args.only and folder.name != args.only:
            continue
        if not (folder / "meta.json").exists():
            print(f"[skip] {folder.name}: no meta.json")
            continue
        try:
            r = ingest_one(folder, args.source, args.owner_user_id, args.dry_run)
            results.append(r)
            print(f"[ok]   {r['id']} v{r['version']} — {r['html_bytes']} html bytes, {r['slots_slides']} slot entries")
        except Exception as e:
            print(f"[fail] {folder.name}: {e}")

    print(f"\nIngested: {len(results)} template(s) {'(dry run)' if args.dry_run else ''}")

if __name__ == "__main__":
    main()
