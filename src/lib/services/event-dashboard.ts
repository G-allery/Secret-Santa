import { ensureDbReady } from '../db/init';
import { decryptToken } from '../crypto';
import { processDueReveals } from '../reveal-scheduler';
import type { EventRecord } from './events';
import {
  ensureGuessingTokensForEvent,
  getEventGuessingStatsAndResults,
  type EventGuessingStats,
} from './guesses';

export interface EventDashboardPayload {
  event: EventRecord;
  activeDraw: {
    id: string;
    draw_number: number;
    status: string;
    created_at: string;
    restrictions_snapshot?: Record<string, unknown>;
  } | null;
  participants: Array<{
    id: string;
    first_name: string;
    last_name: string;
    display_name: string;
    clarification_note: string | null;
    duplicate_flagged: boolean;
    source: string;
    registered_at: string;
    invitationStatus: 'none' | 'pending' | 'redeemed' | 'revoked';
    redeemedAt: string | null;
    invitePath: string | null;
    guessPath: string | null;
    hasGuessed: boolean;
  }>;
  admins: Array<{
    id: string;
    user_id: string;
    name: string;
    email: string;
    created_at: string;
  }>;
  drawHistory: Array<{
    id: string;
    draw_number: number;
    status: string;
    created_at: string;
    retired_at: string | null;
  }>;
  revealJob: {
    status: string;
    scheduled_for: string;
    attempts: number;
    last_error: string | null;
    executed_at: string | null;
  } | null;
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string | null;
    metadata: Record<string, unknown>;
    created_at: string;
    actor_name: string | null;
  }>;
  history: Array<{
    id: string;
    snapshot: Record<string, unknown>;
    recorded_at: string;
  }>;
  guessingStats: EventGuessingStats;
}

export async function buildEventDashboardPayload(
  eventId: string
): Promise<EventDashboardPayload | null> {
  await processDueReveals(eventId);
  const db = await ensureDbReady();

  const eventRes = await db.query<EventRecord>(`SELECT * FROM events WHERE id = $1 LIMIT 1`, [
    eventId,
  ]);
  const event = eventRes.rows[0];
  if (!event) return null;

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

  if (activeDraw) {
    await ensureGuessingTokensForEvent(eventId);
  }

  // Participants + active invitation status + guessing link & status (NEVER leaks assignments or guesses before reveal!)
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
    guess_encrypted_token: string | null;
    has_guessed: boolean;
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
       it.revoked_at,
       gt.encrypted_token AS guess_encrypted_token,
       EXISTS (
         SELECT 1 FROM participant_guesses pg
         WHERE pg.event_id = ep.event_id AND pg.guesser_participant_id = ep.id
       ) AS has_guessed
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
     LEFT JOIN guessing_tokens gt
       ON gt.event_id = ep.event_id AND gt.event_participant_id = ep.id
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

    let guessPath: string | null = null;
    if (activeDraw && p.guess_encrypted_token) {
      const rawGuess = decryptToken(p.guess_encrypted_token);
      if (rawGuess) guessPath = `/guess/${rawGuess}`;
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
      guessPath,
      hasGuessed: Boolean(p.has_guessed),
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
  }>(
    `SELECT status, scheduled_for, attempts, last_error, executed_at FROM reveal_jobs WHERE event_id = $1 LIMIT 1`,
    [eventId]
  );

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

  const isOfficiallyRevealed =
    (event.status === 'revealed' || event.status === 'completed') && event.revealed_at !== null;
  const guessingStats = await getEventGuessingStatsAndResults(eventId, isOfficiallyRevealed);

  return {
    event,
    activeDraw,
    participants,
    admins: adminsRes.rows,
    drawHistory: drawHistoryRes.rows,
    revealJob: revealJobRes.rows[0] ?? null,
    auditLogs: auditLogsRes.rows,
    history: historyRes.rows,
    guessingStats,
  };
}
