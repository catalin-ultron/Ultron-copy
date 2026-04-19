import asyncio
import hashlib
import json
import logging
import time
import random
import urllib.parse
import httpx
from typing import Optional, List, Dict

log = logging.getLogger(__name__)
log.setLevel(logging.INFO)
if not log.handlers:
    log.addHandler(logging.StreamHandler())

class GmailCookiePool:
    def __init__(self, accounts: List[Dict]):
        self.accounts = [
            {
                **account,
                "last_used_ts": 0.0,
                "consecutive_errors": 0,
                "disabled": False
            } for account in accounts
        ]
        self.lock = asyncio.Lock()

    async def pick(self) -> Optional[Dict]:
        async with self.lock:
            enabled_accounts = [acc for acc in self.accounts if not acc["disabled"]]
            if not enabled_accounts:
                return None
            account = min(enabled_accounts, key=lambda x: x["last_used_ts"])
            account["last_used_ts"] = time.time()
            return account

    async def report_success(self, email: str):
        async with self.lock:
            for account in self.accounts:
                if account["email"] == email:
                    account["consecutive_errors"] = 0
                    break

    async def report_error(self, email: str):
        async with self.lock:
            for account in self.accounts:
                if account["email"] == email:
                    account["consecutive_errors"] += 1
                    if account["consecutive_errors"] >= 3:
                        account["disabled"] = True
                        log.warning(f"Account {email} disabled due to too many errors.")
                    break

    def __len__(self):
        return sum(1 for acc in self.accounts if not acc["disabled"])

def sapisidhash(sapisid: str, origin: str) -> str:
    timestamp = int(time.time())
    sha1_hex = hashlib.sha1(f"{timestamp} {sapisid} {origin}".encode()).hexdigest()
    return f"{timestamp}_{sha1_hex}"

async def verify_gmail_with_pool(client: httpx.AsyncClient, pool: GmailCookiePool, email: str) -> Dict:
    account = await pool.pick()
    if not account:
        return {"status": "unknown", "confidence": 0.3, "method": "pool_empty"}

    url = "https://googleapis.com/v2/people/lookup"
    params = [
        ("id", email),
        ("type", "EMAIL"),
        ("matchType", "LENIENT"),
        ("requestMask.includeField.paths", "person.name"),
        ("requestMask.includeField.paths", "person.email"),
        ("requestMask.includeField.paths", "person.metadata"),
    ]
    c = account["cookies"]
    origin = "https://photos.google.com"
    api_key = "AIzaSyAa2odBewW-sPJu3jMORr0aNedh3YlkiQc"
    sapisid = c.get("SAPISID", "")
    headers = {
        "Host": "people-pa.clients6.google.com",
        "Authorization": f"SAPISIDHASH {sapisidhash(sapisid, origin)}",
        "X-Goog-Api-Key": api_key,
        "Origin": origin,
        "Referer": origin,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; rv:68.0) Gecko/20100101 Firefox/68.0",
        "Connection": "Keep-Alive",
    }

    await asyncio.sleep(random.uniform(0.8, 2.0))
    try:
        response = await client.get(url, headers=headers, params=params, cookies=account["cookies"], timeout=15)
        log.info(f"people_pa {email} via {account['email']}: HTTP {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            log.info(f"people_pa body preview: {str(data)[:200]}")
            people = data.get("people") or {}
            if isinstance(people, dict):
                people_iter = people.values()
            else:
                people_iter = people
            for person in people_iter:
                if not isinstance(person, dict):
                    continue
                if person.get("personId") or person.get("names") or person.get("emails"):
                    await pool.report_success(account["email"])
                    return {"status": "valid", "confidence": 0.92, "method": "people_pa"}
            await pool.report_success(account["email"])
            return {"status": "invalid", "confidence": 0.9, "method": "people_pa"}
        elif response.status_code in (401, 403):
            await pool.report_error(account["email"])
            return {"status": "unknown", "confidence": 0.3, "method": "people_pa_auth_error"}
        elif response.status_code == 429:
            await pool.report_error(account["email"])
            return {"status": "unknown", "confidence": 0.3, "method": "people_pa_rate_limited"}
        else:
            log.warning(f"Unexpected status {response.status_code}: {response.text[:300]}")
            await pool.report_error(account["email"])
            return {"status": "unknown", "confidence": 0.3, "method": f"people_pa_http_{response.status_code}"}
    except Exception as e:
        log.exception(f"Exception during request: {e}")
        try:
            await pool.report_error(account["email"])
        except Exception:
            pass
        return {"status": "unknown", "confidence": 0.3, "method": "people_pa_exception"}

async def load_pool_from_supabase(project_ref: str, pat: str) -> GmailCookiePool:
    url = f"https://api.supabase.com/v1/projects/{project_ref}/database/query"
    headers = {"Authorization": f"Bearer {pat}"}
    body = {"query": "SELECT email, cookies FROM google_cookie_pool WHERE is_active = true"}
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(url, headers=headers, json=body)
            response.raise_for_status()
            raw = response.json()
            rows = raw if isinstance(raw, list) else raw.get("result", []) or []
            accounts = []
            for row in rows:
                email = row["email"]
                cookies = row["cookies"]
                if isinstance(cookies, list):
                    cookies = {cookie["name"]: cookie["value"] for cookie in cookies}
                accounts.append({"email": email, "cookies": cookies})
            log.info(f"Loaded {len(accounts)} accounts from Supabase.")
            return GmailCookiePool(accounts)
    except Exception as e:
        log.error(f"Error loading pool from Supabase: {e}")
        return GmailCookiePool([])