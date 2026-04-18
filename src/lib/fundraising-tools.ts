import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const FUNDRAISING_TOOLS: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'fundraising_outreach',
      description:
        'Run the full fundraising autopilot: pull investor leads from LinkedIn and/or Twitter via Apify, score with Gemma, save to CRM, optionally create a campaign and enroll. Returns a job_id for status polling. Use this for the user\'s primary fundraising request.',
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
    type: 'function',
    function: {
      name: 'linkedin_prospector',
      description:
        'Run only the LinkedIn Prospector actor (catalinfetean/ultron-linkedin) and save scored leads to the CRM. Use for manual/debug runs without enrolling in a campaign.',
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
    type: 'function',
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
    type: 'function',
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
];

export interface FundraisingToolContext {
  userId: string;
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
    case 'fundraising_outreach':
      return callWorker('/run', {
        user_id: ctx.userId,
        sources: args.sources,
        linkedin_query: args.linkedin_query,
        twitter_query: args.twitter_query,
        max_leads: args.max_leads ?? 50,
        campaign_name: args.campaign_name ?? 'Fundraising Outreach',
        auto_enroll: args.auto_enroll !== false,
      });

    case 'linkedin_prospector':
      return callWorker('/run', {
        user_id: ctx.userId,
        sources: ['linkedin'],
        linkedin_query: args.query,
        max_leads: args.max_leads ?? 50,
        auto_enroll: false,
      });

    case 'twitter_angel_scraper':
      return callWorker('/run', {
        user_id: ctx.userId,
        sources: ['twitter'],
        twitter_query: args.query,
        max_leads: args.max_leads ?? 50,
        auto_enroll: false,
      });

    case 'email_finder':
      return callWorker('/enrich-emails', {
        user_id: ctx.userId,
        lead_ids: args.lead_ids ?? [],
      });

    default:
      return JSON.stringify({ error: `unknown fundraising tool: ${name}` });
  }
}
