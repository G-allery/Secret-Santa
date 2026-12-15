import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireGlobalOwner, resolveEventRow } from '@/lib/auth';
import { extractRequestIp, logAdminAction } from '@/lib/audit';

export async function POST(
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

    const body = await request.json().catch(() => ({}));
    const userId = typeof body.userId === 'string' ? body.userId : '';
    if (!userId) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const db = await ensureDbReady();
    const userCheck = await db.query<{ id: string; email: string }>(
      `SELECT id, email FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
      [userId]
    );
    if (userCheck.rows.length === 0) {
      return NextResponse.json({ error: 'USER_NOT_FOUND' }, { status: 404 });
    }

    await db.query(
      `INSERT INTO event_admins (event_id, user_id, assigned_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (event_id, user_id) DO NOTHING`,
      [event.id, userId, owner.id]
    );

    await logAdminAction({
      eventId: event.id,
      actorUserId: owner.id,
      action: 'event_admin_assigned',
      targetType: 'user',
      targetId: userId,
      metadata: { email: userCheck.rows[0].email },
      ipAddress: extractRequestIp(request),
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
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

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId') || '';
    if (!userId) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const db = await ensureDbReady();
    await db.query(`DELETE FROM event_admins WHERE event_id = $1 AND user_id = $2`, [
      event.id,
      userId,
    ]);

    await logAdminAction({
      eventId: event.id,
      actorUserId: owner.id,
      action: 'event_admin_removed',
      targetType: 'user',
      targetId: userId,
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
