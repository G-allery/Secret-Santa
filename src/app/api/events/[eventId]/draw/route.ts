import { NextResponse } from 'next/server';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp } from '@/lib/audit';
import { DrawServiceError, executeEventDraw } from '@/lib/services/draws';

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));
    const mode = body.mode === 'redraw' ? 'redraw' : 'initial';

    const result = await executeEventDraw(
      eventId,
      user,
      mode,
      extractRequestIp(request)
    );
    return NextResponse.json({ draw: result });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    if (err instanceof DrawServiceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    }
    console.error('POST /api/events/[eventId]/draw error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
