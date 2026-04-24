#!/usr/bin/env python3
"""
Bootstrap PostHog dashboards for Ultron.

Creates three dashboards + the insights that back them via the PostHog
management API. Idempotent at the dashboard-name level — if a dashboard with
the same name exists, we reuse it rather than creating a duplicate.

Usage:
    python3 scripts/posthog-bootstrap.py
"""
import json, sys, time, urllib.request, urllib.error

POSTHOG_HOST = "https://eu.posthog.com"
PROJECT_ID = 145104
# Read personal key from credentials.md so we don't hardcode.
with open("/home/user/ultron/.claude/credentials.md") as f:
    creds = f.read()
PHX = [l for l in creds.splitlines() if "POSTHOG_PERSONAL_KEY" in l][0].split(": ")[1].strip()

def req(method, path, body=None):
    url = f"{POSTHOG_HOST}{path}"
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Authorization": f"Bearer {PHX}", "Content-Type": "application/json"}
    last_err = None
    for attempt in range(5):
        r = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(r, timeout=30) as resp:
                return json.loads(resp.read())
        except urllib.error.HTTPError as e:
            body_txt = e.read().decode()[:400]
            if e.code in (502, 503, 504) or "DNS cache overflow" in body_txt:
                last_err = f"HTTP {e.code}: {body_txt}"
                time.sleep(2 * (attempt + 1))
                continue
            print(f"[{method} {path}] HTTP {e.code}: {body_txt}")
            raise
        except Exception as e:
            last_err = str(e)
            time.sleep(2 * (attempt + 1))
            continue
    raise RuntimeError(f"[{method} {path}] gave up after retries: {last_err}")

# ─────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────
def get_or_create_dashboard(name: str, description: str, pinned: bool = True) -> int:
    existing = req("GET", f"/api/projects/{PROJECT_ID}/dashboards/?limit=100")
    for d in existing.get("results", []):
        if d["name"] == name:
            print(f"  reuse dashboard id={d['id']} ({name})")
            return d["id"]
    created = req("POST", f"/api/projects/{PROJECT_ID}/dashboards/", {
        "name": name, "description": description, "pinned": pinned,
    })
    print(f"  created dashboard id={created['id']} ({name})")
    return created["id"]

def upsert_insight(name: str, query: dict, dashboard_ids: list[int], description: str = "") -> int:
    existing = req("GET", f"/api/projects/{PROJECT_ID}/insights/?limit=200")
    for i in existing.get("results", []):
        if i["name"] == name:
            req("PATCH", f"/api/projects/{PROJECT_ID}/insights/{i['id']}/", {
                "query": query, "description": description, "dashboards": dashboard_ids,
            })
            print(f"  updated insight id={i['id']} ({name})")
            return i["id"]
    created = req("POST", f"/api/projects/{PROJECT_ID}/insights/", {
        "name": name, "query": query, "description": description, "dashboards": dashboard_ids,
    })
    print(f"  created insight id={created['id']} ({name})")
    return created["id"]

def events_node(event: str, name: str = None, props: list = None) -> dict:
    n = {"kind": "EventsNode", "event": event, "name": name or event}
    if props:
        n["properties"] = props
    return n

def funnel_query(series: list, date_from: str = "-30d") -> dict:
    return {
        "kind": "InsightVizNode",
        "source": {
            "kind": "FunnelsQuery",
            "series": series,
            "dateRange": {"date_from": date_from},
            "funnelsFilter": {"funnelVizType": "steps"},
        },
    }

def trends_query(series: list, date_from: str = "-30d", interval: str = "day",
                 breakdown_property: str = None, display: str = None) -> dict:
    source = {
        "kind": "TrendsQuery",
        "series": series,
        "dateRange": {"date_from": date_from},
        "interval": interval,
        "trendsFilter": {"display": display or "ActionsLineGraph"},
    }
    if breakdown_property:
        source["breakdownFilter"] = {"breakdown": breakdown_property, "breakdown_type": "event"}
    return {"kind": "InsightVizNode", "source": source}

# ─────────────────────────────────────────────────────────────────────────
# Dashboard 1: Acquisition & Activation
# ─────────────────────────────────────────────────────────────────────────
print("── Dashboard 1: Acquisition & Activation ──")
d_acq = get_or_create_dashboard(
    "Ultron — Acquisition & Activation",
    "Landing → signup → first chat → first tool call. The AI-product north-star funnel.",
)

upsert_insight(
    "North-star funnel: visit → signup → first chat → first tool call",
    funnel_query([
        events_node("$pageview", "Page viewed"),
        events_node("signup_completed", "Signed up"),
        events_node("first_chat_sent", "First chat"),
        events_node("first_tool_call", "First tool call"),
    ]),
    [d_acq],
    "Drop-off here tells you where activation breaks. Step 3→4 is where most AI products die.",
)

upsert_insight(
    "Signups per day (30d)",
    trends_query([events_node("signup_completed", "Signups")], date_from="-30d"),
    [d_acq],
    "Raw signup velocity. Breaks into method=email|google via the `method` property.",
)

upsert_insight(
    "Signups by method (30d)",
    trends_query([events_node("signup_completed", "Signups")],
                 date_from="-30d", breakdown_property="method", display="ActionsBarValue"),
    [d_acq],
    "Email vs Google signup split.",
)

upsert_insight(
    "First chat sent per day (30d)",
    trends_query([events_node("first_chat_sent", "First chat")], date_from="-30d"),
    [d_acq],
    "True activation event for an AI product. Compare against signup velocity.",
)

