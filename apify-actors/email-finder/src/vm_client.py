"""Single-email wrapper around the VM /verify endpoint."""

import httpx
import logging

log = logging.getLogger(__name__)


async def verify_email_via_vm_single(
    client: httpx.AsyncClient,
    email: str,
    vm_url: str,
    vm_secret: str,
) -> dict:
    if not vm_url or not vm_secret:
        return {'email': email, 'status': 'unknown', 'confidence': 0.3, 'method': 'no_vm_config'}
    try:
        resp = await client.post(
            f'{vm_url}/verify',
            json=[{'email': email}],
            headers={'x-worker-secret': vm_secret},
            timeout=30,
        )
        resp.raise_for_status()
        data = resp.json()
        if isinstance(data, list) and data:
            r = data[0]
            log.info(f"  [vm] {email} -> {r.get('status')} ({r.get('method')}, {r.get('confidence', 0):.2f})")
            return r
        return {'email': email, 'status': 'unknown', 'confidence': 0.3, 'method': 'vm_empty_response'}
    except Exception as e:
        log.warning(f'  [vm] {email} error: {e}')
        return {'email': email, 'status': 'unknown', 'confidence': 0.3, 'method': 'vm_error'}
