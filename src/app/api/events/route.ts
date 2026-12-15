import { NextResponse } from 'next/server';
import { HttpAuthError, requireAdminUser, requireGlobalOwner } from '@/lib/auth';
import { createEvent, listEventsForUser } from '@/lib/services/events';
import { extractRequestIp } from '@/lib/audit';

export async function GET(request: Request) {
  try {
    const user = await requireAdminUser();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || undefined;
    const status = searchParams.get('status') || undefined;

    const events = await listEventsForUser(user, { search, status });
    return NextResponse.json({ events });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    console.error('GET /api/events error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const owner = await requireGlobalOwner();
    const body = await request.json().catch(() => ({}));

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const exchangeDate = typeof body.exchangeDate === 'string' ? body.exchangeDate : '';
    const exchangeTime = typeof body.exchangeTime === 'string' ? body.exchangeTime : '';

    if (!name || !exchangeDate || !exchangeTime) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Name, exchangeDate, and exchangeTime are required' },
        { status: 400 }
      );
    }

    const giftBudget =
      body.giftBudget !== undefined && body.giftBudget !== null && body.giftBudget !== ''
        ? Number(body.giftBudget)
        : null;

    if (giftBudget !== null && (Number.isNaN(giftBudget) || giftBudget < 0)) {
      return NextResponse.json({ error: 'INVALID_BUDGET' }, { status: 400 });
    }

    const event = await createEvent(
      {
        name,
        description: typeof body.description === 'string' ? body.description : null,
        exchangeDate,
        exchangeTime,
        timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
        giftBudget,
        currency: typeof body.currency === 'string' ? body.currency : undefined,
        imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : null,
        registrationOpen: body.registrationOpen !== false,
        preventMutualExchanges: Boolean(body.preventMutualExchanges),
        adminUserIds: Array.isArray(body.adminUserIds)
          ? body.adminUserIds.filter((id: unknown): id is string => typeof id === 'string')
          : [],
      },
      owner,
      extractRequestIp(request)
    );

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    console.error('POST /api/events error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
