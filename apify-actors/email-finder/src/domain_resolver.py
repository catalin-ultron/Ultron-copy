"""Tiered domain resolution: Voyager company URN → Brave Search → Clearbit → MX brute force, with HTTP fuzzy-match validator on every tier."""

import httpx
import logging
import urllib.parse
import re
import math
from typing import Optional

log = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────
# Tier 1 — LinkedIn Voyager company lookup (authoritative)
# ─────────────────────────────────────────────────────────────

def _strip_www(domain: str) -> str:
    return domain[4:] if domain.startswith('www.') else domain


def _extract_hostname(url: str) -> Optional[str]:
    if not url:
        return None
    if not url.startswith(('http://', 'https://')):
        url = 'https://' + url
    parsed = urllib.parse.urlparse(url)
    domain = parsed.netloc.lower()
    domain = _strip_www(domain)
    if '.' in domain and len(domain) >= 4:
        return domain
    return None


async def voyager_fetch_company(
    client: httpx.AsyncClient,
    company_urn: str,
    universal_name: str,
    li_at: str,
    jsessionid: str,
) -> Optional[str]:
    headers = {
        'cookie': f'li_at={li_at}; JSESSIONID="{jsessionid}"',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'accept': 'application/vnd.linkedin.normalized+json+2.1',
        'x-li-lang': 'en_US',
        'x-restli-protocol-version': '2.0.0',
        'csrf-token': jsessionid,
    }

    async def _fetch(url: str) -> Optional[str]:
        try:
            resp = await client.get(url, headers=headers, timeout=15)
            if resp.status_code != 200:
                return None
            data = resp.json()
            if isinstance(data.get('elements'), list) and data['elements']:
                ws = data['elements'][0].get('websiteUrl')
                hostname = _extract_hostname(ws) if ws else None
                if hostname:
                    return hostname
            for entity in data.get('included', []) or []:
                etype = entity.get('$type', '')
                if 'Company' in etype and entity.get('websiteUrl'):
                    hostname = _extract_hostname(entity['websiteUrl'])
                    if hostname:
                        return hostname
        except Exception as e:
            log.warning(f'  [voyager-company] fetch error: {e}')
        return None

    if universal_name:
        url = (
            f'https://www.linkedin.com/voyager/api/organization/companies'
            f'?decorationId=com.linkedin.voyager.deco.organization.web.WebFullCompanyMain-12'
            f'&q=universalName&universalName={urllib.parse.quote(universal_name)}'
        )
        domain = await _fetch(url)
        if domain:
            log.info(f'  [voyager-company] {universal_name} -> {domain}')
            return domain

    m = re.search(r'urn:li:fs_miniCompany:(\d+)', company_urn or '')
    if m:
        company_id = m.group(1)
        url = f'https://www.linkedin.com/voyager/api/entities/companies/{company_id}'
        domain = await _fetch(url)
        if domain:
            log.info(f'  [voyager-company] {company_urn} -> {domain}')
            return domain

    return None


# ─────────────────────────────────────────────────────────────
# Tier 2 — Brave Search API
# ─────────────────────────────────────────────────────────────

AGGREGATORS = {
    'linkedin.com', 'crunchbase.com', 'bloomberg.com', 'wikipedia.org', 'pitchbook.com', 'glassdoor.com',
    'facebook.com', 'twitter.com', 'x.com', 'youtube.com', 'reuters.com', 'forbes.com', 'medium.com',
    'github.com', 'instagram.com', 'tiktok.com', 'reddit.com', 'quora.com', 'apollo.io', 'zoominfo.com',
    'rocketreach.co', 'signalhire.com', 'hunter.io', 'lusha.com', 'owler.com', 'dnb.com', 'yelp.com',
    'tripadvisor.com', 'indeed.com', 'builtin.com', 'angel.co', 'angellist.com', 'wsj.com', 'ft.com',
    'nytimes.com', 'techcrunch.com', 'cnbc.com', 'producthunt.com',
}


