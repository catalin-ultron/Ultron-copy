import type { Env, FundraisingJob } from './types';
import { startLinkedInRun, startTwitterRun, startEmailFinderRun, fetchDataset } from './actors';
import { scoreInvestorLeads } from './gemma';
import { createJob, updateJob, getJob, saveLeadsToCRM, createFundraisingSequence, enrollLeadsInSequence, getLeadsForEnrichment, updateLeadEmail, updateLeadIdentity } from './db';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (s: string) => UUID_RE.test(s);

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    if (req.headers.get('x-worker-secret') !== env.WORKER_SECRET &&
        !url.pathname.startsWith('/webhook/')) {
      return new Response('unauthorized', { status: 401 });
    }

    try {
      if (url.pathname === '/run' && req.method === 'POST') {
        return await handleRun(req, env);
      }
      if (url.pathname === '/enrich-emails' && req.method === 'POST') {
        return await handleEnrichEmails(req, env);
      }
      const enrichM = url.pathname.match(/^\/webhook\/enrich\/([^/]+)\/email$/);
      if (enrichM && req.method === 'POST') {
        if (!isUuid(enrichM[1])) return new Response('invalid job id', { status: 400 });
        return await handleEnrichWebhook(req, env, enrichM[1]);
      }
      const m = url.pathname.match(/^\/webhook\/([^/]+)\/([^/]+)$/);
      if (m && req.method === 'POST') {
        if (!isUuid(m[1])) return new Response('invalid job id', { status: 400 });
        return await handleWebhook(req, env, m[1], m[2]);
      }
      if (url.pathname === '/health') {
        return Response.json({ ok: true, ts: Date.now() });
      }
      return new Response('not found', { status: 404 });
    } catch (e) {
      console.error('worker error', e);
      return Response.json({ error: String((e as Error).message ?? e) }, { status: 500 });
    }
  },
};

async function handleEnrichEmails(req: Request, env: Env): Promise<Response> {
  const body = await req.json() as { user_id: string; lead_ids?: string[]; li_at?: string; email_mode?: 'professional' | 'personal' | 'both' };
  if (!body.user_id) return Response.json({ error: 'user_id required' }, { status: 400 });
  const emailMode = body.email_mode ?? 'professional';
  const liAt = body.li_at ?? '';
  const leads = await getLeadsForEnrichment(env, body.user_id, body.lead_ids ?? []);
  if (!leads.length) return Response.json({ enriched: 0, skipped: 0, reason: 'no leads with linkedin_url found' });

  const job = await createJob(env, {
    user_id: body.user_id,
    status: 'running',
    sources: ['email'] as any,
    config: body,
    leads_pulled: leads.length,
    leads_scored: 0,
    leads_enrolled: 0,
  });

  await startEmailFinderRun(env, liAt, leads.map((l: any) => ({
    name: l.name,
    company: l.company ?? null,
    headline: l.headline ?? null,
    profileUrl: l.linkedin_url,
    linkedin_url: l.linkedin_url,
  })), `${env.WORKER_URL}/webhook/enrich/${job.id}/email`, emailMode);

  return Response.json({ started: true, count: leads.length, job_id: job.id });
}

async function handleEnrichWebhook(req: Request, env: Env, jobId: string): Promise<Response> {
  const job = await getJob(env, jobId);
  if (!job) return new Response('job not found', { status: 404 });

  const payload = await req.json() as { resource?: { defaultDatasetId?: string } };
  const datasetId = payload?.resource?.defaultDatasetId;
  if (!datasetId) return Response.json({ skipped: 'no dataset' });

  const items = await fetchDataset(env, datasetId);

  const validItems = items.filter((it: any) => it.error !== 'li_at_expired');
  const found = validItems.filter((it: any) => (it.found && it.email) || it.personal_email);

  // Persist Voyager identity on every valid item (even misses) so we never
  // lose the authoritative companyName/URN/universalName/domain we paid
  // LinkedIn API quota for.
  for (const item of validItems) {
    if (!item.linkedin_url) continue;
    if (item.companyName || item.companyUrn || item.universalName || item.domain) {
      await updateLeadIdentity(env, job.user_id, item.linkedin_url, {
        companyName: item.companyName ?? null,
        companyUrn: item.companyUrn ?? null,
        universalName: item.universalName ?? null,
        companyDomain: item.domain ?? null,
      });
    }
  }

  for (const item of found) {
    if (item.linkedin_url) {
      await updateLeadEmail(
        env,
        job.user_id,
        item.linkedin_url,
        item.email ?? null,
        item.verified ?? false,
        item.verification_method ?? 'unknown',
        item.personal_email ?? null,
        item.personal_email_method ?? 'unknown',
      );
    }
  }

  await updateJob(env, jobId, {
    status: 'completed',
    leads_enrolled: found.length,
    completed_at: new Date().toISOString(),
  });

  return Response.json({ ok: true, found: found.length, total: items.length });
}

