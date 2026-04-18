export interface FundraisingLead {
  name: string;
  title?: string;
  company?: string;
  email?: string;
  linkedin_url?: string;
  twitter_handle?: string;
  bio?: string;
  location?: string;
  source: 'linkedin' | 'twitter';
  score?: number;
  tier?: 'A' | 'B' | 'C' | 'D';
  score_reason?: string;
  raw?: Record<string, unknown>;
}

export interface FundraisingJob {
  id: string;
  user_id: string;
  status: 'pending' | 'running' | 'complete' | 'failed';
  step?: string;
  criteria: Record<string, unknown>;
  sequence_id?: string | null;
  apify_linkedin_run_id?: string;
  apify_twitter_run_id?: string;
  apify_email_finder_run_id?: string;
  linkedin_done?: boolean;
  twitter_done?: boolean;
  linkedin_leads?: FundraisingLead[];
  twitter_leads?: FundraisingLead[];
  all_leads?: FundraisingLead[];
  enriched_leads?: FundraisingLead[];
  stats?: Record<string, number>;
  error?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Env {
  AI: Ai;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  APIFY_TOKEN: string;
  WORKER_SECRET: string;
  WORKER_URL: string;
}
