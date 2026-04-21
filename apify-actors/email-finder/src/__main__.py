"""Ultron Email Enrichment Actor — finds emails for LinkedIn profiles."""

import asyncio
import json
import os
import random
import urllib.request

from apify import Actor
import httpx

from .email_finder import find_email_for_lead, get_jsessionid
from .gmail_pool import load_pool_from_supabase, GmailCookiePool


async def fetch_dataset(dataset_id: str, token: str) -> list:
    leads = []
    offset = 0
    while True:
        url = f'https://api.apify.com/v2/datasets/{dataset_id}/items?token={token}&limit=100&offset={offset}'
        try:
            req = urllib.request.Request(url)
            resp = urllib.request.urlopen(req, timeout=60)
            chunk = json.loads(resp.read().decode('utf-8'))
            if not chunk or not isinstance(chunk, list) or len(chunk) == 0:
                break
            leads.extend(chunk)
            offset += 100
        except Exception as e:
            Actor.log.warning(f'Failed to fetch dataset at offset {offset}: {e}')
            break
    return leads


async def main() -> None:
    async with Actor:
        Actor.log.info('=== ULTRON EMAIL FINDER v6.0 — PROFESSIONAL + PERSONAL ===')

        actor_input = await Actor.get_input() or {}
        urls = actor_input.get('urls', [])
        leads = actor_input.get('leads', [])
        dataset_id = actor_input.get('linkedin_dataset_id', '')
        li_at = actor_input.get('li_at', '')
        smtp_verify_url = actor_input.get('smtp_verify_url', '')
        smtp_verify_secret = actor_input.get('smtp_verify_secret', '')
        brave_api_key = actor_input.get('brave_search_api_key') or os.environ.get('BRAVE_SEARCH_API_KEY', '')
        you_api_key = actor_input.get('you_api_key') or os.environ.get('YOU_API_KEY', '')
        email_mode = actor_input.get('email_mode', 'professional')
        if email_mode not in ('professional', 'personal', 'both'):
            email_mode = 'professional'
        Actor.log.info(f'Email mode: {email_mode}')
        if brave_api_key:
            Actor.log.info(f'Brave Search: enabled')
        else:
            Actor.log.warning('brave_search_api_key not set — domain Tier 2 will be skipped')
        if you_api_key:
            Actor.log.info('you.com enrichment: enabled')
        else:
            Actor.log.warning('you_api_key not set — you.com company enrichment will be skipped')

        supabase_ref = actor_input.get('supabase_project_ref') or os.environ.get('SUPABASE_PROJECT_REF', '')
        supabase_pat = actor_input.get('supabase_pat') or os.environ.get('SUPABASE_PAT', '')
        gmail_pool = GmailCookiePool([])
        if email_mode in ('personal', 'both') and supabase_ref and supabase_pat:
            Actor.log.info('Loading Gmail cookie pool from Supabase...')
            gmail_pool = await load_pool_from_supabase(supabase_ref, supabase_pat)
            Actor.log.info(f'Gmail cookie pool: {len(gmail_pool)} active accounts')
        elif email_mode in ('personal', 'both'):
            Actor.log.warning('Gmail pool NOT loaded (missing supabase_project_ref / supabase_pat) — gmail checks will be skipped')

        if not li_at:
            Actor.log.warning('li_at not provided — running in fallback-only mode (badge API + Brave SERP + input company)')

        all_leads = list(leads)
        for url in urls:
            if isinstance(url, str):
                all_leads.append({'profileUrl': url})

        if dataset_id:
            Actor.log.info(f'Fetching leads from dataset {dataset_id}...')
            token = os.environ.get('APIFY_TOKEN', '')
            ds_leads = await fetch_dataset(dataset_id, token)
            Actor.log.info(f'  Loaded {len(ds_leads)} leads from dataset')
            all_leads.extend(ds_leads)

        if not all_leads:
            Actor.log.error('No leads provided!')
            return

        # Dedup by profileUrl
        seen = set()
        unique = []
        for lead in all_leads:
            u = lead.get('profileUrl', '')
            if u and u not in seen:
                seen.add(u)
                unique.append(lead)

        Actor.log.info(f'Processing {len(unique)} unique leads')

        if smtp_verify_url:
            Actor.log.info(f'SMTP verification: CF worker at {smtp_verify_url}')
        else:
            Actor.log.warning('smtp_verify_url not set — SMTP verification disabled (confidence will be 0.45)')

        # Build proxy URL from Apify env var
        proxy_password = os.environ.get('APIFY_PROXY_PASSWORD', '')
        proxy_url = None
        if proxy_password:
            import random
            session_id = random.randint(1, 10000)
            proxy_url = f'http://groups-BUYPROXIES94952,session-s{session_id}:{proxy_password}@proxy.apify.com:8000'
            Actor.log.info(f'Residential proxy: BUYPROXIES94952 session s{session_id}')
        else:
            Actor.log.warning('APIFY_PROXY_PASSWORD not set — LinkedIn requests will run without proxy')

        client_kwargs = dict(http2=True, follow_redirects=True, timeout=20)
        if proxy_url:
            client_kwargs['proxy'] = proxy_url

        async with httpx.AsyncClient(**client_kwargs) as client:
            jsessionid = ''
            if li_at:
                Actor.log.info('Getting LinkedIn JSESSIONID...')
                jsessionid, expired = await get_jsessionid(client, li_at)
                if expired:
                    Actor.log.warning('li_at expired — running in fallback-only mode (badge API + Brave SERP + input company)')
                    jsessionid = ''
                elif not jsessionid:
                    Actor.log.warning('Failed to get JSESSIONID — running in fallback-only mode')
                    jsessionid = ''
                else:
                    Actor.log.info(f'JSESSIONID OK: {jsessionid[:20]}...')

            total_found = 0
            total_personal = 0
            total_processed = 0
            verified_count = 0
            total_leads = len(unique)

            for idx, lead in enumerate(unique):
                Actor.log.info(f'--- Lead {idx + 1}/{total_leads} ---')

                try:
                    result = await find_email_for_lead(
                        client, lead, li_at, jsessionid,
                        smtp_verify_url, smtp_verify_secret,
                        email_mode, gmail_pool=gmail_pool,
                        brave_api_key=brave_api_key,
                        you_api_key=you_api_key,
                    )
                except Exception as exc:
                    Actor.log.warning(f'Error: {exc}')
                    await Actor.push_data({
                        'linkedin_url': lead.get('profileUrl', '?'),
                        'found': False,
                        'error': str(exc),
                    })
                    total_processed += 1
                    continue

                total_processed += 1

                if result.get('found'):
                    total_found += 1
                    if result.get('verified'):
                        verified_count += 1
                    Actor.log.info(
                        f"  FOUND: {result['name']} -> {result['email']} "
                        f"(conf: {result.get('confidence', 0):.2f}, "
                        f"method: {result.get('verification_method', '?')})"
                    )
                else:
                    Actor.log.info(f"  MISS: {result.get('name', '?')} ({result.get('error', '')})")

                if result.get('personal_email'):
                    total_personal += 1
                    Actor.log.info(
                        f"  PERSONAL: {result['name']} -> {result['personal_email']} "
                        f"({result.get('personal_email_method', '?')})"
                    )

                await Actor.push_data(result)

                # Jitter between leads to avoid LinkedIn session-blocking
                await asyncio.sleep(random.uniform(1.5, 3.5))

                # Refresh JSESSIONID every 50 leads
                if total_processed % 50 == 0:
                    Actor.log.info('Refreshing JSESSIONID...')
                    new_j, exp = await get_jsessionid(client, li_at)
                    if exp:
                        Actor.log.warning('li_at expired — continuing in fallback-only mode (badge API + Brave SERP + input company)')
                        jsessionid = ''
                    elif new_j:
                        jsessionid = new_j

        Actor.log.info(f'\n=== COMPLETE ===')
        Actor.log.info(f'Processed:         {total_processed}')
        Actor.log.info(f'Work emails:       {total_found} ({total_found * 100 // max(total_processed, 1)}%)')
        Actor.log.info(f'Personal emails:   {total_personal} ({total_personal * 100 // max(total_processed, 1)}%)')
        Actor.log.info(f'SMTP verified:     {verified_count}')


asyncio.run(main())
