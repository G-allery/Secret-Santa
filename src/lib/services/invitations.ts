import { ensureDbReady } from '../db/init';
import {
  encryptToken,
  generateSecureToken,
  sha256Hex,
  signPayload,
  verifySignedPayload,
} from '../crypto';
import { logAdminAction } from '../audit';
import type { AuthUser } from '../auth';

export function getParticipantSessionCookieName(eventId: string): string {
  return `ss_match_${eventId}`;
}

export interface BoundMatchSession {
  eventId: string;
  drawRunId: string;
  participantId: string;
  sessionToken: string;
  exp: number;
}

export type InvitationViewState =
  | { state: 'invalid_or_revoked' }
  | { state: 'already_redeemed'; eventName: string }
  | {
      state: 'ready';
      event: {
        id: string;
        name: string;
        description: string | null;
        exchangeAt: string;
        revealAt: string;
        timezone: string;
        giftBudget: string | null;
        currency: string;
      };
      participant: {
        id: string;
        displayName: string;
      };
    }
  | {
      state: 'redeemed_same_session';
      event: {
        id: string;
        name: string;
        description: string | null;
        exchangeAt: string;
        revealAt: string;
        timezone: string;
        giftBudget: string | null;
        currency: string;
      };
      participant: {
        id: string;
        displayName: string;
      };
      recipient: {
        displayName: string;
      };
    };

export async function getInvitationStateByToken(
  rawToken: string,
  readCookieFn: (cookieName: string) => string | undefined
): Promise<InvitationViewState> {
  const db = await ensureDbReady();
  const tokenHash = sha256Hex(rawToken);

  const res = await db.query<{
    id: string;
    event_id: string;
    draw_run_id: string;
    event_participant_id: string;
    session_token_hash: string | null;
    redeemed_at: string | null;
    revoked_at: string | null;
    draw_status: string;
    event_name: string;
    event_description: string | null;
    exchange_at: string;
    reveal_at: string;
    timezone: string;
    gift_budget: string | null;
    currency: string;
    participant_name: string;
  }>(
    `SELECT
       it.id,
       it.event_id,
       it.draw_run_id,
       it.event_participant_id,
       it.session_token_hash,
       it.redeemed_at,
       it.revoked_at,
       dr.status AS draw_status,
       e.name AS event_name,
       e.description AS event_description,
       e.exchange_at,
       e.reveal_at,
       e.timezone,
       e.gift_budget,
       e.currency,
       ep.display_name AS participant_name
     FROM invitation_tokens it
     JOIN draw_runs dr ON dr.id = it.draw_run_id
     JOIN events e ON e.id = it.event_id
     JOIN event_participants ep ON ep.id = it.event_participant_id
     WHERE it.token_hash = $1
     LIMIT 1`,
    [tokenHash]
  );

  const row = res.rows[0];
  if (!row || row.revoked_at !== null || row.draw_status !== 'active') {
    return { state: 'invalid_or_revoked' };
  }

  const eventSummary = {
    id: row.event_id,
    name: row.event_name,
    description: row.event_description,
    exchangeAt: row.exchange_at,
    revealAt: row.reveal_at,
    timezone: row.timezone,
    giftBudget: row.gift_budget,
    currency: row.currency,
  };

  if (row.redeemed_at !== null) {
    const cookieVal = readCookieFn(getParticipantSessionCookieName(row.event_id));
    const parsed = verifySignedPayload<BoundMatchSession>(cookieVal);
    if (
      parsed &&
      parsed.eventId === row.event_id &&
      parsed.drawRunId === row.draw_run_id &&
      parsed.participantId === row.event_participant_id &&
      row.session_token_hash &&
      sha256Hex(parsed.sessionToken) === row.session_token_hash
    ) {
      const matchRes = await db.query<{ recipient_name: string }>(
        `SELECT r.display_name AS recipient_name
         FROM assignments a
         JOIN event_participants r ON r.id = a.recipient_participant_id
         WHERE a.draw_run_id = $1 AND a.giver_participant_id = $2
         LIMIT 1`,
        [row.draw_run_id, row.event_participant_id]
      );
      if (matchRes.rows[0]) {
        return {
          state: 'redeemed_same_session',
          event: eventSummary,
          participant: { id: row.event_participant_id, displayName: row.participant_name },
          recipient: { displayName: matchRes.rows[0].recipient_name },
        };
      }
    }
    return { state: 'already_redeemed', eventName: row.event_name };
  }

  return {
    state: 'ready',
    event: eventSummary,
    participant: {
      id: row.event_participant_id,
      displayName: row.participant_name,
    },
  };
}

export type RedeemInvitationResult =
  | { status: 'invalid_or_revoked' }
  | { status: 'already_redeemed' }
  | {
      status: 'redeemed';
      eventId: string;
      cookieName: string;
      cookieValue: string;
      recipientName: string;
      participantName: string;
      eventName: string;
    };

