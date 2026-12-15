import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireEventAccess, requireGlobalOwner, resolveEventRow } from '@/lib/auth';
import { decryptToken } from '@/lib/crypto';
import { extractRequestIp, logAdminAction } from '@/lib/audit';
import { processDueReveals } from '@/lib/reveal-scheduler';
import { updateEvent, type EventRecord } from '@/lib/services/events';

export async function GET(
  _request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { eventId } = await requireEventAccess(idOrSlug);
    await processDueReveals(eventId);
    const db = await ensureDbReady();

    const eventRes = await db.query<EventRecord>(`SELECT * FROM events WHERE id = $1 LIMIT 1`, [
      eventId,
    ]);
    const event = eventRes.rows[0];
    if (!event) {
      return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
    }

    const activeDrawRes = await db.query<{
      id: string;
      draw_number: number;
      status: string;
      created_at: string;
      restrictions_snapshot: Record<string, unknown>;
    }>(
      `SELECT id, draw_number, status, created_at, restrictions_snapshot
       FROM draw_runs WHERE event_id = $1 AND status = 'active' LIMIT 1`,
      [eventId]
    );
    const activeDraw = activeDrawRes.rows[0] ?? null;

    // Participants + active invitation status (NO assignment recipient leakage!)
    const participantsRes = await db.query<{
      id: string;
      first_name: string;
      last_name: string;
      display_name: string;
      clarification_note: string | null;
      duplicate_flagged: boolean;
      source: string;
      registered_at: string;
      token_id: string | null;
      encrypted_token: string | null;
      redeemed_at: string | null;
      revoked_at: string | null;
    }>(
      `SELECT
         ep.id,
         ep.first_name,
         ep.last_name,
         ep.display_name,
         ep.clarification_note,
         ep.duplicate_flagged,
         ep.source,
         ep.registered_at,
         it.id AS token_id,
         it.encrypted_token,
         it.redeemed_at,
         it.revoked_at
       FROM event_participants ep
       LEFT JOIN LATERAL (
         SELECT id, encrypted_token, redeemed_at, revoked_at
         FROM invitation_tokens
         WHERE event_id = ep.event_id
           AND event_participant_id = ep.id
           AND draw_run_id = $2
         ORDER BY created_at DESC
         LIMIT 1
       ) it ON TRUE
       WHERE ep.event_id = $1
       ORDER BY ep.registered_at ASC`,
      [eventId, activeDraw?.id ?? null]
    );

    const participants = participantsRes.rows.map((p) => {
      let invitationStatus: 'none' | 'pending' | 'redeemed' | 'revoked' = 'none';
      let invitePath: string | null = null;
      if (p.token_id) {
        if (p.revoked_at) invitationStatus = 'revoked';
        else if (p.redeemed_at) invitationStatus = 'redeemed';
        else {
          invitationStatus = 'pending';
          if (p.encrypted_token) {
            const raw = decryptToken(p.encrypted_token);
            if (raw) invitePath = `/reveal/${raw}`;
          }
        }
      }
      return {
        id: p.id,
        first_name: p.first_name,
        last_name: p.last_name,
        display_name: p.display_name,
        clarification_note: p.clarification_note,
        duplicate_flagged: p.duplicate_flagged,
        source: p.source,
        registered_at: p.registered_at,
        invitationStatus,
        redeemedAt: p.redeemed_at,
        invitePath,
      };
    });

    const adminsRes = await db.query<{
      id: string;
      user_id: string;
      name: string;
      email: string;
      created_at: string;
    }>(
      `SELECT ea.id, ea.user_id, u.name, u.email, ea.created_at
       FROM event_admins ea
       JOIN users u ON u.id = ea.user_id
       WHERE ea.event_id = $1
       ORDER BY ea.created_at ASC`,
      [eventId]
    );

    const drawHistoryRes = await db.query<{
      id: string;
      draw_number: number;
      status: string;
      created_at: string;
      retired_at: string | null;
    }>(
      `SELECT id, draw_number, status, created_at, retired_at
       FROM draw_runs WHERE event_id = $1 ORDER BY draw_number DESC`,
      [eventId]
    );

    const revealJobRes = await db.query<{
      status: string;
      scheduled_for: string;
      attempts: number;
      last_error: string | null;
      executed_at: string | null;
    }>(`SELECT status, scheduled_for, attempts, last_error, executed_at FROM reveal_jobs WHERE event_id = $1 LIMIT 1`, [
      eventId,
    ]);

    const auditLogsRes = await db.query<{
      id: string;
      action: string;
      target_type: string | null;
      metadata: Record<string, unknown>;
      created_at: string;
      actor_name: string | null;
    }>(
      `SELECT l.id, l.action, l.target_type, l.metadata, l.created_at, u.name AS actor_name
       FROM admin_audit_logs l
       LEFT JOIN users u ON u.id = l.actor_user_id
       WHERE l.event_id = $1
       ORDER BY l.created_at DESC
       LIMIT 40`,
      [eventId]
    );

    const historyRes = await db.query<{
      id: string;
      snapshot: Record<string, unknown>;
      recorded_at: string;
    }>(
      `SELECT id, snapshot, recorded_at FROM event_history WHERE event_id = $1 ORDER BY recorded_at DESC`,
      [eventId]
    );

    return NextResponse.json({
      event,
      activeDraw,
      participants,
      admins: adminsRes.rows,
      drawHistory: drawHistoryRes.rows,
      revealJob: revealJobRes.rows[0] ?? null,
      auditLogs: auditLogsRes.rows,
      history: historyRes.rows,
    });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    console.error('GET /api/events/[eventId] error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId: idOrSlug } = await context.params;
    const { user, eventId } = await requireEventAccess(idOrSlug);
    const body = await request.json().catch(() => ({}));

    const giftBudget =
      body.giftBudget === undefined
        ? undefined
        : body.giftBudget === null || body.giftBudget === ''
          ? null
          : Number(body.giftBudget);

    if (giftBudget !== undefined && giftBudget !== null && (Number.isNaN(giftBudget) || giftBudget < 0)) {
      return NextResponse.json({ error: 'INVALID_BUDGET' }, { status: 400 });
    }

    const updated = await updateEvent(
      eventId,
      {
        name: typeof body.name === 'string' ? body.name : undefined,
        description: body.description !== undefined ? body.description : undefined,
        exchangeDate: typeof body.exchangeDate === 'string' ? body.exchangeDate : undefined,
        exchangeTime: typeof body.exchangeTime === 'string' ? body.exchangeTime : undefined,
        timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
        giftBudget,
        currency: typeof body.currency === 'string' ? body.currency : undefined,
        imageUrl: body.imageUrl !== undefined ? body.imageUrl : undefined,
        registrationOpen:
          typeof body.registrationOpen === 'boolean' ? body.registrationOpen : undefined,
        preventMutualExchanges:
          typeof body.preventMutualExchanges === 'boolean'
            ? body.preventMutualExchanges
            : undefined,
        excludedPairs: Array.isArray(body.excludedPairs) ? body.excludedPairs : undefined,
      },
      user,
      extractRequestIp(request)
    );

    return NextResponse.json({ event: updated });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    if (err instanceof Error && err.message === 'CANNOT_EDIT_DATE_AFTER_REVEAL') {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error('PATCH /api/events/[eventId] error:', err);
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

    const db = await ensureDbReady();
    await db.query(`DELETE FROM events WHERE id = $1`, [event.id]);
    await logAdminAction({
      actorUserId: owner.id,
      action: 'event_deleted',
      targetType: 'event',
      targetId: event.id,
      metadata: { slug: event.slug },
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
