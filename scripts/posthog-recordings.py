#!/usr/bin/env python3
"""
Create curated session-recording playlists — the watchlists you actually want.

Each playlist is a saved filter. New recordings that match the filter
automatically appear in the playlist, so this is set-and-forget.
"""
import json, time, urllib.request, urllib.error

POSTHOG_HOST = "https://eu.posthog.com"
PROJECT_ID = 145104
with open("/home/user/ultron/.claude/credentials.md") as f:
    creds = f.read()
PHX = [l for l in creds.splitlines() if "POSTHOG_PERSONAL_KEY" in l][0].split(": ")[1].strip()

def req(method, path, body=None):
    url = f"{POSTHOG_HOST}{path}"
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Authorization": f"Bearer {PHX}", "Content-Type": "application/json"}
    for attempt in range(5):
        r = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(r, timeout=30) as resp:
                return json.loads(resp.read())
        except urllib.error.HTTPError as e:
            body_txt = e.read().decode()[:400]
            if e.code in (502, 503, 504) or "DNS cache overflow" in body_txt:
                time.sleep(2 * (attempt + 1)); continue
            print(f"[{method} {path}] HTTP {e.code}: {body_txt}"); raise
        except Exception:
            time.sleep(2 * (attempt + 1)); continue
    raise RuntimeError(f"gave up: {method} {path}")

def events_filter(event_ids: list[str], date_from: str = "-60d", filter_test_accounts: bool = True) -> dict:
    """Build a session-recording filter that matches any of the given events."""
    return {
        "type": "filters",  # PostHog expects this literal
        "filters": {
            "events": [
                {"id": eid, "name": eid, "type": "events", "order": i}
                for i, eid in enumerate(event_ids)
            ],
            "order": "start_time",
            "date_from": date_from,
            "date_to": "null",
            "duration": [{"key": "active_seconds", "type": "recording", "value": 5, "operator": "gt"}],
            "filter_test_accounts": "true" if filter_test_accounts else "false",
            "filter_group": {"type": "AND", "values": [{"type": "AND", "values": []}]},
        },
    }

def upsert_playlist(name: str, description: str, event_ids: list[str],
                    date_from: str = "-60d", filter_test_accounts: bool = True,
                    pinned: bool = True):
    spec = events_filter(event_ids, date_from, filter_test_accounts)
    existing = req("GET", f"/api/projects/{PROJECT_ID}/session_recording_playlists/?limit=100")
    for p in existing.get("results", []):
        if p["name"] == name and (p.get("id") or 0) > 0:
            req("PATCH", f"/api/projects/{PROJECT_ID}/session_recording_playlists/{p['short_id']}/", {
                "description": description, "filters": spec["filters"],
                "type": spec["type"], "pinned": pinned,
            })
            print(f"  updated playlist {name} (short_id={p['short_id']})")
            return p
    created = req("POST", f"/api/projects/{PROJECT_ID}/session_recording_playlists/", {
        "name": name, "description": description, "filters": spec["filters"],
        "type": spec["type"], "pinned": pinned,
    })
    print(f"  created playlist {name} (short_id={created['short_id']})")
    return created

upsert_playlist(
    "Deal — high-intent investors",
    "Sessions on /deal where the visitor clicked Invest or was redirected to Stripe. Watch these.",
    ["deal_invest_clicked", "deal_checkout_opened"],
    date_from="-60d", filter_test_accounts=False,
)

upsert_playlist(
    "Deal — opened the term sheet",
    "Investors who clicked 'Review terms'. seconds_open tells you if they actually read.",
    ["deal_terms_opened"],
    date_from="-60d", filter_test_accounts=False,
)

upsert_playlist(
    "Deal — opened the deck",
    "Clicked the investment deck link. Top-of-funnel investor engagement.",
    ["deal_deck_clicked"],
    date_from="-60d", filter_test_accounts=False,
)

upsert_playlist(
    "Activation — users sending their first chat",
    "Every session where first_chat_sent fired. Watch to diagnose activation UX.",
    ["first_chat_sent"],
    date_from="-30d", filter_test_accounts=True,
)

upsert_playlist(
    "Activation — first tool call (the aha moment)",
    "Sessions where the AI agent actually did work for the first time.",
    ["first_tool_call"],
    date_from="-30d", filter_test_accounts=True,
)

upsert_playlist(
    "Revenue — paid conversions",
    "Sessions where a credit top-up or plan upgrade completed.",
    ["credits_purchased", "subscription_upgraded"],
    date_from="-60d", filter_test_accounts=True,
)

print()
print("=" * 60)
print(f"Playlists live at: {POSTHOG_HOST}/project/{PROJECT_ID}/replay/playlists")
