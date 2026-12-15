import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { resolveEventRow } from '@/lib/auth';
import { generateSecureToken } from '@/lib/crypto';
import { extractRequestIp } from '@/lib/audit';
import { computeServerDeviceSignature } from '@/lib/device-signature';
import { isDeviceAlreadyRegistered, registerEventParticipant } from '@/lib/services/participants';
import type { EventRecord } from '@/lib/services/events';

/**
 * Public event summary for registration page — NEVER exposes participant lists or assignments.
 * Also reports whether this device has already registered for this event.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const { eventId: idOrSlug } = await context.params;
  const event = await resolveEventRow<EventRecord>(idOrSlug);
  if (!event) {
    return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
  }

  const cookieStore = await cookies();
  const regCookieName = `ss_reg_${event.id}`;
  const existingFingerprint = cookieStore.get(regCookieName)?.value || null;

  const { searchParams } = new URL(request.url);
  const screen = searchParams.get('screen') || undefined;
  const timezone = searchParams.get('tz') || undefined;
  const deviceSignature = computeServerDeviceSignature(event.id, request, { screen, timezone });

  const alreadyRegisteredDevice = await isDeviceAlreadyRegistered(
    event.id,
    existingFingerprint,
    deviceSignature
  );

  return NextResponse.json({
    already_registered_device: alreadyRegisteredDevice,
    event: {
      id: event.id,
      slug: event.slug,
      name: event.name,
      description: event.description,
      exchange_at: event.exchange_at,
      timezone: event.timezone,
      gift_budget: event.gift_budget,
      currency: event.currency,
      image_url: event.image_url,
      registration_open:
        event.registration_open &&
        event.status !== 'drawn' &&
        event.status !== 'revealed' &&
        event.status !== 'completed',
      status: event.status,
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const event = await resolveEventRow<EventRecord>(idOrSlug);
    if (!event) {
      return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
    const clarificationNote =
      typeof body.clarificationNote === 'string' ? body.clarificationNote.trim() : null;
    const confirmDuplicate = Boolean(body.confirmDuplicate);

    if (!firstName || !lastName) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const cookieStore = await cookies();
    const regCookieName = `ss_reg_${event.id}`;
    const existingFingerprint = cookieStore.get(regCookieName)?.value || null;
    const nextFingerprint = existingFingerprint || generateSecureToken(16);

    const deviceTraits =
      body.deviceTraits && typeof body.deviceTraits === 'object'
        ? {
            screen:
              typeof body.deviceTraits.screen === 'string' ? body.deviceTraits.screen : undefined,
            timezone:
              typeof body.deviceTraits.timezone === 'string'
                ? body.deviceTraits.timezone
                : undefined,
          }
        : undefined;

    const deviceSignature = computeServerDeviceSignature(event.id, request, deviceTraits);

    const result = await registerEventParticipant({
      eventId: event.id,
      firstName,
      lastName,
      clarificationNote,
      confirmDuplicate,
      clientFingerprint: existingFingerprint,
      deviceSignature,
      source: 'self_registered',
      ipAddress: extractRequestIp(request),
    });

    if (result.status === 'registration_closed') {
      return NextResponse.json({ error: 'REGISTRATION_CLOSED' }, { status: 403 });
    }
    if (result.status === 'already_registered_device') {
      return NextResponse.json({ error: 'ALREADY_REGISTERED_DEVICE' }, { status: 409 });
    }
    if (result.status === 'duplicate_needs_clarification') {
      return NextResponse.json(
        {
          error: 'DUPLICATE_NAME',
          existingDisplayName: result.existingDisplayName,
        },
        { status: 409 }
      );
    }

    const res = NextResponse.json(
      {
        participant: {
          id: result.participant.id,
          display_name: result.participant.display_name,
          registered_at: result.participant.registered_at,
        },
      },
      { status: 201 }
    );
    res.cookies.set(regCookieName, nextFingerprint, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 60,
    });
    return res;
  } catch (err) {
    console.error('POST /api/events/[eventId]/register error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
