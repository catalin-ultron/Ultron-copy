"""Email finder: LinkedIn data -> email via domain pattern + CF SMTP verification."""

import asyncio
import re
import json
import hashlib
from typing import Optional

import httpx
from browserforge.headers import HeaderGenerator

import logging
from .company_filters import is_confident_company, COMPANY_SUFFIXES, NON_COMPANY_WORDS
from .domain_resolver import resolve_domain_cascade
from .personal_track import run_personal_track

log = logging.getLogger(__name__)
log.setLevel(logging.INFO)
if not log.handlers:
    log.addHandler(logging.StreamHandler())

header_gen = HeaderGenerator(browser="chrome")


# ─────────────────────────────────────────────────────────────
# CF SMTP VERIFICATION (replaces Python smtplib — Apify blocks SMTP ports)
# ─────────────────────────────────────────────────────────────

async def smtp_verify_batch(
    emails: list[str],
    cf_url: str,
    cf_secret: str,
    client: httpx.AsyncClient,
) -> dict[str, dict]:
    """Batch verify emails via CF ultron-smtp-verify worker."""
    if not cf_url or not cf_secret or not emails:
        return {e: {'email': e, 'status': 'unknown', 'confidence': 0.45, 'method': 'no_cf_config'} for e in emails}
    try:
        resp = await client.post(
            f'{cf_url}/verify',
            json=[{'email': e} for e in emails],
            headers={'x-worker-secret': cf_secret},
            timeout=120.0,
        )
        if resp.status_code == 200:
            results = resp.json()
            return {r['email']: r for r in results}
        log.warning(f'CF smtp verify HTTP {resp.status_code}')
    except Exception as e:
        log.warning(f'CF smtp verify failed: {e}')
    return {e: {'email': e, 'status': 'unknown', 'confidence': 0.45, 'method': 'cf_error'} for e in emails}


# ─────────────────────────────────────────────────────────────
# WEBSITE EMAIL PATTERN SCRAPER
# ─────────────────────────────────────────────────────────────

async def scrape_website_emails(client: httpx.AsyncClient, domain: str) -> list[str]:
    email_re = re.compile(rf'[\w.+-]+@{re.escape(domain)}', re.IGNORECASE)
    found: set[str] = set()
    for path in ['', '/contact', '/about', '/team', '/people', '/company']:
        try:
            resp = await client.get(
                f'https://{domain}{path}', timeout=7,
                headers={'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)'},
            )
            if resp.status_code == 200:
                found.update(email_re.findall(resp.text))
        except Exception:
            pass
    return list(found)


def _detect_pattern(emails: list[str]) -> Optional[str]:
    parts = [e.split('@')[0].lower() for e in emails if '@' in e]
    if not parts:
        return None
    dot = sum(1 for p in parts if '.' in p)
    if dot / len(parts) >= 0.5:
        return 'first.last'
    short = sum(1 for p in parts if '.' not in p and len(p) <= 8)
    if short / len(parts) >= 0.5:
        return 'first'
    return None


def _apply_pattern(pattern: str, first: str, last: str, domain: str) -> Optional[str]:
    f = re.sub(r'[^a-z]', '', first.lower())
    l = re.sub(r'[^a-z]', '', last.lower())
    if not f or not l:
        return None
    if pattern == 'first.last':
        return f'{f}.{l}@{domain}'
    if pattern == 'first':
        return f'{f}@{domain}'
    if pattern == 'flast':
        return f'{f[0]}{l}@{domain}'
    return None


# ─────────────────────────────────────────────────────────────
# LINKEDIN + DOMAIN HELPERS
# ─────────────────────────────────────────────────────────────

def extract_slug(url: str) -> str:
    match = re.search(r'linkedin\.com/in/([^/?#]+)', url)
    return match.group(1).rstrip('/') if match else ''