export async function redeemInvitationByToken(rawToken: string): Promise<RedeemInvitationResult> {
  const db = await ensureDbReady();
  const tokenHash = sha256Hex(rawToken);

  return db.transaction(async (tx) => {
    const tokenRes = await tx.query<{
      id: string;
      event_id: string;
      draw_run_id: string;
      event_participant_id: string;
      redeemed_at: string | null;
      revoked_at: string | null;
      draw_status: string;
      event_name: string;
      participant_name: string;
    }>(
      `SELECT
         it.id,
         it.event_id,
         it.draw_run_id,
         it.event_participant_id,
         it.redeemed_at,
         it.revoked_at,
         dr.status AS draw_status,
         e.name AS event_name,
         ep.display_name AS participant_name
       FROM invitation_tokens it
       JOIN draw_runs dr ON dr.id = it.draw_run_id
       JOIN events e ON e.id = it.event_id
       JOIN event_participants ep ON ep.id = it.event_participant_id
       WHERE it.token_hash = $1
       FOR UPDATE OF it`,
      [tokenHash]
    );

    const row = tokenRes.rows[0];
    if (!row || row.revoked_at !== null || row.draw_status !== 'active') {
      return { status: 'invalid_or_revoked' };
    }
    if (row.redeemed_at !== null) {
      return { status: 'already_redeemed' };
    }

    const sessionToken = generateSecureToken(32);
    const sessionTokenHash = sha256Hex(sessionToken);

    await tx.query(
      `UPDATE invitation_tokens
       SET redeemed_at = NOW(),
           session_token_hash = $2,
           encrypted_token = NULL
       WHERE id = $1`,
      [row.id, sessionTokenHash]
    );

    const matchRes = await tx.query<{ recipient_name: string }>(
      `SELECT r.display_name AS recipient_name
       FROM assignments a
       JOIN event_participants r ON r.id = a.recipient_participant_id
       WHERE a.draw_run_id = $1 AND a.giver_participant_id = $2
       LIMIT 1`,
      [row.draw_run_id, row.event_participant_id]
    );

    const recipientName = matchRes.rows[0]?.recipient_name;
    if (!recipientName) {
      throw new Error('ASSIGNMENT_MISSING');
    }

    const cookieValue = signPayload({
      eventId: row.event_id,
      drawRunId: row.draw_run_id,
      participantId: row.event_participant_id,
      sessionToken,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 60, // 60 days
    });

    return {
      status: 'redeemed',
      eventId: row.event_id,
      cookieName: getParticipantSessionCookieName(row.event_id),
      cookieValue,
      recipientName,
      participantName: row.participant_name,
      eventName: row.event_name,
    };
  });
}

export async function issueReplacementInvitation(
  eventId: string,
  participantId: string,
  actorUser: AuthUser,
  ipAddress?: string
): Promise<{ rawToken: string }> {
  const db = await ensureDbReady();

  return db.transaction(async (tx) => {
    const evRes = await tx.query<{ status: string }>(
      `SELECT status FROM events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const ev = evRes.rows[0];
    if (!ev) throw new Error('EVENT_NOT_FOUND');
    if (ev.status === 'revealed' || ev.status === 'completed') {
      throw new Error('LOCKED_AFTER_REVEAL');
    }

    const activeDraw = await tx.query<{ id: string }>(
      `SELECT id FROM draw_runs WHERE event_id = $1 AND status = 'active' LIMIT 1`,
      [eventId]
    );
    const drawRunId = activeDraw.rows[0]?.id;
    if (!drawRunId) {
      throw new Error('NO_ACTIVE_DRAW');
    }

    const assignmentCheck = await tx.query<{ id: string }>(
      `SELECT id FROM assignments
       WHERE event_id = $1 AND draw_run_id = $2 AND giver_participant_id = $3
       LIMIT 1`,
      [eventId, drawRunId, participantId]
    );
    if (assignmentCheck.rows.length === 0) {
      throw new Error('PARTICIPANT_NOT_IN_DRAW');
    }

    // Revoke all old tokens for this participant in the active draw
    await tx.query(
      `UPDATE invitation_tokens
       SET revoked_at = COALESCE(revoked_at, NOW()),
           encrypted_token = NULL
       WHERE event_id = $1 AND draw_run_id = $2 AND event_participant_id = $3`,
      [eventId, drawRunId, participantId]
    );

    const rawToken = generateSecureToken(32);
    await tx.query(
      `INSERT INTO invitation_tokens (event_id, draw_run_id, event_participant_id, token_hash, encrypted_token)
       VALUES ($1, $2, $3, $4, $5)`,
      [eventId, drawRunId, participantId, sha256Hex(rawToken), encryptToken(rawToken)]
    );

    await logAdminAction(
      {
        eventId,
        actorUserId: actorUser.id,
        action: 'replacement_invitation_issued',
        targetType: 'event_participant',
        targetId: participantId,
        metadata: { drawRunId },
        ipAddress,
      },
      tx
    );

    return { rawToken };
  });
}
