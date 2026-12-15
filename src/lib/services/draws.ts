import { ensureDbReady } from '../db/init';
import { encryptToken, generateSecureToken, sha256Hex } from '../crypto';
import { DrawError, generateValidDraw, type DrawRestrictionPair } from '../draw-engine';
import { logAdminAction } from '../audit';
import type { AuthUser } from '../auth';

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
