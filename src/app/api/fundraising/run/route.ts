import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function getUserId(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get('authorization');
  const accessToken = authHeader?.replace('Bearer ', '');
  if (accessToken) {
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user } } = await supabase.auth.getUser(accessToken);
    if (user) return user.id;
  }
  const cookieHeader = req.headers.get('cookie');
  if (cookieHeader) {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Cookie: cookieHeader } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (user) return user.id;
  }
  return null;
}

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const body = await req.json();

  const workerUrl = process.env.FUNDRAISING_WORKER_URL;
  const workerSecret = process.env.FUNDRAISING_WORKER_SECRET;
  if (!workerUrl || !workerSecret) {
    return NextResponse.json({ error: 'worker not configured' }, { status: 500 });
  }

  const res = await fetch(`${workerUrl}/run`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-worker-secret': workerSecret,
    },
    body: JSON.stringify({ ...body, user_id: userId }),
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
