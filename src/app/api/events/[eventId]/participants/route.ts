import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp } from '@/lib/audit';
import { registerEventParticipant } from '@/lib/services/participants';

export async function GET(
  _request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { eventId } = await requireEventAccess(idOrSlug);
    const db = await ensureDbReady();
    const res = await db.query(
      `SELECT id, first_name, last_name, display_name, clarification_note, duplicate_flagged, source, registered_at
       FROM event_participants WHERE event_id = $1 ORDER BY registered_at ASC`,
      [eventId]
    );
    return NextResponse.json({ participants: res.rows });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));

    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
    const clarificationNote =
      typeof body.clarificationNote === 'string' ? body.clarificationNote.trim() : null;

    if (!firstName || !lastName) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const result = await registerEventParticipant({
      eventId,
      firstName,
      lastName,
      clarificationNote,
      confirmDuplicate: true,
      source: 'admin_added',
      actorUserId: user.id,
      ipAddress: extractRequestIp(request),
    });

    if (result.status !== 'created') {
      return NextResponse.json({ error: result.status }, { status: 409 });
    }

    return NextResponse.json({ participant: result.participant }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
