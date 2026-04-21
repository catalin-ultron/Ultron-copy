import type { Env } from './types';

const APIFY_BASE = 'https://api.apify.com/v2';
const LINKEDIN_ACTOR = 'catalinfetean~ultron-linkedin';
const TWITTER_ACTOR = 'catalinfetean~ultron-twitter-angels';
const EMAIL_FINDER_ACTOR = 'catalinfetean~ultron-enrich-email';

async function startActor(env: Env, actorId: string, input: unknown, webhookUrl: string, timeoutSecs = 1800) {
  const webhooks = [{
    eventTypes: ['ACTOR.RUN.SUCCEEDED', 'ACTOR.RUN.FAILED', 'ACTOR.RUN.TIMED_OUT', 'ACTOR.RUN.ABORTED'],
    requestUrl: webhookUrl,
  }];
  const url = `${APIFY_BASE}/acts/${actorId}/runs?token=${env.APIFY_TOKEN}&timeout=${timeoutSecs}&webhooks=${encodeURIComponent(btoa(JSON.stringify(webhooks)))}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(`apify start ${actorId} failed: ${res.status} ${await res.text()}`);
  }
  return await res.json() as { data: { id: string; defaultDatasetId: string } };
}

export function startLinkedInRun(env: Env, liAt: string, query: string, maxLeads: number, webhookUrl: string) {
  return startActor(env, LINKEDIN_ACTOR, {
    li_at: liAt,
    queries: [query],
    max_results_per_query: maxLeads,
    search_delay: 5000,
    you_api_key: env.YOU_API_KEY ?? '',
  }, webhookUrl);
}

export function startTwitterRun(env: Env, query: string, maxLeads: number, webhookUrl: string) {
  return startActor(env, TWITTER_ACTOR, {
    searchTerms: [query],
    maxItems: maxLeads,
  }, webhookUrl);
}

export function startEmailFinderRun(
  env: Env,
  liAt: string,
  leads: { name: string; company?: string; profileUrl?: string; linkedin_url?: string; headline?: string }[],
  webhookUrl: string,
  emailMode: 'professional' | 'personal' | 'both' = 'professional',
) {
  return startActor(env, EMAIL_FINDER_ACTOR, {
    li_at: liAt,
    leads,
    smtp_verify_url: env.SMTP_VERIFY_URL ?? '',
    smtp_verify_secret: env.SMTP_VERIFY_SECRET ?? '',
    email_mode: emailMode,
    supabase_project_ref: env.SUPABASE_PROJECT_REF ?? '',
    supabase_pat: env.SUPABASE_PAT ?? '',
    brave_search_api_key: env.BRAVE_SEARCH_API_KEY ?? '',
    you_api_key: env.YOU_API_KEY ?? '',
  }, webhookUrl);
}

export async function fetchDataset(env: Env, datasetId: string): Promise<any[]> {
  const url = `${APIFY_BASE}/datasets/${datasetId}/items?token=${env.APIFY_TOKEN}&clean=true&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetchDataset ${datasetId} failed: ${res.status}`);
  return await res.json() as any[];
}
