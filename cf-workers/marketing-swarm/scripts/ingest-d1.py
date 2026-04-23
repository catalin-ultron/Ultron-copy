import json, os, urllib.request, time

CF_ACC = os.environ["CF_ACC"]
CF_KEY = os.environ["CF_KEY"]
CF_EMAIL = os.environ["CF_EMAIL"]
DB_ID = open("/tmp/d1_id").read().strip()
hooks = json.load(open("/tmp/viral_hooks_production.json"))
print(f"ingesting {len(hooks)} hooks")

def d1_query(sql, params=None):
    body = {"sql": sql}
    if params: body["params"] = params
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{CF_ACC}/d1/database/{DB_ID}/query",
        data=json.dumps(body).encode(),
        headers={
            "X-Auth-Email": CF_EMAIL,
            "X-Auth-Key": CF_KEY,
            "Content-Type":"application/json",
        },
    )
    for tries in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.loads(r.read())
                if d.get("success"): return d
                print(f"  d1 err: {d.get('errors')}")
        except Exception as e:
            print(f"  attempt {tries+1} err: {e}")
            time.sleep(2)
    return None

# Clear old rows if any
d1_query("DELETE FROM hooks")

# Batch insert ~30 rows per call with parameterized INSERT
BATCH = 15
inserted = 0
for i in range(0, len(hooks), BATCH):
    chunk = hooks[i:i+BATCH]
    placeholders = ",".join(["(?,?,?,?,?)"] * len(chunk))
    sql = f"INSERT OR REPLACE INTO hooks (id, category, hook_template, variables, tags) VALUES {placeholders}"
    params = []
    for h in chunk:
        params.extend([
            h["id"], h["category"], h["hook_template"],
            json.dumps(h.get("variables") or []),
            json.dumps(h.get("tags") or []),
        ])
    r = d1_query(sql, params)
    if r:
        inserted += len(chunk)
        if (i // BATCH) % 5 == 0:
            print(f"  {inserted}/{len(hooks)} inserted")
    else:
        print(f"  batch {i} FAILED, skipping")

print(f"=== DONE: {inserted} inserted ===")
