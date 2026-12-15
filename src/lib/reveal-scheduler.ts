import { ensureDbReady } from './db/init';
import { logAdminAction } from './audit';
import type { DbClient } from './db';

export interface RevealRunSummary {
  checked: number;
  published: string[];
  failed: Array<{ eventId: string; error: string }>;
}

async function publishEventRevealInTx(
  tx: DbClient,
  eventId: string,
  options: {
    actorUserId: string | null;
    auditAction: string;
    ipAddress?: string | null;
    historyType: string;
  }
): Promise<boolean> {
  const eventRes = await tx.query<{
    id: string;
    name: string;
    status: string;
    exchange_at: string;
    reveal_at: string;
    timezone: string;
    revealed_at: string | null;
  }>(
    `SELECT id, name, status, exchange_at, reveal_at, timezone, revealed_at
     FROM events WHERE id = $1 FOR UPDATE`,
    [eventId]
  );

  const ev = eventRes.rows[0];
  if (!ev) return false;

  const activeDraw = await tx.query<{ id: string; draw_number: number }>(
    `SELECT id, draw_number FROM draw_runs WHERE event_id = $1 AND status = 'active' LIMIT 1`,
    [ev.id]
  );

  let pairs: Array<{ giver: string; recipient: string }> = [];
  if (activeDraw.rows[0]) {
    const pairsRes = await tx.query<{ giver: string; recipient: string }>(
      `SELECT g.display_name AS giver, r.display_name AS recipient
       FROM assignments a
       JOIN event_participants g ON g.id = a.giver_participant_id
       JOIN event_participants r ON r.id = a.recipient_participant_id
       WHERE a.event_id = $1 AND a.draw_run_id = $2
       ORDER BY g.display_name ASC`,
      [ev.id, activeDraw.rows[0].id]
    );
    pairs = pairsRes.rows;
  }

  const nextStatus = ev.status === 'completed' ? 'completed' : 'revealed';
  await tx.query(
    `UPDATE events
     SET status = $2,
         registration_open = FALSE,
         revealed_at = COALESCE(revealed_at, NOW()),
         updated_at = NOW()
     WHERE id = $1`,
    [ev.id, nextStatus]
  );

  await tx.query(
    `INSERT INTO event_history (event_id, snapshot)
     VALUES ($1, $2::jsonb)`,
    [
      ev.id,
      JSON.stringify({
        type: options.historyType,
        eventName: ev.name,
        exchangeAt: ev.exchange_at,
        revealAt: ev.reveal_at,
        timezone: ev.timezone,
        drawNumber: activeDraw.rows[0]?.draw_number ?? null,
        assignments: pairs,
      }),
    ]
  );

  await logAdminAction(
    {
      eventId: ev.id,
      actorUserId: options.actorUserId,
      action: options.auditAction,
      targetType: 'event',
      targetId: ev.id,
      metadata: {
        assignmentCount: pairs.length,
        drawNumber: activeDraw.rows[0]?.draw_number ?? null,
      },
      ipAddress: options.ipAddress ?? null,
    },
    tx
  );

  await tx.query(
    `INSERT INTO reveal_jobs (event_id, scheduled_for, status, executed_at, last_error, updated_at)
     VALUES ($1, NOW(), 'published', NOW(), NULL, NOW())
     ON CONFLICT (event_id) DO UPDATE
     SET status = 'published',
         executed_at = NOW(),
         last_error = NULL,
         updated_at = NOW()`,
    [ev.id]
  );

  return true;
}

/**
 * Forces an early public reveal by an authorized admin after SECRET SANTA password verification.
 */
export async function forcePublishEventReveal(
  eventId: string,
  actorUserId: string,
  ipAddress?: string
): Promise<boolean> {
  const db = await ensureDbReady();
  return db.transaction((tx) =>
    publishEventRevealInTx(tx, eventId, {
      actorUserId,
      auditAction: 'admin_early_reveal_forced',
      ipAddress,
      historyType: 'early_reveal_forced',
    })
  );
}

/**
 * Idempotent, retry-safe processor for due event reveals.
 */
export async function processDueReveals(specificEventId?: string): Promise<RevealRunSummary> {
  const db = await ensureDbReady();
  const summary: RevealRunSummary = {
    checked: 0,
    published: [],
    failed: [],
  };

  const dueJobs = await db.query<{ id: string; event_id: string }>(
    specificEventId
      ? `SELECT id, event_id FROM reveal_jobs
         WHERE event_id = $1
           AND (
             (status = 'pending' AND scheduled_for <= NOW())
             OR (status = 'failed' AND attempts < max_attempts AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
           )`
      : `SELECT id, event_id FROM reveal_jobs
         WHERE (
             (status = 'pending' AND scheduled_for <= NOW())
             OR (status = 'failed' AND attempts < max_attempts AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
           )
         ORDER BY scheduled_for ASC
         LIMIT 50`,
    specificEventId ? [specificEventId] : []
  );

  summary.checked = dueJobs.rows.length;

  for (const job of dueJobs.rows) {
    try {
      const didPublish = await db.transaction(async (tx) => {
        const locked = await tx.query<{ id: string; event_id: string }>(
          `UPDATE reveal_jobs
           SET status = 'processing', attempts = attempts + 1, updated_at = NOW()
           WHERE id = $1 AND status IN ('pending', 'failed')
           RETURNING id, event_id`,
          [job.id]
        );
        if (locked.rows.length === 0) {
          return false;
        }

        const published = await publishEventRevealInTx(tx, job.event_id, {
          actorUserId: null,
          auditAction: 'automatic_reveal_published',
          historyType: 'public_reveal_published',
        });

        if (!published) {
          await tx.query(
            `UPDATE reveal_jobs SET status = 'published', executed_at = NOW(), updated_at = NOW() WHERE id = $1`,
            [job.id]
          );
          return false;
        }
        return true;
      });

      if (didPublish) {
        summary.published.push(job.event_id);
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      summary.failed.push({ eventId: job.event_id, error: errorMsg });
      await db.query(
        `UPDATE reveal_jobs
         SET status = 'failed',
             last_error = $2,
             next_retry_at = NOW() + INTERVAL '1 minute',
             updated_at = NOW()
         WHERE id = $1`,
        [job.id, errorMsg]
      );
    }
  }

  return summary;
}
