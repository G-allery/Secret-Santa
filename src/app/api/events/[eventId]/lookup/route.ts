import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp, logAdminAction } from '@/lib/audit';
import { verifyLookupPasswordWithRateLimit } from '@/lib/lookup-auth';

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));

    const participantId = typeof body.participantId === 'string' ? body.participantId : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!participantId || !password) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const ip = extractRequestIp(request);
    const check = await verifyLookupPasswordWithRateLimit({
      userId: user.id,
      eventId,
      password,
      ipAddress: ip,
      targetType: 'event_participant',
      targetId: participantId,
      rateLimitScope: 'lookup',
      auditPrefix: 'admin_assignment_lookup',
    });

    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, retryAfterSeconds: check.retryAfterSeconds },
        { status: check.status }
      );
    }

    const db = await ensureDbReady();
    const assignmentRes = await db.query<{
      giver_name: string;
      recipient_name: string;
      draw_number: number;
    }>(
      `SELECT
         g.display_name AS giver_name,
         r.display_name AS recipient_name,
         dr.draw_number
       FROM assignments a
       JOIN draw_runs dr ON dr.id = a.draw_run_id
       JOIN event_participants g ON g.id = a.giver_participant_id
       JOIN event_participants r ON r.id = a.recipient_participant_id
       WHERE a.event_id = $1
         AND dr.status = 'active'
         AND a.giver_participant_id = $2
       LIMIT 1`,
      [eventId, participantId]
    );

    const row = assignmentRes.rows[0];
    if (!row) {
      return NextResponse.json({ error: 'NO_ACTIVE_ASSIGNMENT' }, { status: 404 });
    }

    await logAdminAction({
      eventId,
      actorUserId: user.id,
      action: 'admin_assignment_lookup_success',
      targetType: 'event_participant',
      targetId: participantId,
      metadata: { drawNumber: row.draw_number, giverName: row.giver_name },
      ipAddress: ip,
    });

    return NextResponse.json({
      giverName: row.giver_name,
      recipientName: row.recipient_name,
      drawNumber: row.draw_number,
    });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    console.error('Lookup error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
