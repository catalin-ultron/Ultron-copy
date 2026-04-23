import json, os, urllib.request, time
CF_ACC = os.environ["CF_ACC"]
CF_KEY = os.environ["CF_KEY"]
CF_EMAIL = os.environ["CF_EMAIL"]
DB_ID = open("/tmp/d1_id").read().strip()
caps = json.load(open("/tmp/viral_captions_production.json"))
print(f"ingesting {len(caps)} captions")

def d1(sql, params=None):
    body = {"sql": sql}
    if params: body["params"] = params
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{CF_ACC}/d1/database/{DB_ID}/query",
        data=json.dumps(body).encode(),
        headers={"X-Auth-Email":CF_EMAIL,"X-Auth-Key":CF_KEY,"Content-Type":"application/json"})
    for t in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                d = json.loads(r.read())
                if d.get("success"): return d
                print(f"err: {d.get('errors')}")
        except urllib.error.HTTPError as e:
            print(f"http {e.code}: {e.read().decode()[:200]}")
        except Exception as e: print(f"err: {e}")
        time.sleep(2)
    return None

d1("DELETE FROM captions")
# 8 cols × 10 rows = 80 params, safely under 100 cap
BATCH = 10
inserted = 0
for i in range(0, len(caps), BATCH):
    chunk = caps[i:i+BATCH]
    placeholders = ",".join(["(?,?,?,?,?,?,?,?)"] * len(chunk))
    sql = f"INSERT OR REPLACE INTO captions (id, category, tone, structure, variables, cta_type, tags, length_target) VALUES {placeholders}"
    params = []
    for c in chunk:
        params.extend([
            c["id"],
            c.get("category","educational"),
            c.get("tone","direct"),
            c["structure"],
            json.dumps(c.get("variables") or []),
            c.get("cta_type","save"),
            json.dumps(c.get("tags") or []),
            c.get("length_target","medium"),
        ])
    r = d1(sql, params)
    if r: inserted += len(chunk)
    else: print(f"batch {i} FAIL")
print(f"DONE: {inserted}")
