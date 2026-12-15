import { ensureDbReady } from '../db/init';
import { logAdminAction } from '../audit';

export interface EventParticipantRecord {
  id: string;
  event_id: string;
  participant_id: string | null;
  first_name: string;
  last_name: string;
  display_name: string;
  normalized_name: string;
  clarification_note: string | null;
  duplicate_flagged: boolean;
  source: 'self_registered' | 'admin_added';
  registered_at: string;
  updated_at: string;
}

export function normalizeNamePart(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

export function normalizeFullName(firstName: string, lastName: string): string {
  return `${normalizeNamePart(firstName)} ${normalizeNamePart(lastName)}`.trim();
}

export interface RegisterParticipantInput {
  eventId: string;
  firstName: string;
  lastName: string;
  clarificationNote?: string | null;
  confirmDuplicate?: boolean;
  clientFingerprint?: string | null;
  deviceSignature?: string | null;
  source: 'self_registered' | 'admin_added';
  actorUserId?: string | null;
  ipAddress?: string | null;
}

export async function isDeviceAlreadyRegistered(
  eventId: string,
  clientFingerprint?: string | null,
  deviceSignature?: string | null
): Promise<boolean> {
  if (!clientFingerprint && !deviceSignature) return false;
  const db = await ensureDbReady();
  const res = await db.query<{ id: string }>(
    `SELECT id FROM event_participants
     WHERE event_id = $1
       AND (
         ($2::text IS NOT NULL AND client_fingerprint = $2)
         OR ($3::text IS NOT NULL AND device_signature = $3)
       )
     LIMIT 1`,
    [eventId, clientFingerprint ?? null, deviceSignature ?? null]
  );
  return res.rows.length > 0;
}

export type RegisterParticipantResult =
  | { status: 'created'; participant: EventParticipantRecord }
  | { status: 'duplicate_needs_clarification'; existingDisplayName: string }
  | { status: 'already_registered_device' }
  | { status: 'registration_closed' };

export async function registerEventParticipant(
  input: RegisterParticipantInput
): Promise<RegisterParticipantResult> {
  const db = await ensureDbReady();
  const first = input.firstName.trim().replace(/\s+/g, ' ');
  const last = input.lastName.trim().replace(/\s+/g, ' ');
  const note = input.clarificationNote?.trim() || null;
  const displayName = note ? `${first} ${last} (${note})` : `${first} ${last}`;
  const normalized = normalizeFullName(first, last);

  return db.transaction(async (tx) => {
    const evRes = await tx.query<{
      id: string;
      status: string;
      registration_open: boolean;
    }>(`SELECT id, status, registration_open FROM events WHERE id = $1 FOR UPDATE`, [
      input.eventId,
    ]);
    const ev = evRes.rows[0];
    if (!ev) throw new Error('EVENT_NOT_FOUND');

    if (input.source === 'self_registered') {
      if (!ev.registration_open || ev.status === 'drawn' || ev.status === 'revealed' || ev.status === 'completed') {
        return { status: 'registration_closed' };
      }

      if (input.clientFingerprint || input.deviceSignature) {
        const deviceDup = await tx.query<{ id: string }>(
          `SELECT id FROM event_participants
           WHERE event_id = $1
             AND (
               ($2::text IS NOT NULL AND client_fingerprint = $2)
               OR ($3::text IS NOT NULL AND device_signature = $3)
             )
           LIMIT 1`,
          [input.eventId, input.clientFingerprint ?? null, input.deviceSignature ?? null]
        );
        if (deviceDup.rows.length > 0) {
          return { status: 'already_registered_device' };
        }
      }
    }

    const nameMatches = await tx.query<{ id: string; display_name: string }>(
      `SELECT id, display_name FROM event_participants
       WHERE event_id = $1 AND normalized_name = $2`,
      [input.eventId, normalized]
    );

    const hasSameName = nameMatches.rows.length > 0;
    if (hasSameName && input.source === 'self_registered' && !input.confirmDuplicate) {
      return {
        status: 'duplicate_needs_clarification',
        existingDisplayName: nameMatches.rows[0].display_name,
      };
    }

    // Create an optional reusable participant profile record (never auto-merged across events)
    const profileRes = await tx.query<{ id: string }>(
      `INSERT INTO participants (first_name, last_name, full_name, normalized_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [first, last, `${first} ${last}`, normalized]
    );

    const inserted = await tx.query<EventParticipantRecord>(
      `INSERT INTO event_participants (
         event_id, participant_id, first_name, last_name, display_name,
         normalized_name, clarification_note, duplicate_flagged, source, client_fingerprint, device_signature
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        input.eventId,
        profileRes.rows[0].id,
        first,
        last,
        displayName,
        normalized,
        note,
        hasSameName,
        input.source,
        input.clientFingerprint ?? null,
        input.deviceSignature ?? null,
      ]
    );

    if (hasSameName) {
      await tx.query(
        `UPDATE event_participants
         SET duplicate_flagged = TRUE, updated_at = NOW()
         WHERE event_id = $1 AND normalized_name = $2`,
        [input.eventId, normalized]
      );
    }

    if (input.source === 'admin_added') {
      await logAdminAction(
        {
          eventId: input.eventId,
          actorUserId: input.actorUserId ?? null,
          action: 'participant_added_manually',
          targetType: 'event_participant',
          targetId: inserted.rows[0].id,
          metadata: { displayName, duplicateFlagged: hasSameName },
          ipAddress: input.ipAddress ?? null,
        },
        tx
      );
    }

    return { status: 'created', participant: inserted.rows[0] };
  });
}
