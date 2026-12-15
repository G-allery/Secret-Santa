import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp, logAdminAction } from '@/lib/audit';
import { normalizeFullName } from '@/lib/services/participants';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ eventId: string; participantId: string }> }
) {
  try {
    const { eventId: idOrSlug, participantId } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));

    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
    const clarificationNote =
      typeof body.clarificationNote === 'string' ? body.clarificationNote.trim() || null : null;

    if (!firstName || !lastName) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const displayName = clarificationNote
      ? `${firstName} ${lastName} (${clarificationNote})`
      : `${firstName} ${lastName}`;
    const normalized = normalizeFullName(firstName, lastName);

    const db = await ensureDbReady();
    const res = await db.query(
      `UPDATE event_participants
       SET first_name = $3,
           last_name = $4,
           display_name = $5,
           normalized_name = $6,
           clarification_note = $7,
           duplicate_flagged = COALESCE($8, duplicate_flagged),
           updated_at = NOW()
       WHERE id = $1 AND event_id = $2
       RETURNING *`,
      [
        participantId,
        eventId,
        firstName,
        lastName,
        displayName,
        normalized,
        clarificationNote,
        typeof body.duplicateFlagged === 'boolean' ? body.duplicateFlagged : null,
      ]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: 'PARTICIPANT_NOT_FOUND' }, { status: 404 });
    }

    await logAdminAction({
      eventId,
      actorUserId: user.id,
      action: 'participant_updated',
      targetType: 'event_participant',
      targetId: participantId,
      metadata: { displayName },
      ipAddress: extractRequestIp(request),
    });

    return NextResponse.json({ participant: res.rows[0] });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ eventId: string; participantId: string }> }
) {
  try {
    const { eventId: idOrSlug, participantId } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const db = await ensureDbReady();

    // Prevent removing a participant who is part of a revealed/completed event
    const evRes = await db.query<{ status: string }>(`SELECT status FROM events WHERE id = $1`, [
      eventId,
    ]);
    const status = evRes.rows[0]?.status;
    if (status === 'revealed' || status === 'completed') {
      return NextResponse.json({ error: 'LOCKED_AFTER_REVEAL' }, { status: 409 });
    }

    const delRes = await db.query<{ display_name: string }>(
      `DELETE FROM event_participants WHERE id = $1 AND event_id = $2 RETURNING display_name`,
      [participantId, eventId]
    );
    if (delRes.rows.length === 0) {
      return NextResponse.json({ error: 'PARTICIPANT_NOT_FOUND' }, { status: 404 });
    }

    await logAdminAction({
      eventId,
      actorUserId: user.id,
      action: 'participant_removed',
      targetType: 'event_participant',
      targetId: participantId,
      metadata: { displayName: delRes.rows[0].display_name },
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
