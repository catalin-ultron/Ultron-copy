import { connect } from 'cloudflare:sockets';

const TIMEOUT_MS = 10000;
const HELO = 'verify.ultron.nexitynetwork.org';
const FROM = 'verify@ultron.nexitynetwork.org';

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

async function readSmtpResponse(reader) {
  const dec = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await withTimeout(reader.read(), TIMEOUT_MS);
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\r\n');
    buf = lines.pop() ?? '';
    for (const line of lines) {
      if (!line) continue;
      if (line.length >= 4 && line[3] === ' ') {
        return { code: line.slice(0, 3), line };
      }
      // line[3] === '-' means multiline, keep reading
    }
  }
  return { code: '000', line: '' };
}

async function getMxHost(domain) {
  try {
    const res = await withTimeout(
      fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, {
        headers: { accept: 'application/dns-json' },
      }),
      5000,
    );
    const data = await res.json();
    if (!data.Answer?.length) return domain;
    const sorted = data.Answer
      .filter(r => r.type === 15)
      .map(r => {
        const parts = r.data.trim().split(/\s+/);
        return { prio: parseInt(parts[0], 10), host: parts[1].replace(/\.$/, '') };
      })
      .sort((a, b) => a.prio - b.prio);
    return sorted[0]?.host ?? domain;
  } catch {
    return domain;
  }
}

async function smtpProbe(email, mxHost, port) {
  const useTls = port === 465;
  const sock = connect({ hostname: mxHost, port }, useTls ? { secureTransport: 'on' } : {});

  let reader = sock.readable.getReader();
  let writer = sock.writable.getWriter();
  const enc = new TextEncoder();

  const send = async (cmd, r, w) => {
    await w.write(enc.encode(cmd + '\r\n'));
    return readSmtpResponse(r);
  };

  try {
    // Read greeting
    const greeting = await withTimeout(readSmtpResponse(reader), TIMEOUT_MS);
    if (!greeting.code.startsWith('2')) throw new Error(`no greeting: ${greeting.code}`);

    // EHLO
    await send(`EHLO ${HELO}`, reader, writer);

    // STARTTLS upgrade for port 587
    if (port === 587) {
      const tls = await send('STARTTLS', reader, writer);
      if (tls.code === '220') {
        reader.releaseLock();
        writer.releaseLock();
        const tlsSock = sock.startTls();
        reader = tlsSock.readable.getReader();
        writer = tlsSock.writable.getWriter();
        await send(`EHLO ${HELO}`, reader, writer);
      }
    }

    // MAIL FROM
    const mf = await send(`MAIL FROM:<${FROM}>`, reader, writer);
    if (!mf.code.startsWith('2')) throw new Error(`MAIL FROM rejected: ${mf.code}`);

    // RCPT TO — the actual check
    const rt = await send(`RCPT TO:<${email}>`, reader, writer);
    await send('QUIT', reader, writer).catch(() => {});
    return rt.code;
  } finally {
    try { reader.releaseLock(); } catch {}
    try { writer.releaseLock(); } catch {}
    try { sock.close(); } catch {}
  }
}

async function tryPorts(email, mxHost) {
  for (const port of [587, 465, 25]) {
    try {
      const code = await smtpProbe(email, mxHost, port);
      return { code, port };
    } catch {
      // try next port
    }
  }
  return { code: null, port: null };
}

// Cache catch-all results per domain within a request batch
const catchAllCache = new Map();

async function isCatchAll(mxHost, domain) {
  if (catchAllCache.has(domain)) return catchAllCache.get(domain);
  const garbage = `no-such-user-zzz9x7q2@${domain}`;
  let result = false;
  for (const port of [587, 465, 25]) {
    try {
      const code = await smtpProbe(garbage, mxHost, port);
      result = code.startsWith('2');
      break;
    } catch {
      // continue
    }
  }
  catchAllCache.set(domain, result);
  return result;
}

async function verifyEmail(email) {
  const domain = email.split('@')[1];
  if (!domain) return { email, status: 'invalid', confidence: 0.95, method: 'parse' };

  let mxHost;
  try {
    mxHost = await getMxHost(domain);
  } catch {
    mxHost = domain;
  }

  const { code } = await tryPorts(email, mxHost);

  if (code === null) {
    return { email, status: 'unknown', confidence: 0.45, method: 'smtp_unreachable' };
  }

  // 5xx = rejected
  if (code.startsWith('5')) {
    return { email, status: 'invalid', confidence: 0.95, method: 'smtp_rejected' };
  }

  // 2xx = accepted
  if (code.startsWith('2')) {
    const catchAll = await isCatchAll(mxHost, domain);
    if (catchAll) {
      return { email, status: 'catch-all', confidence: 0.55, method: 'smtp_catch_all' };
    }
    return { email, status: 'valid', confidence: 0.92, method: 'smtp_verified' };
  }

  // 4xx or other = temp failure / greylisted
  return { email, status: 'unknown', confidence: 0.45, method: 'smtp_temp_fail' };
}

export default {
  async fetch(req, env) {
    if (req.headers.get('x-worker-secret') !== env.WORKER_SECRET) {
      return new Response('unauthorized', { status: 401 });
    }

    const url = new URL(req.url);

    if (url.pathname === '/verify' && req.method === 'POST') {
      const body = await req.json();
      if (!Array.isArray(body)) {
        return Response.json({ error: 'expected array' }, { status: 400 });
      }
      const results = await Promise.all(body.map(item => verifyEmail(item.email)));
      return Response.json(results);
    }

    if (url.pathname === '/health') {
      return Response.json({ ok: true, ts: Date.now() });
    }

    return new Response('not found', { status: 404 });
  },
};
