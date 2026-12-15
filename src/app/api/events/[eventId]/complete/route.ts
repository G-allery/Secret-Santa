import { NextResponse } from 'next/server';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp } from '@/lib/audit';
import { markEventCompleted } from '@/lib/services/events';

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const event = await markEventCompleted(eventId, user, extractRequestIp(request));
    return NextResponse.json({ event });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
