import type { Env, FundraisingLead, FundraisingJob } from './types';

async function sb(env: Env, path: string, init: RequestInit = {}) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      'apikey': env.SUPABASE_SERVICE_KEY,
      'authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'content-type': 'application/json',
      'prefer': 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`supabase ${path} ${res.status}: ${await res.text()}`);
  return res;
}

export async function createJob(env: Env, job: Partial<FundraisingJob>): Promise<FundraisingJob> {
  const res = await sb(env, 'fundraising_jobs', { method: 'POST', body: JSON.stringify(job) });
  const rows = await res.json() as FundraisingJob[];
  return rows[0];
}

export async function updateJob(env: Env, id: string, patch: Partial<FundraisingJob>): Promise<void> {
  await sb(env, `fundraising_jobs?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function getJob(env: Env, id: string): Promise<FundraisingJob | null> {
  const res = await sb(env, `fundraising_jobs?id=eq.${id}&select=*`, { method: 'GET' });
  const rows = await res.json() as FundraisingJob[];
  return rows[0] ?? null;
}

export async function saveLeadsToCRM(env: Env, userId: string, leads: FundraisingLead[]): Promise<{ id: string }[]> {
  if (!leads.length) return [];
  const rows = leads.map(l => ({
    user_id: userId,
    name: l.name,
    title: l.title ?? null,
    company: l.company ?? null,
    email: l.email ?? null,
    linkedin_url: l.linkedin_url ?? null,
    location: l.location ?? null,
    score: l.score ?? 0,
    status: 'new',
    source: l.source,
    notes: l.score_reason ?? null,
    enrichment_data: {
      tier: l.tier ?? null,
      bio: l.bio ?? null,
      twitter_handle: l.twitter_handle ?? null,
      lead_type: 'investor',
      apify_raw: l.raw ?? null,
    },
  }));
  const res = await sb(env, 'leads', { method: 'POST', body: JSON.stringify(rows) });
  return await res.json() as { id: string }[];
}

export async function createFundraisingSequence(env: Env, userId: string, name: string): Promise<{ id: string }> {
  const res = await sb(env, 'crm_sequences', {
    method: 'POST',
    body: JSON.stringify({
      user_id: userId,
      name,
      status: 'active',
      steps: [],
    }),
  });
  const rows = await res.json() as { id: string }[];
  return rows[0];
}

export async function enrollLeadsInSequence(env: Env, userId: string, sequenceId: string, leadIds: string[]): Promise<number> {
  if (!leadIds.length) return 0;
  const rows = leadIds.map(lead_id => ({
    user_id: userId,
    sequence_id: sequenceId,
    lead_id,
    status: 'active',
    current_step: 0,
  }));
  await sb(env, 'crm_sequence_enrollments', { method: 'POST', body: JSON.stringify(rows) });
  return leadIds.length;
}

export async function updateLeadEmail(
  env: Env,
  userId: string,
  linkedinUrl: string,
  email: string | null,
  verified: boolean,
  verificationMethod: string,
  personalEmail: string | null = null,
  personalEmailMethod: string = 'unknown',
): Promise<void> {
  const filter = `leads?user_id=eq.${userId}&linkedin_url=eq.${encodeURIComponent(linkedinUrl)}`;

  // Fetch existing enrichment_data so we don't overwrite apify_raw etc.
  const fetchRes = await sb(env, `${filter}&select=enrichment_data`, { method: 'GET' });
  const rows = await fetchRes.json() as { enrichment_data: Record<string, unknown> | null }[];
  const existing = rows[0]?.enrichment_data ?? {};

  const patch: Record<string, unknown> = {
    enrichment_data: {
      ...existing,
      ...(email ? { email_verified: verified, email_verification_method: verificationMethod } : {}),
      ...(personalEmail ? { personal_email_method: personalEmailMethod } : {}),
    },
  };
  if (email) patch.email = email;
  if (personalEmail) patch.personal_email = personalEmail;

  const urlFilter = email
    ? `${filter}&email=is.null`
    : filter;

  await sb(env, urlFilter, { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function updateLeadIdentity(
  env: Env,
  userId: string,
  linkedinUrl: string,
  identity: {
    companyName?: string | null;
    companyUrn?: string | null;
    universalName?: string | null;
    companyDomain?: string | null;
  },
): Promise<void> {
  const filter = `user_id=eq.${userId}&linkedin_url=eq.${encodeURIComponent(linkedinUrl)}`;
  const getRes = await sb(env, `leads?${filter}&select=id,company,company_domain,enrichment_data`, { method: 'GET' });
  const rows = await getRes.json() as {
    id: string;
    company: string | null;
    company_domain: string | null;
    enrichment_data: Record<string, unknown> | null;
  }[];
  if (!rows.length) return;
  const row = rows[0];
  const enrichment: Record<string, unknown> = { ...(row.enrichment_data ?? {}) };
  if (identity.companyName) enrichment.voyager_companyName = identity.companyName;
  if (identity.companyUrn) enrichment.voyager_companyUrn = identity.companyUrn;
  if (identity.universalName) enrichment.voyager_universalName = identity.universalName;
  if (identity.companyDomain) enrichment.voyager_companyDomain = identity.companyDomain;
  const patch: Record<string, unknown> = { enrichment_data: enrichment };
  if (!row.company && identity.companyName) patch.company = identity.companyName;
  if (!row.company_domain && identity.companyDomain) patch.company_domain = identity.companyDomain;
  await sb(env, `leads?id=eq.${row.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function getLeadsForEnrichment(
  env: Env,
  userId: string,
  leadIds: string[],
): Promise<{ id: string; name: string; company?: string; linkedin_url?: string; headline?: string }[]> {
  // Only fetch leads that have a linkedin_url — actor cannot find emails without it
  const filter = leadIds.length
    ? `user_id=eq.${userId}&id=in.(${leadIds.join(',')})&email=is.null&linkedin_url=not.is.null`
    : `user_id=eq.${userId}&email=is.null&linkedin_url=not.is.null`;
  const res = await sb(env, `leads?${filter}&select=id,name,company,linkedin_url,enrichment_data`, { method: 'GET' });
  const rows = await res.json() as { id: string; name: string; company?: string; linkedin_url?: string; enrichment_data?: any }[];
  return rows.map(r => ({
    ...r,
    headline: r.enrichment_data?.apify_raw?.headline ?? undefined,
  }));
}