upsert_insight(
    "First tool call per day (30d)",
    trends_query([events_node("first_tool_call", "First tool call")], date_from="-30d"),
    [d_acq],
    "The user's AI agent actually did work. Strongest retention predictor.",
)

upsert_insight(
    "CTA clicks by location (30d)",
    trends_query([events_node("cta_clicked", "CTA clicks")],
                 date_from="-30d", breakdown_property="location", display="ActionsBarValue"),
    [d_acq],
    "Which landing-page CTAs actually convert attention into clicks.",
)

upsert_insight(
    "First tool call — which tool (30d)",
    trends_query([events_node("first_tool_call", "First tool call")],
                 date_from="-30d", breakdown_property="tool", display="ActionsBarValue"),
    [d_acq],
    "Which tool users reach for first. Tells you what to invest in.",
)

# ─────────────────────────────────────────────────────────────────────────
# Dashboard 2: Deal / Investor funnel
# ─────────────────────────────────────────────────────────────────────────
print("── Dashboard 2: Deal (investor funnel) ──")
d_deal = get_or_create_dashboard(
    "Ultron — Deal / Investor Funnel",
    "/deal page behaviour: deck → calendly → terms → tier → invest → paid.",
)

deal_pageview_props = [{"key": "$pathname", "value": "/deal", "operator": "icontains", "type": "event"}]

upsert_insight(
    "Investor funnel: /deal visit → engaged → invest → checkout → PAID",
    funnel_query([
        events_node("$pageview", "Viewed /deal", deal_pageview_props),
        events_node("deal_deck_clicked", "Opened deck"),
        events_node("deal_invest_clicked", "Clicked invest"),
        events_node("deal_checkout_opened", "Checkout redirected"),
        events_node("deal_investment_completed", "Investment PAID"),
    ], date_from="-90d"),
    [d_deal],
    "End-to-end investor conversion. Stages after deck_clicked are the high-intent signals.",
)

upsert_insight(
    "/deal engagement signals (90d)",
    trends_query([
        events_node("deal_deck_clicked", "Deck clicked"),
        events_node("deal_calendly_clicked", "Calendly clicked"),
        events_node("deal_terms_opened", "Terms opened"),
    ], date_from="-90d"),
    [d_deal],
    "Which of the three engagement CTAs investors hit. Multiple = strongest signal.",
)

upsert_insight(
    "Tier selections (90d)",
    trends_query([events_node("deal_tier_selected", "Tier selected")],
                 date_from="-90d", breakdown_property="amount", display="ActionsBarValue"),
    [d_deal],
    "Which tier amounts investors actually click. Guides future tier design.",
)

upsert_insight(
    "Invest clicks by amount (90d)",
    trends_query([events_node("deal_invest_clicked", "Invest clicked")],
                 date_from="-90d", breakdown_property="amount", display="ActionsBarValue"),
    [d_deal],
    "Final-step intent — amount on the Invest CTA before Stripe redirect.",
)

upsert_insight(
    "Investments completed — count + $ (90d)",
    trends_query([
        {"kind": "EventsNode", "event": "deal_investment_completed", "name": "Completed",
         "math": "sum", "math_property": "amount_usd"},
    ], date_from="-90d"),
    [d_deal],
    "Dollars committed. Server-truth — comes from Stripe webhook.",
)

# ─────────────────────────────────────────────────────────────────────────
# Dashboard 3: Monetisation & Retention
# ─────────────────────────────────────────────────────────────────────────
print("── Dashboard 3: Monetisation & Retention ──")
d_mon = get_or_create_dashboard(
    "Ultron — Monetisation & Retention",
    "Credit top-ups, plan upgrades, churn. All webhook-confirmed.",
)

upsert_insight(
    "Credit purchases per day (30d) — count",
    trends_query([events_node("credits_purchased", "Credits purchased")], date_from="-30d"),
    [d_mon],
    "How often users top up. Sharp drop = churn leading indicator.",
)

upsert_insight(
    "Credit purchases — $ revenue (30d)",
    trends_query([
        {"kind": "EventsNode", "event": "credits_purchased", "name": "Revenue",
         "math": "sum", "math_property": "amount_usd"},
    ], date_from="-30d"),
    [d_mon],
    "Revenue from one-time credit top-ups.",
)

upsert_insight(
    "Subscription upgrades per day (30d)",
    trends_query([events_node("subscription_upgraded", "Upgraded to max")], date_from="-30d"),
    [d_mon],
    "Free → Max conversions. Paired with cancellations gives net growth.",
)

upsert_insight(
    "Subscription cancellations per day (30d)",
    trends_query([events_node("subscription_cancelled", "Cancelled")], date_from="-30d"),
    [d_mon],
    "Churn. Watch in conjunction with first_tool_call to find activation-related churn.",
)

upsert_insight(
    "Upgrade vs cancel (30d)",
    trends_query([
        events_node("subscription_upgraded", "Upgrades"),
        events_node("subscription_cancelled", "Cancels"),
    ], date_from="-30d"),
    [d_mon],
    "Net subscription growth at a glance.",
)

print()
print("=" * 60)
print("DONE")
print(f"  Dashboard: Acquisition & Activation  →  {POSTHOG_HOST}/project/{PROJECT_ID}/dashboard/{d_acq}")
print(f"  Dashboard: Deal / Investor Funnel    →  {POSTHOG_HOST}/project/{PROJECT_ID}/dashboard/{d_deal}")
print(f"  Dashboard: Monetisation & Retention  →  {POSTHOG_HOST}/project/{PROJECT_ID}/dashboard/{d_mon}")
