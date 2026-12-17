import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireEventAccess, requireGlobalOwner, resolveEventRow } from '@/lib/auth';
import { extractRequestIp, logAdminAction } from '@/lib/audit';
import { updateEvent } from '@/lib/services/events';
import { buildEventDashboardPayload } from '@/lib/services/event-dashboard';

export async function GET(
  _request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { eventId } = await requireEventAccess(idOrSlug);
    const payload = await buildEventDashboardPayload(eventId);
    if (!payload) {
      return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
    }
    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    console.error('GET /api/events/[eventId] error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));

    const giftBudget =
      body.giftBudget === undefined
        ? undefined
        : body.giftBudget === null || body.giftBudget === ''
          ? null
          : Number(body.giftBudget);

    if (giftBudget !== undefined && giftBudget !== null && (Number.isNaN(giftBudget) || giftBudget < 0)) {
      return NextResponse.json({ error: 'INVALID_BUDGET' }, { status: 400 });
    }

    const updated = await updateEvent(
      eventId,
      {
        name: typeof body.name === 'string' ? body.name : undefined,
        description: body.description !== undefined ? body.description : undefined,
        exchangeDate: typeof body.exchangeDate === 'string' ? body.exchangeDate : undefined,
        exchangeTime: typeof body.exchangeTime === 'string' ? body.exchangeTime : undefined,
        timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
        giftBudget,
        currency: typeof body.currency === 'string' ? body.currency : undefined,
        imageUrl: body.imageUrl !== undefined ? body.imageUrl : undefined,
        registrationOpen:
          typeof body.registrationOpen === 'boolean' ? body.registrationOpen : undefined,
        preventMutualExchanges:
          typeof body.preventMutualExchanges === 'boolean'
            ? body.preventMutualExchanges
            : undefined,
        excludedPairs: Array.isArray(body.excludedPairs) ? body.excludedPairs : undefined,
      },
      user,
      extractRequestIp(request)
    );

    return NextResponse.json({ event: updated });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    if (err instanceof Error && err.message === 'CANNOT_EDIT_DATE_AFTER_REVEAL') {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error('PATCH /api/events/[eventId] error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const owner = await requireGlobalOwner();
    const { eventId: idOrSlug } = await context.params;
    const event = await resolveEventRow(idOrSlug);
    if (!event) {
      return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
    }

    const db = await ensureDbReady();
    await db.query(`DELETE FROM events WHERE id = $1`, [event.id]);
    await logAdminAction({
      actorUserId: owner.id,
      action: 'event_deleted',
      targetType: 'event',
      targetId: event.id,
      metadata: { slug: event.slug },
      ipAddress: extractRequestIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
