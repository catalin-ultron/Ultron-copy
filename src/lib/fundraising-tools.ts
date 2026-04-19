export const FUNDRAISING_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'fundraising_outreach',
      description:
        'ONLY for finding and reaching INVESTORS (VCs, angels, seed funds) to raise a funding round — NOT for customer sales or customer outreach. Runs the full fundraising autopilot: pulls investor leads from LinkedIn and/or Twitter via Apify, scores with Gemma, saves to CRM, optionally creates a sequence and enrolls leads. Leads are written to the CRM automatically via webhook — no further action needed after calling this. Returns a job_id. IMPORTANT: LinkedIn scraping requires a saved li_at cookie — call check_fundraising_job first or tell user to save it if missing.',
      parameters: {
        type: 'object',
        properties: {
          sources: {
            type: 'array',
            items: { type: 'string', enum: ['linkedin', 'twitter'] },
            description: 'Which actors to run.',
          },
          linkedin_query: {
            type: 'string',
            description: 'Search query for LinkedIn Prospector (e.g., "seed stage AI investor SF").',
          },
          twitter_query: {
            type: 'string',
            description: 'Search query for Twitter Angels actor (e.g., "angel investor AI").',
          },
          max_leads: {
            type: 'number',
            description: 'Max leads per source. Default 50.',
          },
          campaign_name: {
            type: 'string',
            description: 'Name of the campaign to create. Default "Fundraising Outreach".',
          },
          auto_enroll: {
            type: 'boolean',
            description: 'If true, scored leads are auto-enrolled in the campaign sequence. Default true.',
          },
        },
        required: ['sources'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'linkedin_prospector',
      description:
        'Run only the LinkedIn Prospector actor (catalinfetean/ultron-linkedin) and save scored leads to the CRM. Use for manual/debug runs without enrolling in a campaign. IMPORTANT: Requires a saved li_at session cookie. If missing, tell the user to get it from browser DevTools → Application → Cookies → linkedin.com → li_at, then call outreach_pipeline save_linkedin_cookie.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'LinkedIn search query.' },
          max_leads: { type: 'number', description: 'Default 50.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'twitter_angel_scraper',
      description:
        'Run only the Twitter Angels actor (catalinfetean/ultron-twitter-angels) and save scored leads to the CRM. Use for manual/debug runs.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Twitter search query.' },
          max_leads: { type: 'number', description: 'Default 50.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'email_finder',
      description:
        'Run only the Email Finder actor (catalinfetean/ultron-enrich-email) against existing CRM leads to enrich them with email addresses.',
      parameters: {
        type: 'object',
        properties: {
          lead_ids: {
            type: 'array',
            items: { type: 'string' },
            description: 'CRM lead IDs to enrich. If empty, enriches all leads missing an email.',
          },
        },
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'check_fundraising_job',
      description:
        'Check the status of a fundraising pipeline job. Use this 2-4 minutes after starting a job to see if it completed and how many leads were pulled/scored/enrolled. Also use this when the user asks "are the leads in yet?" or "what happened with that investor search?".',
      parameters: {
        type: 'object',
        properties: {
          job_id: {
            type: 'string',
            description: 'The job_id returned when the fundraising job was started.',
          },
        },
        required: ['job_id'],
      },
    },
  },
];

export interface FundraisingToolContext {
  userId: string;
}

const LI_AT_MISSING_ERROR = JSON.stringify({
  error: 'linkedin_cookie_missing',
  message:
    'No LinkedIn session cookie (li_at) found. This is separate from the LinkedIn OAuth connection used for posting. ' +
    'To get it: open linkedin.com in your browser → DevTools (F12) → Application → Cookies → linkedin.com → copy the "li_at" value. ' +
    'Then tell me: "save my LinkedIn cookie: [paste value]" and I\'ll store it securely. After that, rerun this command.',
});

async function fetchLinkedInCookie(userId: string): Promise<string | null> {
  const { createClient } = await import('@supabase/supabase-js');
  const { decrypt } = await import('@/lib/encryption');
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const { data } = await supabase
    .from('social_accounts')
    .select('access_token')
    .eq('user_id', userId)
    .eq('provider', 'linkedin_cookie')
    .eq('provider_account_id', 'li_at')
    .eq('status', 'active')
    .single();
  if (!data?.access_token) return null;
  try { return decrypt(data.access_token); } catch { return null; }
}

async function callWorker(path: string, body: unknown): Promise<string> {
  const url = process.env.FUNDRAISING_WORKER_URL;
  const secret = process.env.FUNDRAISING_WORKER_SECRET;
  if (!url || !secret) {
    return JSON.stringify({ error: 'fundraising worker not configured (set FUNDRAISING_WORKER_URL and FUNDRAISING_WORKER_SECRET)' });
  }
  const res = await fetch(`${url}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-worker-secret': secret,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return JSON.stringify({ error: `worker returned ${res.status}`, detail: data });
  }
  return JSON.stringify(data);
}

export async function executeFundraisingTool(
  name: string,
  ctx: FundraisingToolContext,
  args: Record<string, unknown>,
): Promise<string> {
  switch (name) {
    case 'fundraising_outreach': {
      const needsLinkedIn = (args.sources as string[]).includes('linkedin');
      if (needsLinkedIn) {
        const liAt = await fetchLinkedInCookie(ctx.userId);
        if (!liAt) return LI_AT_MISSING_ERROR;
        return callWorker('/run', {
          user_id: ctx.userId,
          sources: args.sources,
          linkedin_query: args.linkedin_query,
          twitter_query: args.twitter_query,
          li_at: liAt,
          max_leads: args.max_leads ?? 50,
          campaign_name: args.campaign_name ?? 'Fundraising Outreach',
          auto_enroll: args.auto_enroll !== false,
        });
      }
      return callWorker('/run', {
        user_id: ctx.userId,
        sources: args.sources,
        twitter_query: args.twitter_query,
        max_leads: args.max_leads ?? 50,
        campaign_name: args.campaign_name ?? 'Fundraising Outreach',
        auto_enroll: args.auto_enroll !== false,
      });
    }

    case 'linkedin_prospector': {
      const liAt = await fetchLinkedInCookie(ctx.userId);
      if (!liAt) return LI_AT_MISSING_ERROR;
      return callWorker('/run', {
        user_id: ctx.userId,
        sources: ['linkedin'],
        linkedin_query: args.query,
        li_at: liAt,
        max_leads: args.max_leads ?? 50,
        auto_enroll: false,
      });
    }

    case 'twitter_angel_scraper':
      return callWorker('/run', {
        user_id: ctx.userId,
        sources: ['twitter'],
        twitter_query: args.query,
        max_leads: args.max_leads ?? 50,
        auto_enroll: false,
      });

    case 'email_finder': {
      const liAt = await fetchLinkedInCookie(ctx.userId);
      if (!liAt) return LI_AT_MISSING_ERROR;
      return callWorker('/enrich-emails', {
        user_id: ctx.userId,
        lead_ids: args.lead_ids ?? [],
        li_at: liAt,
      });
    }

    case 'check_fundraising_job': {
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
      );
      const { data, error } = await supabase
        .from('fundraising_jobs')
        .select('id,status,sources,leads_pulled,leads_scored,leads_enrolled,error,created_at,completed_at,webhooks_received')
        .eq('id', args.job_id as string)
        .eq('user_id', ctx.userId)
        .single();
      if (error || !data) return JSON.stringify({ error: 'Job not found or access denied.' });
      // Detect stuck jobs: still running after 30 minutes
      if (data.status === 'running' && data.created_at) {
        const ageMinutes = (Date.now() - new Date(data.created_at).getTime()) / 60000;
        if (ageMinutes > 30) {
          return JSON.stringify({ ...data, status: 'timed_out', _note: 'Job has been running for over 30 minutes with no completion — likely stuck due to a webhook delivery failure. Start a new job.' });
        }
      }
      return JSON.stringify(data);
    }

    default:
      return JSON.stringify({ error: `unknown fundraising tool: ${name}` });
  }
}
