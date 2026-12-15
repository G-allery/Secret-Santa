import crypto from 'node:crypto';
import { ensureDbReady } from '../db/init';
import { computeRevealAt, DEFAULT_TIMEZONE, isValidTimezone, zonedWallTimeToUtc } from '../timezone';
import { logAdminAction } from '../audit';
import { processDueReveals } from '../reveal-scheduler';
import type { AuthUser } from '../auth';

export interface EventRecord {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  exchange_at: string;
  reveal_at: string;
  timezone: string;
  gift_budget: string | null;
  currency: string;
  image_url: string | null;
  status: 'draft' | 'registration_open' | 'registration_closed' | 'drawn' | 'revealed' | 'completed';
  registration_open: boolean;
  prevent_mutual_exchanges: boolean;
  excluded_pairs: Array<{ giverId: string; recipientId: string; bidirectional?: boolean }>;
  registration_settings: Record<string, unknown>;
  revealed_at: string | null;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventSummary extends EventRecord {
  participant_count: number;
  active_draw_number: number | null;
  redeemed_count: number;
  admin_count: number;
}

function makeSlug(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = crypto.randomBytes(3).toString('hex');
  return ascii ? `${ascii}-${suffix}` : `event-${suffix}`;
}

export interface CreateEventInput {
  name: string;
  description?: string | null;
  exchangeDate: string; // YYYY-MM-DD
  exchangeTime: string; // HH:mm
  timezone?: string;
  giftBudget?: number | null;
  currency?: string;
  imageUrl?: string | null;
  registrationOpen?: boolean;
  preventMutualExchanges?: boolean;
  adminUserIds?: string[];
}

export async function createEvent(
  input: CreateEventInput,
  actorUser: AuthUser,
  ipAddress?: string
): Promise<EventRecord> {
  const db = await ensureDbReady();
  const tz = input.timezone && isValidTimezone(input.timezone) ? input.timezone : DEFAULT_TIMEZONE;
  const exchangeAt = zonedWallTimeToUtc(input.exchangeDate, input.exchangeTime, tz);
  const revealAt = computeRevealAt(exchangeAt);
  const slug = makeSlug(input.name);
  const regOpen = input.registrationOpen !== false;
  const status = regOpen ? 'registration_open' : 'registration_closed';

  return db.transaction(async (tx) => {
    const res = await tx.query<EventRecord>(
      `INSERT INTO events (
         slug, name, description, exchange_at, reveal_at, timezone,
         gift_budget, currency, image_url, status, registration_open,
         prevent_mutual_exchanges, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        slug,
        input.name.trim(),
        input.description?.trim() || null,
        exchangeAt.toISOString(),
        revealAt.toISOString(),
        tz,
        input.giftBudget ?? null,
        (input.currency || 'EGP').trim().toUpperCase(),
        input.imageUrl?.trim() || null,
        status,
        regOpen,
        Boolean(input.preventMutualExchanges),
        actorUser.id,
      ]
    );

    const created = res.rows[0];

    await tx.query(
      `INSERT INTO reveal_jobs (event_id, scheduled_for, status)
       VALUES ($1, $2, 'pending')`,
      [created.id, revealAt.toISOString()]
    );

    if (input.adminUserIds && input.adminUserIds.length > 0) {
      for (const adminId of Array.from(new Set(input.adminUserIds))) {
        await tx.query(
          `INSERT INTO event_admins (event_id, user_id, assigned_by)
           VALUES ($1, $2, $3)
           ON CONFLICT (event_id, user_id) DO NOTHING`,
          [created.id, adminId, actorUser.id]
        );
      }
    }

    await logAdminAction(
      {
        eventId: created.id,
        actorUserId: actorUser.id,
        action: 'event_created',
        targetType: 'event',
        targetId: created.id,
        metadata: { name: created.name, timezone: tz, exchangeAt: exchangeAt.toISOString() },
        ipAddress,
      },
      tx
    );

    return created;
  });
}

export async function listEventsForUser(
  user: AuthUser,
  filters?: { search?: string; status?: string }
): Promise<EventSummary[]> {
  await processDueReveals();
  const db = await ensureDbReady();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (user.role !== 'global_owner') {
    params.push(user.id);
    conditions.push(
      `EXISTS (SELECT 1 FROM event_admins ea_filter WHERE ea_filter.event_id = e.id AND ea_filter.user_id = $${params.length})`
    );
  }

  if (filters?.status && filters.status !== 'all') {
    params.push(filters.status);
    conditions.push(`e.status = $${params.length}`);
  }

  if (filters?.search && filters.search.trim().length > 0) {
    params.push(`%${filters.search.trim().toLowerCase()}%`);
    conditions.push(`(LOWER(e.name) LIKE $${params.length} OR LOWER(COALESCE(e.description, '')) LIKE $${params.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const res = await db.query<EventSummary>(
    `SELECT
       e.*,
       COALESCE((SELECT COUNT(*)::int FROM event_participants ep WHERE ep.event_id = e.id), 0) AS participant_count,
       (SELECT dr.draw_number FROM draw_runs dr WHERE dr.event_id = e.id AND dr.status = 'active' LIMIT 1) AS active_draw_number,
       COALESCE((
         SELECT COUNT(*)::int
         FROM invitation_tokens it
         JOIN draw_runs dr ON dr.id = it.draw_run_id
         WHERE it.event_id = e.id AND dr.status = 'active' AND it.redeemed_at IS NOT NULL
       ), 0) AS redeemed_count,
       COALESCE((SELECT COUNT(*)::int FROM event_admins ea WHERE ea.event_id = e.id), 0) AS admin_count
     FROM events e
     ${whereClause}
     ORDER BY e.exchange_at ASC, e.created_at DESC`,
    params
  );

  return res.rows;
}

export interface UpdateEventInput {
  name?: string;
  description?: string | null;
  exchangeDate?: string;
  exchangeTime?: string;
  timezone?: string;
  giftBudget?: number | null;
  currency?: string;
  imageUrl?: string | null;
  registrationOpen?: boolean;
  preventMutualExchanges?: boolean;
  excludedPairs?: Array<{ giverId: string; recipientId: string; bidirectional?: boolean }>;
}

export async function updateEvent(
  eventId: string,
  input: UpdateEventInput,
  actorUser: AuthUser,
  ipAddress?: string
): Promise<EventRecord> {
  const db = await ensureDbReady();

  return db.transaction(async (tx) => {
    const existingRes = await tx.query<EventRecord>(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const ev = existingRes.rows[0];
    if (!ev) {
      throw new Error('EVENT_NOT_FOUND');
    }

    const isRevealedOrCompleted = ev.status === 'revealed' || ev.status === 'completed';

    let nextExchangeAt = new Date(ev.exchange_at);
    let nextRevealAt = new Date(ev.reveal_at);
    const nextTz =
      input.timezone && isValidTimezone(input.timezone) ? input.timezone : ev.timezone;
    let scheduleChanged = false;

    if ((input.exchangeDate && input.exchangeTime) || (input.timezone && input.timezone !== ev.timezone)) {
      if (isRevealedOrCompleted) {
        throw new Error('CANNOT_EDIT_DATE_AFTER_REVEAL');
      }
      if (input.exchangeDate && input.exchangeTime) {
        nextExchangeAt = zonedWallTimeToUtc(input.exchangeDate, input.exchangeTime, nextTz);
      }
      nextRevealAt = computeRevealAt(nextExchangeAt);
      scheduleChanged = true;
    }

    let nextRegOpen = ev.registration_open;
    let nextStatus = ev.status;

    if (typeof input.registrationOpen === 'boolean' && !isRevealedOrCompleted) {
      if (ev.status !== 'drawn') {
        nextRegOpen = input.registrationOpen;
        nextStatus = input.registrationOpen ? 'registration_open' : 'registration_closed';
      }
    }

    const updatedRes = await tx.query<EventRecord>(
      `UPDATE events
       SET name = $2,
           description = $3,
           exchange_at = $4,
           reveal_at = $5,
           timezone = $6,
           gift_budget = $7,
           currency = $8,
           image_url = $9,
           registration_open = $10,
           status = $11,
           prevent_mutual_exchanges = $12,
           excluded_pairs = $13::jsonb,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        eventId,
        input.name !== undefined ? input.name.trim() : ev.name,
        input.description !== undefined ? input.description?.trim() || null : ev.description,
        nextExchangeAt.toISOString(),
        nextRevealAt.toISOString(),
        nextTz,
        input.giftBudget !== undefined ? input.giftBudget : ev.gift_budget,
        input.currency !== undefined ? input.currency.trim().toUpperCase() : ev.currency,
        input.imageUrl !== undefined ? input.imageUrl?.trim() || null : ev.image_url,
        nextRegOpen,
        nextStatus,
        input.preventMutualExchanges !== undefined
          ? input.preventMutualExchanges
          : ev.prevent_mutual_exchanges,
        JSON.stringify(input.excludedPairs ?? ev.excluded_pairs ?? []),
      ]
    );

    if (scheduleChanged) {
      await tx.query(
        `INSERT INTO reveal_jobs (event_id, scheduled_for, status, attempts, last_error, next_retry_at, updated_at)
         VALUES ($1, $2, 'pending', 0, NULL, NULL, NOW())
         ON CONFLICT (event_id) DO UPDATE
         SET scheduled_for = EXCLUDED.scheduled_for,
             status = 'pending',
             attempts = 0,
             last_error = NULL,
             next_retry_at = NULL,
             updated_at = NOW()`,
        [eventId, nextRevealAt.toISOString()]
      );
    }

    await logAdminAction(
      {
        eventId,
        actorUserId: actorUser.id,
        action: scheduleChanged ? 'event_schedule_updated' : 'event_updated',
        targetType: 'event',
        targetId: eventId,
        metadata: {
          scheduleChanged,
          exchangeAt: nextExchangeAt.toISOString(),
          revealAt: nextRevealAt.toISOString(),
        },
        ipAddress,
      },
      tx
    );

    return updatedRes.rows[0];
  });
}

export async function markEventCompleted(
  eventId: string,
  actorUser: AuthUser,
  ipAddress?: string
): Promise<EventRecord> {
  const db = await ensureDbReady();
  return db.transaction(async (tx) => {
    const res = await tx.query<EventRecord>(
      `UPDATE events
       SET status = 'completed',
           registration_open = FALSE,
           completed_at = COALESCE(completed_at, NOW()),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [eventId]
    );
    const ev = res.rows[0];
    if (!ev) throw new Error('EVENT_NOT_FOUND');

    await tx.query(
      `INSERT INTO event_history (event_id, snapshot)
       VALUES ($1, $2::jsonb)`,
      [
        eventId,
        JSON.stringify({
          type: 'event_completed',
          completedBy: actorUser.email,
          status: ev.status,
        }),
      ]
    );

    await logAdminAction(
      {
        eventId,
        actorUserId: actorUser.id,
        action: 'event_completed',
        targetType: 'event',
        targetId: eventId,
        ipAddress,
      },
      tx
    );

    return ev;
  });
}
