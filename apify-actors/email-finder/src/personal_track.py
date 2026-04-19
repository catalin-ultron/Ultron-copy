"""Personal email track — all candidates routed through VM /verify.

Trusted methods (found=True, verified=True): google_people_pa, smtp_verified.
Permissive methods (found=True, verified=False, low_confidence=True): ms365_verified.
Other VM methods (domain_valid, vm_empty_response, etc.): not emitted.
"""

import asyncio
import logging

import httpx

from .vm_client import verify_email_via_vm_single

log = logging.getLogger(__name__)


def generate_personal_patterns(first: str, last: str) -> list:
    first = ''.join(c for c in first.lower() if c.isalpha())
    last = ''.join(c for c in last.lower() if c.isalpha())
    if not first or not last:
        return []
    fi = first[0]
    domains = [
        ('gmail.com', 'gmail', 1),
        ('outlook.com', 'outlook', 2),
        ('hotmail.com', 'hotmail', 2),
    ]
    patterns = []
    for domain, provider, tier in domains:
        patterns.append({'email': f'{first}.{last}@{domain}', 'pattern': 'first.last', 'provider': provider, 'tier': tier})
        patterns.append({'email': f'{first}{last}@{domain}', 'pattern': 'firstlast', 'provider': provider, 'tier': tier})
        patterns.append({'email': f'{fi}{last}@{domain}', 'pattern': 'flast', 'provider': provider, 'tier': tier})
        patterns.append({'email': f'{first}@{domain}', 'pattern': 'first', 'provider': provider, 'tier': tier})
    return patterns


async def run_personal_track(
    client: httpx.AsyncClient,
    result: dict,
    first: str,
    last: str,
    vm_url: str,
    vm_secret: str,
) -> dict:
    patterns = generate_personal_patterns(first, last)
    if not patterns:
        return result

    log.info(f'  [personal] testing {len(patterns)} patterns via VM')
    trusted_methods = {'google_people_pa', 'smtp_verified'}
    permissive_methods = {'ms365_verified'}

    perm_candidate = None

    for p in patterns:
        r = await verify_email_via_vm_single(client, p['email'], vm_url, vm_secret)
        await asyncio.sleep(0.3)

        if r.get('status') != 'valid':
            continue

        method = r.get('method', '')
        if method in trusted_methods:
            result['personal_email'] = p['email']
            result['personal_email_confidence'] = r.get('confidence', 0.9)
            result['personal_email_verified'] = True
            result['personal_email_method'] = method
            result['personal_email_low_confidence'] = False
            log.info(f'  PERSONAL (trusted): {p["email"]} via {method}')
            return result

        if method in permissive_methods and perm_candidate is None:
            perm_candidate = {
                'email': p['email'],
                'confidence': r.get('confidence', 0.9),
                'method': method,
            }

    if perm_candidate:
        result['personal_email'] = perm_candidate['email']
        result['personal_email_confidence'] = perm_candidate['confidence'] * 0.7
        result['personal_email_verified'] = False
        result['personal_email_method'] = perm_candidate['method']
        result['personal_email_low_confidence'] = True
        log.info(f'  PERSONAL (low-confidence): {perm_candidate["email"]} via {perm_candidate["method"]}')

    return result
