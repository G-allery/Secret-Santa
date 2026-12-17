import { ensureDbReady } from '../db/init';
import { encryptToken, generateSecureToken, sha256Hex } from '../crypto';
import { DrawError, generateValidDraw, type DrawRestrictionPair } from '../draw-engine';
import { logAdminAction } from '../audit';
import type { AuthUser } from '../auth';
import { normalizeFullName } from './participants';
import {
  ensureGuessingTokenForParticipant,
  ensureGuessingTokensForEvent,
} from './guesses';

export interface DrawExecutionResult {
  drawRunId: string;
  drawNumber: number;
  participantCount: number;
  mode: 'initial' | 'redraw';
}

export class DrawServiceError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function executeEventDraw(
  eventId: string,
  actorUser: AuthUser,
  mode: 'initial' | 'redraw',
  ipAddress?: string
): Promise<DrawExecutionResult> {
  const db = await ensureDbReady();

  return db.transaction(async (tx) => {
    const evRes = await tx.query<{
      id: string;
      status: string;
      prevent_mutual_exchanges: boolean;
      excluded_pairs: DrawRestrictionPair[];
    }>(
      `SELECT id, status, prevent_mutual_exchanges, excluded_pairs
       FROM events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const ev = evRes.rows[0];
    if (!ev) {
      throw new DrawServiceError(404, 'EVENT_NOT_FOUND', 'Event not found');
    }
    if (ev.status === 'revealed' || ev.status === 'completed') {
      throw new DrawServiceError(
        409,
        'DRAW_LOCKED_AFTER_REVEAL',
        'Draw and redraw are disabled after public reveal or event completion'
      );
    }

    const activeDrawRes = await tx.query<{ id: string; draw_number: number }>(
      `SELECT id, draw_number FROM draw_runs WHERE event_id = $1 AND status = 'active' LIMIT 1`,
      [eventId]
    );
    const existingActive = activeDrawRes.rows[0];

    if (mode === 'initial' && existingActive) {
      throw new DrawServiceError(
        409,
        'DRAW_ALREADY_EXISTS',
        'An active draw already exists; use Redraw instead'
      );
    }

    const participantsRes = await tx.query<{ id: string }>(
      `SELECT id FROM event_participants WHERE event_id = $1 ORDER BY registered_at ASC`,
      [eventId]
    );
    const participantIds = participantsRes.rows.map((r) => r.id);

    let pairs;
    try {
      pairs = generateValidDraw({
        participantIds,
        preventMutualExchanges: ev.prevent_mutual_exchanges,
        excludedPairs: Array.isArray(ev.excluded_pairs) ? ev.excluded_pairs : [],
      });
    } catch (err) {
      if (err instanceof DrawError) {
        throw new DrawServiceError(400, err.code, err.message);
      }
      throw err;
    }

    // Retire previous active draw & revoke all previous invitation tokens
    if (existingActive) {
      await tx.query(
        `UPDATE draw_runs SET status = 'retired', retired_at = NOW() WHERE id = $1`,
        [existingActive.id]
      );
      await tx.query(
        `UPDATE invitation_tokens
         SET revoked_at = COALESCE(revoked_at, NOW()),
             encrypted_token = NULL
         WHERE event_id = $1 AND draw_run_id = $2`,
        [eventId, existingActive.id]
      );
      await tx.query(`DELETE FROM participant_guesses WHERE event_id = $1`, [eventId]);
    }

    const maxRunRes = await tx.query<{ max_num: number | null }>(
      `SELECT MAX(draw_number) AS max_num FROM draw_runs WHERE event_id = $1`,
      [eventId]
    );
    const nextDrawNumber = (maxRunRes.rows[0]?.max_num ?? 0) + 1;

    const newRunRes = await tx.query<{ id: string }>(
      `INSERT INTO draw_runs (event_id, draw_number, status, restrictions_snapshot, created_by)
       VALUES ($1, $2, 'active', $3::jsonb, $4)
       RETURNING id`,
      [
        eventId,
        nextDrawNumber,
        JSON.stringify({
          preventMutualExchanges: ev.prevent_mutual_exchanges,
          excludedPairs: ev.excluded_pairs ?? [],
        }),
        actorUser.id,
      ]
    );
    const drawRunId = newRunRes.rows[0].id;

    for (const pair of pairs) {
      await tx.query(
        `INSERT INTO assignments (event_id, draw_run_id, giver_participant_id, recipient_participant_id)
         VALUES ($1, $2, $3, $4)`,
        [eventId, drawRunId, pair.giverId, pair.recipientId]
      );

      const rawToken = generateSecureToken(32);
      const tokenHash = sha256Hex(rawToken);
      const encryptedToken = encryptToken(rawToken);

      await tx.query(
        `INSERT INTO invitation_tokens (event_id, draw_run_id, event_participant_id, token_hash, encrypted_token)
         VALUES ($1, $2, $3, $4, $5)`,
        [eventId, drawRunId, pair.giverId, tokenHash, encryptedToken]
      );
    }

    await ensureGuessingTokensForEvent(eventId, tx);

    // Automatically close registration and transition event to drawn
    await tx.query(
      `UPDATE events
       SET registration_open = FALSE,
           status = 'drawn',
           updated_at = NOW()
       WHERE id = $1`,
      [eventId]
    );

    await logAdminAction(
      {
        eventId,
        actorUserId: actorUser.id,
        action: mode === 'redraw' ? 'draw_regenerated' : 'draw_generated',
        targetType: 'draw_run',
        targetId: drawRunId,
        metadata: {
          drawNumber: nextDrawNumber,
          participantCount: participantIds.length,
          previousDrawId: existingActive?.id ?? null,
        },
        ipAddress,
      },
      tx
    );

    return {
      drawRunId,
      drawNumber: nextDrawNumber,
      participantCount: participantIds.length,
      mode,
    };
  });
}

export interface AddParticipantAfterDrawInput {
  eventId: string;
  switchParticipantId: string;
  firstName: string;
  lastName: string;
  clarificationNote?: string | null;
  actorUser: AuthUser;
  ipAddress?: string;
}

export interface AddParticipantAfterDrawResult {
  drawRunId: string;
  drawNumber: number;
  participantCount: number;
  newParticipant: {
    id: string;
    displayName: string;
    invitePath: string;
  };
  switchedParticipant: {
    id: string;
    displayName: string;
    invitePath: string;
  };
  notifications: Array<{
    participantId: string;
    displayName: string;
    type: 'assignment_changed' | 'assignment_ready';
    invitePath: string;
  }>;
}

/**
 * Adds a brand-new participant C after a draw has been completed by splicing
 * into a single existing participant A's assignment (A -> B becomes A -> C and C -> B).
 * Strictly transactional, preserves all other assignments, and never exposes recipients.
 */
export async function addParticipantAfterDraw(
  input: AddParticipantAfterDrawInput
): Promise<AddParticipantAfterDrawResult> {
  const first = input.firstName.trim().replace(/\s+/g, ' ');
  const last = input.lastName.trim().replace(/\s+/g, ' ');
  const note = input.clarificationNote?.trim() || null;

  if (!first || !last || !input.switchParticipantId) {
    throw new DrawServiceError(400, 'VALIDATION_ERROR', 'First name, last name, and switch participant are required');
  }

  const displayName = note ? `${first} ${last} (${note})` : `${first} ${last}`;
  const normalized = normalizeFullName(first, last);
  const db = await ensureDbReady();

  return db.transaction(async (tx) => {
    const evRes = await tx.query<{ id: string; status: string }>(
      `SELECT id, status FROM events WHERE id = $1 FOR UPDATE`,
      [input.eventId]
    );
    const ev = evRes.rows[0];
    if (!ev) {
      throw new DrawServiceError(404, 'EVENT_NOT_FOUND', 'Event not found');
    }
    if (ev.status === 'revealed' || ev.status === 'completed') {
      throw new DrawServiceError(
        409,
        'DRAW_LOCKED_AFTER_REVEAL',
        'Cannot modify draw after public reveal or event completion'
      );
    }

    const activeDrawRes = await tx.query<{ id: string; draw_number: number }>(
      `SELECT id, draw_number FROM draw_runs WHERE event_id = $1 AND status = 'active' LIMIT 1 FOR UPDATE`,
      [input.eventId]
    );
    const activeDraw = activeDrawRes.rows[0];
    if (!activeDraw) {
      throw new DrawServiceError(
        409,
        'NO_ACTIVE_DRAW',
        'Add Participant After Draw is only allowed after a draw has been completed'
      );
    }

    // Verify selected existing participant A belongs to THIS event
    const switchRes = await tx.query<{ id: string; display_name: string }>(
      `SELECT id, display_name FROM event_participants
       WHERE id = $1 AND event_id = $2
       FOR UPDATE`,
      [input.switchParticipantId, input.eventId]
    );
    const participantA = switchRes.rows[0];
    if (!participantA) {
      throw new DrawServiceError(
        404,
        'PARTICIPANT_NOT_FOUND',
        'Selected existing participant does not belong to this event'
      );
    }

    // Lock A's active assignment (A -> B)
    const assignmentARes = await tx.query<{ id: string; recipient_participant_id: string }>(
      `SELECT id, recipient_participant_id
       FROM assignments
       WHERE event_id = $1 AND draw_run_id = $2 AND giver_participant_id = $3
       FOR UPDATE`,
      [input.eventId, activeDraw.id, participantA.id]
    );
    const assignmentA = assignmentARes.rows[0];
    if (!assignmentA) {
      throw new DrawServiceError(
        409,
        'NO_ACTIVE_ASSIGNMENT',
        'Selected participant has no active assignment in this draw'
      );
    }

    // Ensure new participant C does not already exist in THIS event
    const existingDupRes = await tx.query<{ id: string; display_name: string; normalized_name: string }>(
      `SELECT id, display_name, normalized_name FROM event_participants
       WHERE event_id = $1 AND (normalized_name = $2 OR LOWER(display_name) = LOWER($3))`,
      [input.eventId, normalized, displayName]
    );
    if (existingDupRes.rows.length > 0) {
      const exactDisplayMatch = existingDupRes.rows.some(
        (r) => r.display_name.toLowerCase() === displayName.toLowerCase()
      );
      if (!note || exactDisplayMatch) {
        throw new DrawServiceError(
          409,
          'PARTICIPANT_ALREADY_EXISTS',
          'This participant already exists in this event'
        );
      }
    }

    // Create reusable participant profile & isolated event membership for C
    const profileRes = await tx.query<{ id: string }>(
      `INSERT INTO participants (first_name, last_name, full_name, normalized_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [first, last, `${first} ${last}`, normalized]
    );

    const insertedC = await tx.query<{ id: string; display_name: string }>(
      `INSERT INTO event_participants (
         event_id, participant_id, first_name, last_name, display_name,
         normalized_name, clarification_note, duplicate_flagged, source
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'admin_added')
       RETURNING id, display_name`,
      [
        input.eventId,
        profileRes.rows[0].id,
        first,
        last,
        displayName,
        normalized,
        note,
        existingDupRes.rows.length > 0,
      ]
    );
    const participantC = insertedC.rows[0];

    const recipientBId = assignmentA.recipient_participant_id;
    if (participantC.id === participantA.id || participantC.id === recipientBId) {
      throw new DrawServiceError(500, 'INVALID_SPLICE_STATE', 'Invalid participant assignment state');
    }

    // Splice atomically in order:
    // 1) Update A -> C (frees UNIQUE (draw_run_id, recipient_participant_id) for B)
    await tx.query(
      `UPDATE assignments SET recipient_participant_id = $1 WHERE id = $2`,
      [participantC.id, assignmentA.id]
    );

    // 2) Insert C -> B
    await tx.query(
      `INSERT INTO assignments (event_id, draw_run_id, giver_participant_id, recipient_participant_id)
       VALUES ($1, $2, $3, $4)`,
      [input.eventId, activeDraw.id, participantC.id, recipientBId]
    );

    // Revoke A's previous invitation token(s) in this draw & mint new tokens ONLY for A and C
    await tx.query(
      `UPDATE invitation_tokens
       SET revoked_at = COALESCE(revoked_at, NOW()),
           encrypted_token = NULL
       WHERE event_id = $1 AND draw_run_id = $2 AND event_participant_id = $3`,
      [input.eventId, activeDraw.id, participantA.id]
    );

    const rawTokenA = generateSecureToken(32);
    await tx.query(
      `INSERT INTO invitation_tokens (event_id, draw_run_id, event_participant_id, token_hash, encrypted_token)
       VALUES ($1, $2, $3, $4, $5)`,
      [input.eventId, activeDraw.id, participantA.id, sha256Hex(rawTokenA), encryptToken(rawTokenA)]
    );

    const rawTokenC = generateSecureToken(32);
    await tx.query(
      `INSERT INTO invitation_tokens (event_id, draw_run_id, event_participant_id, token_hash, encrypted_token)
       VALUES ($1, $2, $3, $4, $5)`,
      [input.eventId, activeDraw.id, participantC.id, sha256Hex(rawTokenC), encryptToken(rawTokenC)]
    );

    await ensureGuessingTokenForParticipant(input.eventId, participantC.id, tx);

    // Record targeted notifications ONLY for A and C (never containing recipient identities)
    await tx.query(
      `INSERT INTO participant_notifications (event_id, event_participant_id, type, message_ar, message_en)
       VALUES
         ($1, $2, 'assignment_changed', $4, $5),
         ($1, $3, 'assignment_ready', $6, $7)`,
      [
        input.eventId,
        participantA.id,
        participantC.id,
        'تم تحديث نتيجة السيكريت سانتا الخاصة بك لأن مشاركاً جديداً انضم للفعالية.',
        'Your Secret Santa assignment has changed because a new participant joined the event.',
        'دعوتك الخاصة بالسيكريت سانتا جاهزة الآن!',
        'Your Secret Santa assignment is ready!',
      ]
    );

    const countRes = await tx.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM event_participants WHERE event_id = $1`,
      [input.eventId]
    );

    // Audit log strictly WITHOUT recording any recipient identity
    await logAdminAction(
      {
        eventId: input.eventId,
        actorUserId: input.actorUser.id,
        action: 'participant_added_after_draw',
        targetType: 'event_participant',
        targetId: participantC.id,
        metadata: {
          drawNumber: activeDraw.draw_number,
          newParticipantName: participantC.display_name,
          switchedWithParticipantId: participantA.id,
          switchedWithParticipantName: participantA.display_name,
        },
        ipAddress: input.ipAddress,
      },
      tx
    );

    const invitePathA = `/reveal/${rawTokenA}`;
    const invitePathC = `/reveal/${rawTokenC}`;

    return {
      drawRunId: activeDraw.id,
      drawNumber: activeDraw.draw_number,
      participantCount: countRes.rows[0]?.cnt ?? 0,
      newParticipant: {
        id: participantC.id,
        displayName: participantC.display_name,
        invitePath: invitePathC,
      },
      switchedParticipant: {
        id: participantA.id,
        displayName: participantA.display_name,
        invitePath: invitePathA,
      },
      notifications: [
        {
          participantId: participantA.id,
          displayName: participantA.display_name,
          type: 'assignment_changed',
          invitePath: invitePathA,
        },
        {
          participantId: participantC.id,
          displayName: participantC.display_name,
          type: 'assignment_ready',
          invitePath: invitePathC,
        },
      ],
    };
  });
}
