import { NextResponse } from 'next/server';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp } from '@/lib/audit';
import { addParticipantAfterDraw, DrawServiceError } from '@/lib/services/draws';

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));

    const switchParticipantId =
      typeof body.switchParticipantId === 'string' ? body.switchParticipantId.trim() : '';
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
    const clarificationNote =
      typeof body.clarificationNote === 'string' ? body.clarificationNote.trim() || null : null;

    if (!switchParticipantId || !firstName || !lastName) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const result = await addParticipantAfterDraw({
      eventId,
      switchParticipantId,
      firstName,
      lastName,
      clarificationNote,
      actorUser: user,
      ipAddress: extractRequestIp(request),
    });

    return NextResponse.json({ result }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    if (err instanceof DrawServiceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    }
    console.error('POST /api/events/[eventId]/add-after-draw error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