async def brave_search_domain(
    client: httpx.AsyncClient,
    company: str,
    api_key: str,
) -> Optional[str]:
    if not api_key or not company:
        return None
    url = f'https://api.search.brave.com/res/v1/web/search?q={urllib.parse.quote(company)}&count=5'
    headers = {
        'X-Subscription-Token': api_key,
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip',
    }
    try:
        resp = await client.get(url, headers=headers, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        for result in data.get('web', {}).get('results', []) or []:
            hostname = urllib.parse.urlparse(result.get('url', '')).netloc.lower()
            hostname = _strip_www(hostname)
            if not hostname:
                continue
            if any(hostname == a or hostname.endswith('.' + a) for a in AGGREGATORS):
                continue
            log.info(f'  [brave] {company} -> {hostname}')
            return hostname
        log.info(f'  [brave] no usable result for {company}')
    except Exception as e:
        log.warning(f'  [brave] error: {e}')
    return None


# ─────────────────────────────────────────────────────────────
# Tier 3 — Clearbit Autocomplete (unauth)
# ─────────────────────────────────────────────────────────────

async def clearbit_autocomplete(client: httpx.AsyncClient, company: str) -> Optional[str]:
    if not company:
        return None
    try:
        resp = await client.get(
            f'https://autocomplete.clearbit.com/v1/companies/suggest?query={urllib.parse.quote(company)}',
            timeout=8,
        )
        resp.raise_for_status()
        data = resp.json()
        if not isinstance(data, list) or not data:
            log.info(f'  [clearbit] no match for {company}')
            return None
        company_words = set(re.findall(r'\b\w+\b', company.lower()))
        for item in data:
            if not isinstance(item, dict) or 'domain' not in item:
                continue
            item_words = set(re.findall(r'\b\w+\b', (item.get('name') or '').lower()))
            if any(w in item_words and len(w) >= 3 for w in company_words):
                domain = _strip_www((item.get('domain') or '').lower())
                if domain:
                    log.info(f'  [clearbit] {company} -> {domain}')
                    return domain
        first = data[0]
        domain = _strip_www((first.get('domain') or '').lower())
        if domain:
            log.info(f'  [clearbit] {company} -> {domain} (weak)')
            return domain
        return None
    except Exception as e:
        log.warning(f'  [clearbit] error: {e}')
        return None


# ─────────────────────────────────────────────────────────────
# Tier 3.5 — you.com Search (website discovery)
# ─────────────────────────────────────────────────────────────

async def you_search_domain(
    client: httpx.AsyncClient,
    company: str,
    api_key: str,
) -> Optional[str]:
    if not api_key or not company:
        return None
    query = f'"{company}" official website'
    url = f'https://ydc-index.io/v1/search?query={urllib.parse.quote(query)}&num_web_results=5'
    try:
        resp = await client.get(url, headers={'X-API-KEY': api_key}, timeout=10)
        if resp.status_code != 200:
            return None
        data = resp.json()
        results = (data.get('results') or {}).get('web') or []
        for r in results:
            hostname = urllib.parse.urlparse(r.get('url', '')).netloc.lower()
            hostname = _strip_www(hostname)
            if not hostname:
                continue
            if any(hostname == a or hostname.endswith('.' + a) for a in AGGREGATORS):
                continue
            log.info(f'  [you-domain] {company} -> {hostname}')
            return hostname
        log.info(f'  [you-domain] no usable result for {company}')
    except Exception as e:
        log.warning(f'  [you-domain] error: {e}')
    return None


# ─────────────────────────────────────────────────────────────
# Validator — HTTP fetch + token overlap + Levenshtein
# ─────────────────────────────────────────────────────────────

_VALIDATOR_STOPWORDS = {
    'the', 'and', 'group', 'inc', 'llc', 'ltd', 'corp', 'company', 'co', 'limited',
    'holdings', 'ventures', 'capital', 'partners', 'gmbh', 'sa', 'bv', 'fund', 'funds', 'lp',
}


def _tokenize_name(s: str) -> set:
    s = re.sub(r'[^a-z]', ' ', (s or '').lower())
    tokens = {t for t in s.split() if len(t) >= 3}
    return tokens - _VALIDATOR_STOPWORDS


def _levenshtein_ratio(a: str, b: str) -> float:
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):
        dp[i][0] = i
    for j in range(n + 1):
        dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                dp[i][j] = min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]) + 1
    return 1 - dp[m][n] / max(m, n)


