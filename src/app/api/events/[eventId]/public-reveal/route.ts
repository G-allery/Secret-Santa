import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { resolveEventRow } from '@/lib/auth';
import { processDueReveals } from '@/lib/reveal-scheduler';
import type { EventRecord } from '@/lib/services/events';
import { getEventGuessingStatsAndResults } from '@/lib/services/guesses';

export async function GET(
  _request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const { eventId: idOrSlug } = await context.params;
  const resolved = await resolveEventRow<EventRecord>(idOrSlug);
  if (!resolved) {
    return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
  }

  // Trigger automatic reveal check if scheduled time has arrived
  await processDueReveals(resolved.id);

  const db = await ensureDbReady();
  const evRes = await db.query<EventRecord>(`SELECT * FROM events WHERE id = $1 LIMIT 1`, [
    resolved.id,
  ]);
  const event = evRes.rows[0];
  if (!event) {
    return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
  }

  const isPublished =
    (event.status === 'revealed' || event.status === 'completed') && event.revealed_at !== null;

  if (!isPublished) {
    return NextResponse.json(
      {
        revealed: false,
        event: {
          id: event.id,
          slug: event.slug,
          name: event.name,
          exchange_at: event.exchange_at,
          reveal_at: event.reveal_at,
          timezone: event.timezone,
          status: event.status,
        },
      },
      { status: 403 }
    );
  }

  const pairsRes = await db.query<{ giver: string; recipient: string }>(
    `SELECT g.display_name AS giver, r.display_name AS recipient
     FROM assignments a
     JOIN draw_runs dr ON dr.id = a.draw_run_id
     JOIN event_participants g ON g.id = a.giver_participant_id
     JOIN event_participants r ON r.id = a.recipient_participant_id
     WHERE a.event_id = $1 AND dr.status = 'active'
     ORDER BY g.display_name ASC`,
    [event.id]
  );

  const guessingStats = await getEventGuessingStatsAndResults(event.id, true);

  return NextResponse.json({
    revealed: true,
    event: {
      id: event.id,
      slug: event.slug,
      name: event.name,
      description: event.description,
      exchange_at: event.exchange_at,
      reveal_at: event.reveal_at,
      revealed_at: event.revealed_at,
      completed_at: event.completed_at,
      timezone: event.timezone,
      gift_budget: event.gift_budget,
      currency: event.currency,
      status: event.status,
    },
    assignments: pairsRes.rows,
    guessResults: guessingStats.results,
  });
}
