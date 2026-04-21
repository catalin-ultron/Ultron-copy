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
  status: 'queued' | 'running' | 'completed' | 'failed';
  sources: ('linkedin' | 'twitter')[];
  config: Record<string, unknown>;
  leads_pulled: number;
  leads_scored: number;
  leads_enrolled: number;
  webhooks_received: number;
  sequence_id?: string | null;
  error?: string | null;
  created_at?: string;
  completed_at?: string | null;
}

export interface Env {
  AI: Ai;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  APIFY_TOKEN: string;
  WORKER_SECRET: string;
  WORKER_URL: string;
  SMTP_VERIFY_URL: string;
  SMTP_VERIFY_SECRET: string;
  SUPABASE_PAT: string;
  SUPABASE_PROJECT_REF: string;
  BRAVE_SEARCH_API_KEY: string;
  YOU_API_KEY: string;
}
