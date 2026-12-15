import { NextResponse } from 'next/server';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp } from '@/lib/audit';
import { issueReplacementInvitation } from '@/lib/services/invitations';

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string; participantId: string }> }
) {
  try {
    const { eventId: idOrSlug, participantId } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);

    const { rawToken } = await issueReplacementInvitation(
      eventId,
      participantId,
      user,
      extractRequestIp(request)
    );

    return NextResponse.json({
      invitePath: `/reveal/${rawToken}`,
    });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    if (err instanceof Error) {
      if (err.message === 'LOCKED_AFTER_REVEAL' || err.message === 'NO_ACTIVE_DRAW') {
        return NextResponse.json({ error: err.message }, { status: 409 });
      }
      if (err.message === 'PARTICIPANT_NOT_IN_DRAW') {
        return NextResponse.json({ error: err.message }, { status: 404 });
      }
    }
    console.error('Replace invitation error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