async def get_jsessionid(client: httpx.AsyncClient, li_at: str) -> tuple[str, bool]:
    """Returns (jsessionid, expired). expired=True means li_at is invalid."""
    try:
        resp = await client.get(
            'https://www.linkedin.com/',
            headers={
                'cookie': f'li_at={li_at}',
                'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            follow_redirects=True,
            timeout=15,
        )
        final_url = str(resp.url)
        if 'login' in final_url or 'authwall' in final_url or 'checkpoint' in final_url:
            log.warning(f'LinkedIn redirected to {final_url} — li_at is expired')
            return '', True

        if resp.status_code != 200:
            log.warning(f'LinkedIn home returned {resp.status_code}')
            return '', False  # Network/server issue, not necessarily expired

        for ch in resp.headers.get_list('set-cookie'):
            m = re.search(r'JSESSIONID="?([^";]+)"?', ch)
            if m:
                return m.group(1).replace('"', ''), False

        # 200 but no JSESSIONID = expired (with residential proxy)
        log.warning('No JSESSIONID in LinkedIn 200 response — li_at is expired')
        return '', True
    except Exception as e:
        log.error(f'JSESSIONID error: {e}')
    return '', False  # Network error — don't treat as expiry


async def get_profile_positions(client: httpx.AsyncClient, slug: str, li_at: str, jsessionid: str) -> tuple[dict, bool]:
    url = (
        f'https://www.linkedin.com/voyager/api/identity/dash/profiles'
        f'?q=memberIdentity&memberIdentity={slug}'
        f'&decorationId=com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-93'
    )
    headers = {
        'cookie': f'li_at={li_at}; JSESSIONID="{jsessionid}"',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'accept': 'application/vnd.linkedin.normalized+json+2.1',
        'x-li-lang': 'en_US',
        'x-restli-protocol-version': '2.0.0',
        'csrf-token': jsessionid,
    }
    try:
        resp = await client.get(url, headers=headers, timeout=15)
        if resp.status_code != 200:
            is_401 = resp.status_code == 401
            log.warning(f'  [profile] {slug}: HTTP {resp.status_code}{"" if not is_401 else " (session blocked)"}')
            return {}, is_401

        data = json.loads(resp.text)
        result = {'firstName': '', 'lastName': '', 'companies': []}

        companies_by_urn: dict = {}
        positions: list = []

        for entity in data.get('included', []):
            etype = entity.get('$type', '')

            if ('MiniProfile' in etype or 'Profile' in etype) and entity.get('firstName'):
                pid = entity.get('publicIdentifier', '')
                if pid == slug or not result['firstName']:
                    result['firstName'] = entity.get('firstName', '')
                    result['lastName'] = entity.get('lastName', '')

            if 'MiniCompany' in etype or 'Company' in etype:
                urn = entity.get('entityUrn', entity.get('$id', ''))
                name = entity.get('name', '')
                universal = entity.get('universalName', '')
                if name:
                    companies_by_urn[urn] = {'name': name, 'universalName': universal}

            if 'Position' in etype or 'ProfilePosition' in etype:
                comp_name = entity.get('companyName', '')
                comp_urn = ''
                if entity.get('company'):
                    if isinstance(entity['company'], str):
                        comp_urn = entity['company']
                    elif isinstance(entity['company'], dict):
                        comp_urn = entity['company'].get('*company', entity['company'].get('entityUrn', ''))

                end_date = None
                if isinstance(entity.get('dateRange'), dict):
                    end_date = entity['dateRange'].get('end')
                if end_date is None and isinstance(entity.get('timePeriod'), dict):
                    end_date = entity['timePeriod'].get('endDate')

                positions.append({
                    'companyName': comp_name,
                    'companyUrn': comp_urn,
                    'isCurrent': end_date is None,
                })

        for pos in positions:
            if pos['isCurrent'] and pos['companyName']:
                info = companies_by_urn.get(pos['companyUrn'], {})
                result['companies'].append({
                    'name': pos['companyName'],
                    'universalName': info.get('universalName', ''),
                    'companyUrn': pos['companyUrn'],
                    'current': True,
                })

        if not result['companies']:
            for pos in positions:
                if pos['companyName']:
                    info = companies_by_urn.get(pos['companyUrn'], {})
                    result['companies'].append({
                        'name': pos['companyName'],
                        'universalName': info.get('universalName', ''),
                        'companyUrn': pos['companyUrn'],
                        'current': False,
                    })
                    break

        log.info(f'  [profile] {slug}: {result["firstName"]} {result["lastName"]} | companies: {[c["name"] for c in result["companies"]]}')
        return result, False
    except Exception as e:
        log.error(f'  [profile] error: {e}')
    return {}, False


async def get_badge_profile(client: httpx.AsyncClient, slug: str) -> dict:
    """Try LinkedIn badge API (no auth) to recover name + headline when Voyager 401s."""
    urls = [
        f'https://badges.linkedin.com/profile/view?id={slug}&locale=en_US&format=json',
        f'https://www.linkedin.com/badges/profile/view?vanityname={slug}&locale=en_US&format=json',
    ]
    for url in urls:
        try:
            resp = await client.get(url, timeout=8, follow_redirects=True,
                                    headers={'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)'})
            if resp.status_code == 200:
                data = resp.json()
                member = data.get('member', data)
                mini = member.get('miniProfile', member)
                first = mini.get('firstName', data.get('firstName', ''))
                last = mini.get('lastName', data.get('lastName', ''))
                occupation = mini.get('occupation', data.get('occupation', data.get('headline', '')))
                if first or occupation:
                    log.info(f'  [badge] {slug}: {first} {last} | occupation={occupation}')
                    return {'firstName': first, 'lastName': last, 'headline': occupation}
        except Exception as e:
            log.debug(f'  [badge] failed: {e}')
    return {}


async def you_fetch_person_company(
    client: httpx.AsyncClient, slug: str, name: str, headline: str, you_api_key: str
) -> str:
    """Try you.com Contents then Search to extract company for a LinkedIn profile."""
    if not you_api_key:
        return ''
    import urllib.parse as _up

    profile_url = f'https://www.linkedin.com/in/{slug}'
    headers = {'X-API-KEY': you_api_key, 'Content-Type': 'application/json'}

    # 1. Contents API: direct LinkedIn URL → title → company
    try:
        resp = await client.post(
            'https://ydc-index.io/v1/contents',
            json={'urls': [profile_url], 'formats': ['metadata'], 'crawl_timeout': 15},
            headers=headers,
            timeout=20,
        )
        if resp.status_code == 200:
            items = resp.json()
            for item in (items if isinstance(items, list) else []):
                if not (item.get('url') or '').rstrip('/').endswith(slug.rstrip('/')):
                    continue
                title = item.get('title', '')
                if not title:
                    continue
                # "Name - Title at Company | LinkedIn"
                t = re.sub(r'\s*\|\s*linkedin.*$', '', title, flags=re.IGNORECASE).strip()
                dash = t.find(' - ')
                if dash != -1:
                    t = t[dash + 3:].strip()
                at_m = re.search(r'\s+(?:at|@)\s+(.+)$', t, re.IGNORECASE)
                company = at_m.group(1).strip() if at_m else t
                if company and len(company) > 2:
                    log.info(f'  [you-contents] {slug}: company="{company}"')
                    return company
        else:
            log.debug(f'  [you-contents] HTTP {resp.status_code}')
    except Exception as e:
        log.debug(f'  [you-contents] error: {e}')

    # 2. Search API: "{name}" role_keyword → Experience / non-aggregator title
    if not name:
        return ''
    roles = ['investor', 'founder', 'partner', 'ceo', 'cto', 'director', 'principal', 'associate', 'advisor']
    keyword = next((r for r in roles if r in (headline or '').lower()), '')
    query = f'"{name}" {keyword}'.strip() if keyword else f'"{name}"'
    search_url = f'https://ydc-index.io/v1/search?query={_up.quote(query)}&num_web_results=5'
    YOU_SKIP = {'linkedin.com', 'crunchbase.com', 'bloomberg.com', 'wikipedia.org', 'twitter.com', 'x.com'}
    try:
        resp = await client.get(search_url, headers={'X-API-KEY': you_api_key}, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            results = (data.get('results') or {}).get('web') or []
            for r in results:
                desc = r.get('description', '')
                exp_m = re.search(r'Experience[:\s]+([^\n,·|•]+)', desc, re.IGNORECASE)
                if exp_m:
                    c = exp_m.group(1).strip()
                    log.info(f'  [you-search] {slug}: company="{c}" (experience)')
                    return c
            for r in results:
                rurl = r.get('url', '')
                if any(a in rurl for a in YOU_SKIP):
                    continue
                m = re.match(r'^[^-]+ - ([^|]+)', r.get('title', ''))
                if m:
                    c = m.group(1).strip()
                    log.info(f'  [you-search] {slug}: company="{c}" (title)')
                    return c
    except Exception as e:
        log.debug(f'  [you-search] error: {e}')

    return ''


async def brave_fetch_person_company(
    client: httpx.AsyncClient, slug: str, brave_api_key: str
) -> str:
    """Query Brave SERP for the LinkedIn slug and extract company from snippet."""
    if not brave_api_key:
        return ''
    import urllib.parse
    query = f'site:linkedin.com/in/{slug}'
    url = f'https://api.search.brave.com/res/v1/web/search?q={urllib.parse.quote(query)}&count=3'
    try:
        resp = await client.get(url, timeout=10, headers={
            'Accept': 'application/json',
            'Accept-Encoding': 'gzip',
            'X-Subscription-Token': brave_api_key,
        })
        if resp.status_code != 200:
            return ''
        data = resp.json()
        for r in data.get('web', {}).get('results', []):
            snippet = r.get('description', '')
            if snippet:
                company = parse_company_from_headline(snippet)
                if company and len(company) > 2:
                    log.info(f'  [serp] {slug}: company="{company}"')
                    return company
            # Fallback: "Name - Title - Company - LinkedIn" title pattern
            title = r.get('title', '')
            parts = [p.strip() for p in title.split(' - ')]
            if len(parts) >= 3 and 'linkedin' not in parts[-1].lower():
                log.info(f'  [serp] {slug}: company="{parts[-1]}" from title')
                return parts[-1]
    except Exception as e:
        log.debug(f'  [serp] brave fetch failed: {e}')
    return ''


def parse_company_from_headline(headline: str) -> str:
    if not headline:
        return ''
    at_match = re.search(r'(?:^|\s)(?:at|@)\s+([^|·•,]+)', headline, re.IGNORECASE)
    if at_match:
        c = at_match.group(1).strip().rstrip('.')
        if len(c) > 1:
            return c
    role_match = re.search(
        r'(?:founder|co-founder|ceo|cto|partner|gp|mp|director)\s*(?:of|at|,|@|-)\s*([^|·•]+)',
        headline, re.IGNORECASE)
    if role_match:
        c = role_match.group(1).strip().rstrip('.')
        if len(c) > 1:
            return c
    return ''


def has_mx(domain: str) -> bool:
    import socket
    try:
        # Lightweight MX check via DNS query using socket
        import dns.resolver
        records = dns.resolver.resolve(domain, 'MX', lifetime=3)
        for r in records:
            host = str(r.exchange).rstrip('.').lower()
            if host not in ('localhost', '', '.') and not host.startswith('0.'):
                return True
    except Exception:
        pass
    return False


def find_domain(company: str, universal_name: str = '') -> Optional[str]:
    if not company and not universal_name:
        return None

    names_to_try = []
    if universal_name:
        names_to_try.append(universal_name.lower())

    if company:
        clean = re.sub(r'\s*(Inc\.?|LLC|Ltd\.?|Corp\.?|GmbH|Limited|Group|Holdings?)\s*$', '', company, flags=re.IGNORECASE).strip()
        words = [re.sub(r'[^a-z0-9]', '', w) for w in clean.lower().split() if w]
        words = [w for w in words if w]

        if words:
            tld_words = {'vc', 'ai'}
            non_tld = [w for w in words if w not in tld_words]
            tld_found = [w for w in words if w in tld_words]

            if tld_found and non_tld:
                for tld in tld_found:
                    for ntw in non_tld:
                        if ntw != 'capital':
                            names_to_try.append(f'{ntw}.{tld}')
                names_to_try.append(''.join(non_tld))
            else:
                slug = ''.join(words)
                names_to_try.append(slug)
                if len(words) > 1:
                    names_to_try.append(words[0])

    candidates = []
    standard_tlds = ['com', 'io', 'co', 'ai', 'vc', 'org', 'fund', 'net']

    for name in names_to_try:
        if '.' in name and len(name.split('.')[-1]) >= 2:
            candidates.append(name)
        else:
            for tld in standard_tlds:
                candidates.append(f'{name}.{tld}')

    seen: set = set()
    unique = []
    for c in candidates:
        if c not in seen:
            seen.add(c)
            unique.append(c)

    for domain in unique:
        if has_mx(domain):
            log.info(f'  [domain] {company} -> {domain} (MX verified)')
            return domain

    log.info(f'  [domain] no MX found for {company} (tried: {unique[:8]})')
    return None


def generate_patterns(first: str, last: str, domain: str) -> list[dict]:
    first = re.sub(r'[^a-z]', '', first.lower())
    last = re.sub(r'[^a-z]', '', last.lower())
    if not first or not last or not domain:
        return []
    fi = first[0]
    return [
        {'email': f'{first}.{last}@{domain}', 'pattern': 'first.last'},
        {'email': f'{first}@{domain}', 'pattern': 'first'},
        {'email': f'{fi}{last}@{domain}', 'pattern': 'flast'},
        {'email': f'{first}{last}@{domain}', 'pattern': 'firstlast'},
        {'email': f'{fi}.{last}@{domain}', 'pattern': 'f.last'},
        {'email': f'{last}@{domain}', 'pattern': 'last'},
        {'email': f'{first}_{last}@{domain}', 'pattern': 'first_last'},
        {'email': f'{last}.{first}@{domain}', 'pattern': 'last.first'},
    ]


async def verify_gravatar(client: httpx.AsyncClient, email: str) -> bool:
    email_hash = hashlib.md5(email.strip().lower().encode()).hexdigest()
    try:
        resp = await client.get(
            f'https://www.gravatar.com/avatar/{email_hash}?d=404&s=1',
            timeout=5, follow_redirects=True)
        if resp.status_code == 200:
            log.info(f'    [gravatar] {email} → EXISTS')
            return True
    except Exception:
        pass
    return False


async def scrape_hunter_pattern(client: httpx.AsyncClient, domain: str) -> Optional[str]:
    headers = dict(header_gen.generate())
    headers['accept'] = 'text/html,application/xhtml+xml'
    try:
        resp = await client.get(
            f'https://hunter.io/try/v2/domain-search?domain={domain}&type=personal&offset=0',
            headers=headers, timeout=10, follow_redirects=True)
        if resp.status_code == 200:
            data = json.loads(resp.text)
            pattern = data.get('data', {}).get('pattern', '')
            if pattern:
                log.info(f'    [hunter] pattern for {domain}: {pattern}')
                return pattern
            emails = data.get('data', {}).get('emails', [])
            if emails:
                return emails[0].get('value', '')
    except Exception as e:
        log.info(f'    [hunter] failed: {e}')
    return None


# ─────────────────────────────────────────────────────────────
# MAIN LEAD PROCESSOR
# ─────────────────────────────────────────────────────────────

async def _finalize(
    client: httpx.AsyncClient,
    result: dict,
    first: str,
    last: str,
    email_mode: str,
    vm_url: str,
    vm_secret: str,
) -> dict:
    if email_mode in ('personal', 'both') and not result.get('personal_email'):
        return await run_personal_track(client, result, first, last, vm_url, vm_secret)
    return result


async def find_email_for_lead(
    client: httpx.AsyncClient,
    lead: dict,
    li_at: str,
    jsessionid: str,
    cf_url: str,
    cf_secret: str,
    email_mode: str = 'professional',
    gmail_pool=None,
    brave_api_key: str = '',
    you_api_key: str = '',
) -> dict:
    url = lead.get('profileUrl', '')
    slug = extract_slug(url)
    name = lead.get('name', '')
    headline = lead.get('headline', '')

    result = {
        'linkedin_url': url,
        'found': False,
        'email': None,
        'name': name,
        'domain': '',
        'company': '',
        'companyName': '',
        'companyUrn': '',
        'universalName': '',
        'confidence': 0.0,
        'verified': False,
        'verification_method': '',
        'personal_email': None,
        'personal_email_confidence': 0.0,
        'personal_email_verified': False,
        'personal_email_method': '',
        'personal_email_low_confidence': False,
        'low_confidence': False,
    }

    if not slug:
        result['error'] = 'Invalid LinkedIn URL'
        return result

    if not name:
        name = re.sub(r'-?\d+$', '', slug).replace('-', ' ').title()
        result['name'] = name

    log.info(f'\n=== {name} ({slug}) === mode={email_mode}')

    # Step 1: LinkedIn profile → company
    profile, voyager_401 = await get_profile_positions(client, slug, li_at, jsessionid)

    first = profile.get('firstName', '') or (name.split()[0] if name.split() else '')
    last = profile.get('lastName', '') or (name.split()[-1] if len(name.split()) > 1 else '')
    result['name'] = f'{first} {last}'.strip() or name

    # Personal-only mode: skip all professional steps
    if email_mode == 'personal':
        return await run_personal_track(client, result, first, last, cf_url, cf_secret)

    company, universal, company_urn = '', '', ''
    for comp in profile.get('companies', []):
        if comp.get('current'):
            company = comp['name']
            universal = comp.get('universalName', '')
            company_urn = comp.get('companyUrn', '')
            break
    if not company and profile.get('companies'):
        first_comp = profile['companies'][0]
        company = first_comp['name']
        universal = first_comp.get('universalName', '')
        company_urn = first_comp.get('companyUrn', '')
    company_from_profile = bool(company)

    if not company:
        # Try headline from the input lead (populated from enrichment_data.apify_raw)
        input_headline = lead.get('headline', '')
        if input_headline:
            company = parse_company_from_headline(input_headline)

    if not company and voyager_401:
        # you.com Contents: LinkedIn URL → page title → company (most reliable non-auth source)
        you_company = await you_fetch_person_company(client, slug, name, headline, you_api_key)
        if you_company:
            company = you_company

    if not company and voyager_401:
        # Badge API: no-auth LinkedIn data → headline → company + name recovery
        badge = await get_badge_profile(client, slug)
        if badge:
            if not profile.get('firstName') and badge.get('firstName'):
                first = badge['firstName']
                last = badge.get('lastName', '')
                result['name'] = f'{first} {last}'.strip() or name
            badge_company = parse_company_from_headline(badge.get('headline', ''))
            if badge_company:
                company = badge_company

    if not company and voyager_401:
        # Brave SERP snippet for this person's LinkedIn page
        serp_company = await brave_fetch_person_company(client, slug, brave_api_key)
        if serp_company:
            company = serp_company

    if not company:
        company = lead.get('company', '') or ''

    result['company'] = company
    result['companyName'] = company if company_from_profile else ''
    result['companyUrn'] = company_urn
    result['universalName'] = universal
    log.info(f'  Company: {company} (from_profile={company_from_profile}, urn={company_urn or "-"})')

    # Step 2: Cascade domain resolution (Voyager URN → Brave → Clearbit → MX brute force, all validated)
    if not company_from_profile and not is_confident_company(company) and not company_urn and not universal:
        log.warning(f'  Company not confident and no URN: "{company}" — skipping domain lookup')
        result['error'] = f'Company not confident: {company}'
        return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)

    domain = await resolve_domain_cascade(
        client=client,
        company=company,
        universal_name=universal,
        company_urn=company_urn,
        company_from_profile=company_from_profile,
        li_at=li_at,
        jsessionid=jsessionid,
        brave_api_key=brave_api_key,
        you_api_key=you_api_key,
    )
    result['domain'] = domain or ''

    if not domain:
        result['error'] = f'No email domain found for: {company}'
        return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)

    # Step 3: Scrape company website for real emails → detect pattern
    website_emails = await scrape_website_emails(client, domain)
    if website_emails:
        log.info(f'  [website] found emails: {website_emails[:4]}')
        pattern = _detect_pattern(website_emails)
        if pattern:
            candidate = _apply_pattern(pattern, first, last, domain)
            if candidate:
                smtp_results = await smtp_verify_batch([candidate], cf_url, cf_secret, client)
                r = smtp_results.get(candidate, {})
                status, confidence = r.get('status', 'unknown'), r.get('confidence', 0.45)
                if status in ('valid', 'catch-all', 'unknown'):
                    verified = status == 'valid'
                    result.update(found=True, email=candidate, confidence=confidence,
                                  verified=verified, verification_method=f'website_pattern+smtp:{status}')
                    log.info(f'  EMAIL: {candidate} ({status}, {confidence:.2f})')
                    return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)

    # Step 4: Hunter.io pattern
    hunter = await scrape_hunter_pattern(client, domain)
    if hunter:
        email = hunter if '@' in hunter else _apply_pattern(
            hunter.replace('{', '').replace('}', ''), first, last, domain)
        if email and '@' in email:
            smtp_results = await smtp_verify_batch([email], cf_url, cf_secret, client)
            r = smtp_results.get(email, {})
            status, confidence = r.get('status', 'unknown'), r.get('confidence', 0.45)
            result.update(found=True, email=email, confidence=confidence,
                          verified=status == 'valid', verification_method=f'hunter+smtp:{status}')
            log.info(f'  EMAIL: {email} ({status}, {confidence:.2f})')
            return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)

    # Step 5: Generate patterns → Gravatar → batch SMTP via CF
    patterns = generate_patterns(first, last, domain)
    log.info(f'  Testing {len(patterns)} patterns...')

    # Gravatar check (fast, high confidence)
    gravatar_tasks = [verify_gravatar(client, p['email']) for p in patterns]
    gravatar_results = await asyncio.gather(*gravatar_tasks, return_exceptions=True)
    for p, grav in zip(patterns, gravatar_results):
        if grav is True:
            result.update(found=True, email=p['email'], confidence=0.95,
                          verified=True, verification_method='gravatar')
            return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)

    # Batch SMTP via CF worker (all patterns at once)
    if patterns:
        all_emails = [p['email'] for p in patterns]
        smtp_results = await smtp_verify_batch(all_emails, cf_url, cf_secret, client)

        for p in patterns:
            r = smtp_results.get(p['email'], {})
            status = r.get('status', 'unknown')
            confidence = r.get('confidence', 0.45)
            if status == 'valid':
                result.update(found=True, email=p['email'], confidence=0.92,
                              verified=True, verification_method='smtp_verified')
                log.info(f'  EMAIL: {p["email"]} (smtp verified, 0.92)')
                return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)
            if status == 'invalid':
                log.info(f'  SKIP: {p["email"]} (smtp rejected)')
                continue

        # No verified hit: emit first pattern as low-confidence best_guess.
        # found=False so downstream doesn't treat this as a real email.
        best = patterns[0]
        best_r = smtp_results.get(best['email'], {})
        confidence = min(best_r.get('confidence', 0.3), 0.4)
        result.update(found=False, email=best['email'], confidence=confidence,
                      verified=False, verification_method='best_guess',
                      low_confidence=True)
        result['error'] = 'No SMTP-verified pattern; best_guess emitted as low_confidence'
        log.info(f'  EMAIL (low-confidence): {best["email"]} (best guess, {confidence:.2f})')
        return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)

    result['error'] = 'Could not generate email pattern'
    return await _finalize(client, result, first, last, email_mode, cf_url, cf_secret)
