import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const supabase = await createServerClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) {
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
    body: JSON.stringify({ ...body, user_id: user.id }),
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
