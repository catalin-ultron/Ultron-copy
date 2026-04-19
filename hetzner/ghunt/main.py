import os
import json
import asyncio
from datetime import datetime, timedelta
from fastapi import FastAPI, HTTPException, Header
from pydantic import BaseModel
import httpx

app = FastAPI()

GHUNT_BURNERS = json.loads(os.getenv("GHUNT_BURNERS", "[]"))
VERIFY_SECRET = os.getenv("VERIFY_SECRET", "")
rate_limited_until: dict[int, datetime | None] = {i: None for i in range(len(GHUNT_BURNERS))}
_lock = asyncio.Lock()

class VerifyRequest(BaseModel):
    email: str


def _pick_account() -> tuple[dict, int] | None:
    """Pick the next non-rate-limited account in round-robin order."""
    now = datetime.now()
    n = len(GHUNT_BURNERS)
    for offset in range(n):
        i = offset % n
        rl = rate_limited_until.get(i)
        if rl is None or rl < now:
            return GHUNT_BURNERS[i], i
    return None  # all exhausted


async def verify_email(email: str) -> dict:
    n = len(GHUNT_BURNERS)
    tried: set[int] = set()

    async with httpx.AsyncClient(follow_redirects=False, timeout=10) as client:
        for _ in range(n):
            pick = _pick_account()
            if pick is None or (pick[1] in tried):
                break
            account, idx = pick
            tried.add(idx)

            cookie_str = "; ".join(f"{k}={v}" for k, v in account["cookies"].items())
            headers = {
                "Cookie": cookie_str,
                "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
            }

            # PRIMARY: gxlu endpoint (cookies only, no OAuth needed)
            try:
                resp = await client.get(
                    f"https://gmail.google.com/mail/gxlu?email={email}",
                    headers=headers,
                )
                if resp.status_code == 200:
                    cl = int(resp.headers.get("content-length", "0"))
                    exists = cl > 0
                    print(f"[acct {idx}] gxlu {email} -> {'EXISTS' if exists else 'NOT_EXISTS'} (cl={cl})")
                    return {"exists": exists, "method": "gxlu", "account_used": idx}
                elif resp.status_code == 429:
                    rate_limited_until[idx] = datetime.now() + timedelta(seconds=600)
                    print(f"[acct {idx}] gxlu {email} -> 429 rate_limited")
                    continue
                elif resp.status_code in (401, 403):
                    print(f"[acct {idx}] gxlu {email} -> {resp.status_code} degraded, trying next")
                    continue
                # Any other status: fall through to people-pa
            except Exception as e:
                print(f"[acct {idx}] gxlu error: {e}")

            # FALLBACK: people-pa (uses oauth_token)
            try:
                resp = await client.post(
                    "https://people.pa.googleapis.com/v1/people:lookup",
                    headers={"Authorization": f"Bearer {account['oauth_token']}"},
                    json={
                        "personKey": email,
                        "requestMask": {"includeField": {"paths": ["person.name"]}},
                    },
                )
                if resp.status_code == 200:
                    exists = bool(resp.json().get("personKey"))
                    print(f"[acct {idx}] people-pa {email} -> {'EXISTS' if exists else 'NOT_EXISTS'}")
                    return {"exists": exists, "method": "people-pa", "account_used": idx}
                elif resp.status_code == 429:
                    rate_limited_until[idx] = datetime.now() + timedelta(seconds=600)
                    print(f"[acct {idx}] people-pa {email} -> 429 rate_limited")
                elif resp.status_code in (401, 403):
                    print(f"[acct {idx}] people-pa {email} -> {resp.status_code} token expired")
            except Exception as e:
                print(f"[acct {idx}] people-pa error: {e}")

    print(f"[all] EXHAUSTED checking {email}")
    return {"exists": None, "method": "exhausted", "account_used": -1, "error": "all_accounts_exhausted"}


@app.post("/verify")
async def verify(request: VerifyRequest, x_verify_secret: str = Header(None)):
    if not VERIFY_SECRET or x_verify_secret != VERIFY_SECRET:
        raise HTTPException(status_code=401, detail="Invalid secret")
    return await verify_email(request.email)


@app.get("/health")
async def health():
    now = datetime.now()
    rl_count = sum(1 for v in rate_limited_until.values() if v and v > now)
    return {"ok": True, "accounts": len(GHUNT_BURNERS), "rate_limited": rl_count}
