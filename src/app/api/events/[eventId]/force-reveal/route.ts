import { NextResponse } from 'next/server';
import { HttpAuthError, requireEventAccess } from '@/lib/auth';
import { extractRequestIp } from '@/lib/audit';
import { verifyLookupPasswordWithRateLimit } from '@/lib/lookup-auth';
import { forcePublishEventReveal } from '@/lib/reveal-scheduler';

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));
    const password = typeof body.password === 'string' ? body.password : '';

    if (!password) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const ip = extractRequestIp(request);
    const check = await verifyLookupPasswordWithRateLimit({
      userId: user.id,
      eventId,
      password,
      ipAddress: ip,
      targetType: 'event',
      targetId: eventId,
      rateLimitScope: 'lookup',
      auditPrefix: 'admin_early_reveal',
    });

    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, retryAfterSeconds: check.retryAfterSeconds },
        { status: check.status }
      );
    }

    const published = await forcePublishEventReveal(eventId, user.id, ip);
    if (!published) {
      return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, revealed: true });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    console.error('Force reveal error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
