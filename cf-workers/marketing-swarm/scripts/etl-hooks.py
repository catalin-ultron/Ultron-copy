"""
One-shot ETL: viral_hooks_factory.json → production schema → D1.
Uses CF Workers AI (Gemma 3 12B) to enrich missing fields in batches.
Runs in background; writes progress to /tmp/etl_progress.log.
"""
import json, os, re, sys, time, hashlib
import urllib.request, urllib.error

CF_ACC = os.environ["CF_ACC"]
CF_AI_TOKEN = os.environ["CF_AI_TOKEN"]
CF_KEY = os.environ["CF_KEY"]
CF_EMAIL = os.environ["CF_EMAIL"]
DB_ID = open("/tmp/d1_id").read().strip()
SRC = "/tmp/assets-claude/viral_hooks_factory.json"
OUT = "/tmp/viral_hooks_production.json"
LOG = "/tmp/etl_progress.log"

VALID_TYPES = {"number","noun","phrase","verb_phrase","timeframe","age_range",
               "amount","outcome","pain_point","audience","skill","item","topic","string"}

def log(msg):
    ts = time.strftime("%H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line, flush=True)
    with open(LOG,"a") as f: f.write(line+"\n")

def slug(category, idx):
    prefix = {"Educational":"edu","Storytelling":"story","Myth_Busting":"myth",
              "Authority":"auth","Comparison":"comp","Day_In_The_Life":"ditl",
              "Random":"misc"}.get(category, category.lower()[:4])
    return f"{prefix}-{idx:04d}"

def cf_ai(prompt, model="@cf/google/gemma-3-12b-it", max_tokens=4096):
    url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACC}/ai/v1/chat/completions"
    body = json.dumps({
        "model": model,
        "messages": [{"role":"user","content": prompt}],
        "max_tokens": max_tokens,
        "temperature": 0.2,
    }).encode()
    req = urllib.request.Request(url, data=body,
        headers={"Authorization": f"Bearer {CF_AI_TOKEN}", "Content-Type":"application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                d = json.loads(r.read())
                return d["choices"][0]["message"]["content"]
        except Exception as e:
            log(f"CF AI call failed ({attempt+1}/3): {e}")
            time.sleep(3*(attempt+1))
    return None

def strip_fence(s):
    # tolerate ```json fences
    s = s.strip()
    if s.startswith("```"):
        s = re.sub(r"^```(?:json)?\s*", "", s)
        s = re.sub(r"\s*```$", "", s)
    return s.strip()

def process_batch(raw_items, start_idx):
    """Send a batch to CF AI, get back enriched JSON."""
    batch_json = json.dumps([{"i": i, "category": x["category"],
                              "hook_template": x["hook_template"],
                              "existing_tags": x.get("tags",[])} for i,x in enumerate(raw_items)])
    prompt = f"""You are enriching viral social media hook templates for a marketing system.

INPUT (array of hooks with category + template + existing tags):
{batch_json}

For each hook, emit an enriched object with these fields:
1. "i": pass through the index
2. "hook_template": fix ALL placeholders to {{snake_case}} form. Replace raw "X" / "(insert ...)" / "(insert X)" with descriptive snake_case slots. Fix obvious typos (e.g. "to to" → "to"). Preserve meaning.
3. "variables": array of {{"name":"slot","type":"TYPE","example":"short example"}}. One entry per unique {{slot}} in the template. Types: number|noun|phrase|verb_phrase|timeframe|age_range|amount|outcome|pain_point|audience|skill|item|topic.
4. "tags": array of AT LEAST 3 tags drawn from these families:
   - structure_* : listicle, before_after, question, hot_take, declarative, comparison, tutorial, confession
   - tone_* : bold, vulnerable, cheeky, contrarian, encouraging, urgent, curious
   - audience_* : founders, creators, fitness, finance, parents, students, general
   - hook_mechanic_* : curiosity_gap, authority_transfer, time_bound, age_bound, cheat_code, regret_frame, pattern_break

Return ONLY a JSON array, no markdown, no commentary. One object per input hook, in the same order."""
    out = cf_ai(prompt, max_tokens=8192)
    if not out: return None
    out = strip_fence(out)
    try:
        arr = json.loads(out)
    except Exception as e:
        log(f"parse fail batch@{start_idx}: {e}; first 200 chars: {out[:200]}")
        return None
    # Build enriched rows with original category + assigned id
    enriched = []
    for item in arr:
        idx = item.get("i")
        if idx is None or idx >= len(raw_items): continue
        orig = raw_items[idx]
        enriched.append({
            "id": slug(orig["category"], start_idx + idx),
            "category": orig["category"],
            "hook_template": item.get("hook_template") or orig["hook_template"],
            "variables": item.get("variables", []),
            "tags": item.get("tags", orig.get("tags",[])),
        })
    return enriched

def main():
    open(LOG,"w").close()
    raw = json.load(open(SRC))
    log(f"loaded {len(raw)} raw hooks")
    # Drop "Random" category junk drawer
    before = len(raw)
    raw = [x for x in raw if x.get("category") != "Random"]
    log(f"dropped {before-len(raw)} Random hooks → {len(raw)} remaining")
    # Renumber the original array
    for i,x in enumerate(raw): x["_idx"] = i

    BATCH = 25
    all_enriched = []
    for i in range(0, len(raw), BATCH):
        chunk = raw[i:i+BATCH]
        log(f"batch {i}-{i+len(chunk)-1} ({len(all_enriched)}/{len(raw)} done)")
        result = None
        for tries in range(2):
            result = process_batch(chunk, i)
            if result: break
            log(f"retrying batch {i}...")
        if not result:
            log(f"batch {i} failed after retries, using fallback (orig data + synth ids/tags)")
            # Fallback: preserve original with minimal transform
            for j,x in enumerate(chunk):
                template = x["hook_template"]
                # naive placeholder regex
                slots = re.findall(r"\{(\w+)\}", template)
                all_enriched.append({
                    "id": slug(x["category"], i+j),
                    "category": x["category"],
                    "hook_template": template,
                    "variables": [{"name":s,"type":"phrase","example":""} for s in set(slots)],
                    "tags": x.get("tags",[]) + ["enrichment_fallback"],
                })
        else:
            all_enriched.extend(result)
        # Periodic save
        if (i // BATCH) % 10 == 0:
            json.dump(all_enriched, open(OUT+".partial","w"))

    json.dump(all_enriched, open(OUT,"w"), indent=2)
    log(f"=== DONE === {len(all_enriched)} hooks written to {OUT}")

if __name__ == "__main__":
    main()
