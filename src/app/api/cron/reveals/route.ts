import { NextResponse } from 'next/server';
import { processDueReveals } from '@/lib/reveal-scheduler';

async function handleCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
  }

  const summary = await processDueReveals();
  return NextResponse.json({ ok: true, summary });
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
