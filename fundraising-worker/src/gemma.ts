import type { Env, FundraisingLead } from './types';

const GEMMA_MODEL = '@cf/google/gemma-3-12b-it';

const SYSTEM = `You are an investor lead qualifier. Given an investor lead, return JSON:
{"score": 0-100, "tier": "A"|"B"|"C"|"D", "reason": "<= 12 words"}
A = perfect fit (active fund, right stage, recent checks), B = strong, C = maybe, D = pass.
Return ONLY the JSON object. No prose.`;

export async function scoreInvestorLeads(env: Env, leads: FundraisingLead[]): Promise<FundraisingLead[]> {
  const out: FundraisingLead[] = [];
  const concurrency = 5;
  for (let i = 0; i < leads.length; i += concurrency) {
    const batch = leads.slice(i, i + concurrency);
    const scored = await Promise.all(batch.map(l => scoreOne(env, l)));
    out.push(...scored);
  }
  return out;
}

async function scoreOne(env: Env, lead: FundraisingLead): Promise<FundraisingLead> {
  const profile = [
    `Name: ${lead.name}`,
    lead.title && `Title: ${lead.title}`,
    lead.company && `Company: ${lead.company}`,
    lead.bio && `Bio: ${lead.bio.slice(0, 400)}`,
    lead.location && `Location: ${lead.location}`,
    `Source: ${lead.source}`,
  ].filter(Boolean).join('\n');

  try {
    const res = await env.AI.run(GEMMA_MODEL, {
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: profile },
      ],
      max_tokens: 500,
      temperature: 0.2,
    }) as any;

    const raw: string = res?.response ?? res?.choices?.[0]?.message?.content ?? '';
    const cleaned = raw.replace(/```json\s*|\s*```/g, '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first === -1 || last === -1 || last <= first) {
      console.warn('scoreOne no-parse raw:', raw.slice(0, 200));
      return { ...lead, score: 0, tier: 'D', score_reason: 'no parse' };
    }
    const parsed = JSON.parse(cleaned.slice(first, last + 1)) as { score: number; tier: 'A'|'B'|'C'|'D'; reason: string };
    return {
      ...lead,
      score: Math.max(0, Math.min(100, parsed.score ?? 0)),
      tier: parsed.tier ?? 'D',
      score_reason: parsed.reason ?? '',
    };
  } catch (e) {
    console.error('scoreOne failed', lead.name, e);
    return { ...lead, score: 0, tier: 'D', score_reason: 'error' };
  }
}