async def validate_domain_matches_company(
    client: httpx.AsyncClient,
    domain: str,
    company_name: str,
) -> bool:
    try:
        resp = await client.get(
            f'https://{domain}/',
            timeout=10,
            follow_redirects=True,
            headers={'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)'},
        )
        if resp.status_code >= 400:
            log.info(f'  [validate] {domain} HTTP {resp.status_code} — skipping')
            return False
    except Exception as e:
        log.info(f'  [validate] {domain} fetch failed ({e.__class__.__name__}) — skipping')
        return False

    html = resp.text[:200000]
    title_m = re.search(r'<title>([^<]+)</title>', html, re.IGNORECASE)
    og_m = re.search(r'<meta[^>]+property=["\']og:site_name["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
    desc_m = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
    title_text = (title_m.group(1) if title_m else '').lower()
    og_text = (og_m.group(1) if og_m else '').lower()
    desc_text = (desc_m.group(1) if desc_m else '').lower()
    signal_string = f'{title_text} {og_text} {desc_text}'

    company_tokens = _tokenize_name(company_name)
    if not company_tokens:
        log.info(f'  [validate] {domain} accepted (no tokens to compare)')
        return True

    # Strict mode for 1-meaningful-token names: require the literal token in
    # <title> or og:site_name (not just description, which can mention any
    # word). Single-token overlap is too easy to fake (e.g. company="Investor"
    # → site about investing) so we demand a strong, specific signal.
    if len(company_tokens) == 1:
        token = next(iter(company_tokens))
        strong_signal = f'{title_text} {og_text}'
        if re.search(rf'\b{re.escape(token)}\b', strong_signal):
            log.info(f'  [validate] {domain} accepted (single-token strict match on "{token}")')
            return True
        log.info(f'  [validate] {domain} rejected (single-token "{token}" not in title/og:site_name)')
        return False

    signal_tokens = _tokenize_name(signal_string)
    overlap = company_tokens & signal_tokens
    overlap_ratio = len(overlap) / len(company_tokens)
    if overlap_ratio >= 0.5:
        log.info(f'  [validate] {domain} matches "{company_name}" (overlap {overlap_ratio:.2f})')
        return True

    fuzzy_hits = sum(
        1 for ct in company_tokens
        if any(_levenshtein_ratio(ct, st) >= 0.75 for st in signal_tokens)
    )
    if fuzzy_hits >= math.ceil(len(company_tokens) / 2):
        log.info(f'  [validate] {domain} matches "{company_name}" (fuzzy {fuzzy_hits}/{len(company_tokens)})')
        return True

    log.info(f'  [validate] {domain} does NOT match "{company_name}" (signal tokens: {list(signal_tokens)[:6]})')
    return False


# ─────────────────────────────────────────────────────────────
# Cascade orchestrator
# ─────────────────────────────────────────────────────────────

async def resolve_domain_cascade(
    client: httpx.AsyncClient,
    company: str,
    universal_name: str,
    company_urn: str,
    company_from_profile: bool,
    li_at: str,
    jsessionid: str,
    brave_api_key: str,
    you_api_key: str = '',
) -> Optional[str]:
    from .company_filters import is_confident_company
    from .email_finder import find_domain

    # AUTHORITATIVE PATH — when LinkedIn gave us a URN or universalName,
    # only trust Voyager. If Voyager misses, refuse to guess; falling through
    # to Brave/Clearbit/MX would invent domains for the wrong company.
    if company_urn or universal_name:
        try:
            domain = await voyager_fetch_company(client, company_urn, universal_name, li_at, jsessionid)
            if domain:
                log.info(f'  [cascade] Tier 1 hit (authoritative): {domain}')
                return domain
        except Exception as e:
            log.warning(f'  [cascade] Tier 1 error: {e}')
        log.info(f'  [cascade] Tier 1 miss with authoritative URN/slug — refusing to guess')
        return None

    # GUESS PATH — no URN, the company string came from a headline parse or
    # the lead row. Gate every tier behind is_confident_company so we never
    # invent a domain for a job-title-shaped string.
    if not company or not is_confident_company(company):
        log.info(f'  [cascade] no confident company name ("{company}") — refusing to guess')
        return None

    # Tier 2 — Brave Search (validated)
    try:
        if brave_api_key:
            domain = await brave_search_domain(client, company, brave_api_key)
            if domain:
                if await validate_domain_matches_company(client, domain, company):
                    log.info(f'  [cascade] Tier 2 hit (validated): {domain}')
                    return domain
                log.info(f'  [cascade] Tier 2 candidate {domain} failed validation')
    except Exception as e:
        log.warning(f'  [cascade] Tier 2 error: {e}')

    # Tier 3 — Clearbit Autocomplete (validated)
    try:
        domain = await clearbit_autocomplete(client, company)
        if domain:
            if await validate_domain_matches_company(client, domain, company):
                log.info(f'  [cascade] Tier 3 hit (validated): {domain}')
                return domain
            log.info(f'  [cascade] Tier 3 candidate {domain} failed validation')
    except Exception as e:
        log.warning(f'  [cascade] Tier 3 error: {e}')

    # Tier 3.5 — you.com Search (validated)
    try:
        if you_api_key:
            domain = await you_search_domain(client, company, you_api_key)
            if domain:
                if await validate_domain_matches_company(client, domain, company):
                    log.info(f'  [cascade] Tier 3.5 hit (validated): {domain}')
                    return domain
                log.info(f'  [cascade] Tier 3.5 candidate {domain} failed validation')
    except Exception as e:
        log.warning(f'  [cascade] Tier 3.5 error: {e}')

    # Tier 4 — MX brute force (validated)
    try:
        domain = find_domain(company, universal_name)
        if domain:
            if await validate_domain_matches_company(client, domain, company):
                log.info(f'  [cascade] Tier 4 hit (validated): {domain}')
                return domain
            log.info(f'  [cascade] Tier 4 candidate {domain} failed validation')
    except Exception as e:
        log.warning(f'  [cascade] Tier 4 error: {e}')

    log.info(f'  [cascade] no domain for "{company}"')
    return None
