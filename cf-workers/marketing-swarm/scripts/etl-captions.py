"""
Caption enrichment: adds missing metadata (category, tone, cta_type, length_target)
+ better tags via CF Workers AI (Gemma 3 12B), using the provided examples to infer.
Leaves structure + variables untouched (they're fine).
"""
import json, os, re, sys, time
import urllib.request, urllib.error

CF_ACC = os.environ["CF_ACC"]
CF_AI_TOKEN = os.environ["CF_AI_TOKEN"]
SRC = "/tmp/assets-claude/viral_captions_library.json"
OUT = "/tmp/viral_captions_production.json"
LOG = "/tmp/etl_captions.log"

def log(m):
    ts = time.strftime("%H:%M:%S")
    open(LOG,"a").write(f"[{ts}] {m}\n")
    print(f"[{ts}] {m}", flush=True)

def cf_ai(prompt, max_tokens=4096):
    url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACC}/ai/v1/chat/completions"
    body = json.dumps({
        "model": "@cf/google/gemma-3-12b-it",
        "messages": [{"role":"user","content": prompt}],
        "max_tokens": max_tokens,
        "temperature": 0.1,
    }).encode()
    req = urllib.request.Request(url, data=body,
        headers={"Authorization": f"Bearer {CF_AI_TOKEN}", "Content-Type":"application/json"})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read())["choices"][0]["message"]["content"]
        except Exception as e:
            log(f"cf ai err {a+1}: {e}")
            time.sleep(2*(a+1))
    return None

def strip_fence(s):
    s = s.strip()
    if s.startswith("```"):
        s = re.sub(r"^```(?:json)?\s*", "", s)
        s = re.sub(r"\s*```$", "", s)
    return s.strip()

def stringify_example(cap, max_chars=1200):
    """Reconstruct caption text from variable examples for AI to read."""
    struct = cap.get("structure","")
    vars_map = {v["name"]: v.get("example","") for v in cap.get("variables") or []}
    out = struct
    for name, ex in vars_map.items():
        out = out.replace(f"{{{name}}}", ex)
    return out[:max_chars]

def enrich_batch(batch):
    items = []
    for i, cap in enumerate(batch):
        items.append({
            "i": i,
            "caption_text": stringify_example(cap),
            "platforms": cap.get("platform", []),
            "existing_tags": cap.get("tags", []),
        })
    prompt = f"""You classify viral social-media captions. For each caption, infer metadata from the text.

INPUT:
{json.dumps(items)}

For each input, emit a JSON object with:
- "i": pass through
- "category": ONE of: story | listicle | hot_take | educational | proof | question | contrarian_listicle | cta_heavy
- "tone": ONE of: direct | casual | formal | spicy | vulnerable | bold | cheeky | contrarian | encouraging | urgent
- "cta_type": ONE of: save | share | comment | follow | click | dm
- "length_target": ONE of: short | medium | long (short <200 chars, medium 200-500, long 500+)
- "tags": array of AT LEAST 5 tags from: structure_*, tone_*, audience_* (founders|creators|fitness|finance|parents|students|general), cta_mechanic_* (comment_bait|dm_trigger|save_trigger|share_trigger), length_*. KEEP and dedupe the existing_tags.

Return ONLY a JSON array, same order. No markdown, no commentary."""
    out = cf_ai(prompt, max_tokens=6000)
    if not out: return None
    try:
        arr = json.loads(strip_fence(out))
    except Exception as e:
        log(f"parse fail: {e}; first 200: {out[:200]}")
        return None
    return arr

def main():
    open(LOG,"w").close()
    raw = json.load(open(SRC))
    log(f"loaded {len(raw)} captions")
    BATCH = 10  # smaller — captions are large
    enriched = []
    for i in range(0, len(raw), BATCH):
        chunk = raw[i:i+BATCH]
        log(f"batch {i}-{i+len(chunk)-1}")
        r = enrich_batch(chunk)
        for j, cap in enumerate(chunk):
            meta = r[j] if r and j < len(r) else None
            if meta:
                cap["category"] = meta.get("category", "educational")
                cap["tone"] = meta.get("tone", "direct")
                cap["cta_type"] = meta.get("cta_type", "save")
                cap["length_target"] = meta.get("length_target", "medium")
                # merge + dedupe tags
                old = cap.get("tags") or []
                new = meta.get("tags") or []
                cap["tags"] = list(dict.fromkeys(old + new))
            else:
                # fallback
                cap["category"] = "educational"
                cap["tone"] = "direct"
                cap["cta_type"] = "save"
                cap["length_target"] = "medium"
                cap.setdefault("tags", [])
                cap["tags"].append("enrichment_fallback")
            enriched.append(cap)
    json.dump(enriched, open(OUT,"w"), indent=2)
    log(f"=== DONE: {len(enriched)} ===")

if __name__ == "__main__":
    main()