async function handleRun(req: Request, env: Env): Promise<Response> {
  const body = await req.json() as {
    user_id: string;
    sources: ('linkedin' | 'twitter')[];
    linkedin_query?: string;
    twitter_query?: string;
    li_at?: string;
    max_leads?: number;
    campaign_name?: string;
    auto_enroll?: boolean;
  };

  if (!body.user_id || !body.sources?.length) {
    return Response.json({ error: 'user_id and sources required' }, { status: 400 });
  }

  const job = await createJob(env, {
    user_id: body.user_id,
    status: 'running',
    sources: body.sources,
    config: body,
    leads_pulled: 0,
    leads_scored: 0,
    leads_enrolled: 0,
  });

  const callbackBase = `${env.WORKER_URL}/webhook/${job.id}`;

  const starts: Promise<unknown>[] = [];
  if (body.sources.includes('linkedin') && body.linkedin_query) {
    const liAt = body.li_at ?? '';
    starts.push(startLinkedInRun(env, liAt, body.linkedin_query, body.max_leads ?? 50, `${callbackBase}/linkedin`));
  }
  if (body.sources.includes('twitter') && body.twitter_query) {
    starts.push(startTwitterRun(env, body.twitter_query, body.max_leads ?? 50, `${callbackBase}/twitter`));
  }
  await Promise.all(starts);

  return Response.json({ job_id: job.id, status: 'running' });
}

async function handleWebhook(req: Request, env: Env, jobId: string, step: string): Promise<Response> {
  const job = await getJob(env, jobId);
  if (!job) return new Response('job not found', { status: 404 });

  const payload = await req.json() as { resource?: { defaultDatasetId?: string; status?: string } };
  const datasetId = payload?.resource?.defaultDatasetId;
  if (!datasetId) return Response.json({ skipped: 'no dataset' });

  if (step === 'linkedin' || step === 'twitter') {
    const items = await fetchDataset(env, datasetId);

    const validItems = items.filter((it: any) => it.error !== 'li_at_expired');
    const source = step as 'linkedin' | 'twitter';
    const leads = validItems.map((it: any) => mapToLead(it, source));

    const scored = await scoreInvestorLeads(env, leads);
    const saved = await saveLeadsToCRM(env, job.user_id, scored);

    const cfg = job.config as any;
    const newPulled = (job.leads_pulled ?? 0) + validItems.length;
    const newScored = (job.leads_scored ?? 0) + scored.length;
    await updateJob(env, jobId, { leads_pulled: newPulled, leads_scored: newScored });

    if (cfg?.auto_enroll && saved.length) {
      const sequence = await createFundraisingSequence(env, job.user_id, cfg.campaign_name ?? 'Fundraising Outreach');
      const enrolled = await enrollLeadsInSequence(env, job.user_id, sequence.id, saved.map(l => l.id));
      await updateJob(env, jobId, {
        leads_enrolled: (job.leads_enrolled ?? 0) + enrolled,
        sequence_id: sequence.id,
      });
    }

    await maybeCompleteJob(env, jobId);
  }

  return Response.json({ ok: true });
}

async function maybeCompleteJob(env: Env, jobId: string) {
  // Atomic increment via RPC to avoid race condition when multiple webhooks arrive simultaneously
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/fundraising_job_tick`, {
      method: 'POST',
      headers: {
        'apikey': env.SUPABASE_SERVICE_KEY,
        'authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_job_id: jobId }),
    });
    if (!res.ok) {
      console.error('fundraising_job_tick RPC failed:', res.status, await res.text());
    }
  } catch (e) {
    console.error('fundraising_job_tick error:', e);
  }
}

function parseHeadline(headline?: string): { title?: string; company?: string } {
  if (!headline) return {};
  const m = headline.match(/^(.+?)\s+(?:at|@)\s+(.+?)(?:\s+\|.+)?$/i);
  if (m) return { title: m[1].trim(), company: m[2].trim() };
  const parts = headline.split(' | ');
  if (parts.length > 1) return { title: parts[0].trim(), company: parts[1].trim() };
  return { title: headline };
}

function mapToLead(it: any, source: 'linkedin' | 'twitter') {
  if (source === 'linkedin') {
    const { title, company } = parseHeadline(it.headline);
    return {
      name: it.name ?? '',
      title: title ?? null,
      company: company ?? null,
      email: it.email ?? null,
      linkedin_url: it.profileUrl ?? null,
      location: it.location ?? null,
      source,
      raw: it,
    };
  }
  return {
    name: it.name ?? it.displayName ?? it.username ?? '',
    title: it.bio?.split('\n')[0] ?? null,
    twitter_handle: it.username ?? it.handle ?? null,
    bio: it.bio ?? it.description ?? null,
    location: it.location ?? null,
    source,
    raw: it,
  };
}
