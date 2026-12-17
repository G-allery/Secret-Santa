import { ensureDbReady } from '../db/init';
import type { DbClient } from '../db';
import { encryptToken, generateSecureToken, sha256Hex } from '../crypto';
import { processDueReveals } from '../reveal-scheduler';

export interface GuessResultRow {
  participantId: string;
  participantName: string;
  actualSantaName: string | null;
  guessedSantaName: string | null;
  isCorrect: boolean | null;
}

export interface EventGuessingStats {
  revealed: boolean;
  totalParticipants: number;
  submittedGuessesCount: number;
  notGuessedCount: number;
  correctGuessesCount: number | null;
  incorrectGuessesCount: number | null;
  accuracyPercentage: number | null;
  results: GuessResultRow[];
}

export type GuessPageState =
  | { state: 'invalid' }
  | {
      state: 'ready_to_guess';
      event: {
        id: string;
        name: string;
        exchangeAt: string;
        revealAt: string;
        timezone: string;
      };
      participant: {
        id: string;
        displayName: string;
      };
      candidates: Array<{ id: string; displayName: string }>;
    }
  | {
      state: 'submitted_waiting';
      event: {
        id: string;
        name: string;
        exchangeAt: string;
        revealAt: string;
        timezone: string;
      };
      participant: {
        id: string;
        displayName: string;
      };
      guessedSantaName: string;
    }
  | {
      state: 'revealed_result';
      event: {
        id: string;
        name: string;
        exchangeAt: string;
        revealAt: string;
        timezone: string;
      };
      participant: {
        id: string;
        displayName: string;
      };
      actualSantaName: string | null;
      guessedSantaName: string | null;
      hasGuessed: boolean;
      isCorrect: boolean;
    };

export async function ensureGuessingTokenForParticipant(
  eventId: string,
  participantId: string,
  tx?: DbClient
): Promise<string> {
  const client = tx ?? (await ensureDbReady());
  const existing = await client.query<{ encrypted_token: string | null }>(
    `SELECT encrypted_token FROM guessing_tokens
     WHERE event_id = $1 AND event_participant_id = $2
     LIMIT 1`,
    [eventId, participantId]
  );

  if (existing.rows[0]?.encrypted_token) {
    return existing.rows[0].encrypted_token;
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256Hex(rawToken);
  const encryptedToken = encryptToken(rawToken);

  await client.query(
    `INSERT INTO guessing_tokens (event_id, event_participant_id, token_hash, encrypted_token)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (event_id, event_participant_id) DO NOTHING`,
    [eventId, participantId, tokenHash, encryptedToken]
  );

  return encryptedToken;
}

export async function ensureGuessingTokensForEvent(eventId: string, tx?: DbClient): Promise<void> {
  const client = tx ?? (await ensureDbReady());
  const partsRes = await client.query<{ id: string }>(
    `SELECT ep.id
     FROM event_participants ep
     LEFT JOIN guessing_tokens gt
       ON gt.event_id = ep.event_id AND gt.event_participant_id = ep.id
     WHERE ep.event_id = $1 AND gt.id IS NULL`,
    [eventId]
  );

  for (const row of partsRes.rows) {
    await ensureGuessingTokenForParticipant(eventId, row.id, client);
  }
}

export async function getGuessPageStateByToken(rawToken: string): Promise<GuessPageState> {
  const db = await ensureDbReady();
  const tokenHash = sha256Hex(rawToken);

  const tokRes = await db.query<{
    event_id: string;
    event_participant_id: string;
    event_name: string;
    exchange_at: string;
    reveal_at: string;
    timezone: string;
    status: string;
    revealed_at: string | null;
    participant_name: string;
  }>(
    `SELECT
       gt.event_id,
       gt.event_participant_id,
       e.name AS event_name,
       e.exchange_at,
       e.reveal_at,
       e.timezone,
       e.status,
       e.revealed_at,
       ep.display_name AS participant_name
     FROM guessing_tokens gt
     JOIN events e ON e.id = gt.event_id
     JOIN event_participants ep ON ep.id = gt.event_participant_id
     WHERE gt.token_hash = $1
     LIMIT 1`,
    [tokenHash]
  );

  const row = tokRes.rows[0];
  if (!row) {
    return { state: 'invalid' };
  }

  // Run due reveal check in case reveal_at has passed
  await processDueReveals(row.event_id);

  const evFreshRes = await db.query<{
    status: string;
    revealed_at: string | null;
    exchange_at: string;
    reveal_at: string;
    timezone: string;
    name: string;
  }>(
    `SELECT status, revealed_at, exchange_at, reveal_at, timezone, name
     FROM events WHERE id = $1 LIMIT 1`,
    [row.event_id]
  );
  const ev = evFreshRes.rows[0];
  if (!ev) return { state: 'invalid' };

  const eventSummary = {
    id: row.event_id,
    name: ev.name,
    exchangeAt: ev.exchange_at,
    revealAt: ev.reveal_at,
    timezone: ev.timezone,
  };
  const participant = {
    id: row.event_participant_id,
    displayName: row.participant_name,
  };

  // Official reveal ONLY counts if revealed_at is set (never merely marked completed without reveal)
  const isOfficiallyRevealed =
    (ev.status === 'revealed' || ev.status === 'completed') && ev.revealed_at !== null;

  const guessRes = await db.query<{
    guessed_santa_participant_id: string;
    guessed_name: string;
  }>(
    `SELECT pg.guessed_santa_participant_id, g.display_name AS guessed_name
     FROM participant_guesses pg
     JOIN event_participants g ON g.id = pg.guessed_santa_participant_id
     WHERE pg.event_id = $1 AND pg.guesser_participant_id = $2
     LIMIT 1`,
    [row.event_id, row.event_participant_id]
  );
  const existingGuess = guessRes.rows[0] ?? null;

  if (!isOfficiallyRevealed) {
    if (existingGuess) {
      return {
        state: 'submitted_waiting',
        event: eventSummary,
        participant,
        guessedSantaName: existingGuess.guessed_name,
      };
    }

    // Eligible candidates in the SAME event excluding themselves
    const candidatesRes = await db.query<{ id: string; display_name: string }>(
      `SELECT id, display_name
       FROM event_participants
       WHERE event_id = $1 AND id <> $2
       ORDER BY display_name ASC`,
      [row.event_id, row.event_participant_id]
    );

    return {
      state: 'ready_to_guess',
      event: eventSummary,
      participant,
      candidates: candidatesRes.rows.map((c) => ({ id: c.id, displayName: c.display_name })),
    };
  }

  // After official reveal: compare against the participant's LATEST valid assignment
  // (where recipient_participant_id = participant.id -> giver is their actual Secret Santa)
  const actualRes = await db.query<{
    giver_participant_id: string;
    santa_name: string;
  }>(
    `SELECT a.giver_participant_id, santa.display_name AS santa_name
     FROM assignments a
     JOIN draw_runs dr ON dr.id = a.draw_run_id
     JOIN event_participants santa ON santa.id = a.giver_participant_id
     WHERE a.event_id = $1
       AND dr.status = 'active'
       AND a.recipient_participant_id = $2
     LIMIT 1`,
    [row.event_id, row.event_participant_id]
  );
  const actualSanta = actualRes.rows[0] ?? null;

  const isCorrect =
    Boolean(existingGuess && actualSanta) &&
    existingGuess!.guessed_santa_participant_id === actualSanta!.giver_participant_id;

  return {
    state: 'revealed_result',
    event: eventSummary,
    participant,
    actualSantaName: actualSanta?.santa_name ?? null,
    guessedSantaName: existingGuess?.guessed_name ?? null,
    hasGuessed: Boolean(existingGuess),
    isCorrect,
  };
}

export type SubmitGuessResult =
  | { status: 'created'; guessedSantaName: string }
  | { status: 'invalid_token' }
  | { status: 'already_guessed' }
  | { status: 'guessing_closed' }
  | { status: 'cannot_guess_self' }
  | { status: 'invalid_candidate' };

export async function submitParticipantGuess(
  rawToken: string,
  guessedSantaParticipantId: string
): Promise<SubmitGuessResult> {
  const db = await ensureDbReady();
  const tokenHash = sha256Hex(rawToken);

  return db.transaction(async (tx) => {
    const tokRes = await tx.query<{
      event_id: string;
      event_participant_id: string;
      status: string;
      revealed_at: string | null;
    }>(
      `SELECT gt.event_id, gt.event_participant_id, e.status, e.revealed_at
       FROM guessing_tokens gt
       JOIN events e ON e.id = gt.event_id
       WHERE gt.token_hash = $1
       FOR UPDATE OF gt`,
      [tokenHash]
    );

    const tok = tokRes.rows[0];
    if (!tok) return { status: 'invalid_token' };

    const isOfficiallyRevealed =
      (tok.status === 'revealed' || tok.status === 'completed') && tok.revealed_at !== null;
    if (isOfficiallyRevealed) {
      return { status: 'guessing_closed' };
    }

    if (guessedSantaParticipantId === tok.event_participant_id) {
      return { status: 'cannot_guess_self' };
    }

    const candRes = await tx.query<{ id: string; display_name: string }>(
      `SELECT id, display_name FROM event_participants
       WHERE id = $1 AND event_id = $2
       LIMIT 1`,
      [guessedSantaParticipantId, tok.event_id]
    );
    const candidate = candRes.rows[0];
    if (!candidate) {
      return { status: 'invalid_candidate' };
    }

    const existingRes = await tx.query<{ id: string }>(
      `SELECT id FROM participant_guesses
       WHERE event_id = $1 AND guesser_participant_id = $2
       LIMIT 1`,
      [tok.event_id, tok.event_participant_id]
    );
    if (existingRes.rows.length > 0) {
      return { status: 'already_guessed' };
    }

    await tx.query(
      `INSERT INTO participant_guesses (event_id, guesser_participant_id, guessed_santa_participant_id)
       VALUES ($1, $2, $3)`,
      [tok.event_id, tok.event_participant_id, candidate.id]
    );

    return { status: 'created', guessedSantaName: candidate.display_name };
  });
}

/**
 * Returns aggregate guessing statistics (and full comparison rows ONLY after official reveal).
 * Never exposes individual guesses or correctness counts before revealed_at is set.
 */
export async function getEventGuessingStatsAndResults(
  eventId: string,
  isOfficiallyRevealed: boolean
): Promise<EventGuessingStats> {
  const db = await ensureDbReady();

  const countsRes = await db.query<{ total_participants: number; submitted_guesses: number }>(
    `SELECT
       (SELECT COUNT(*)::int FROM event_participants WHERE event_id = $1) AS total_participants,
       (SELECT COUNT(*)::int FROM participant_guesses WHERE event_id = $1) AS submitted_guesses`,
    [eventId]
  );

  const totalParticipants = countsRes.rows[0]?.total_participants ?? 0;
  const submittedGuessesCount = countsRes.rows[0]?.submitted_guesses ?? 0;
  const notGuessedCount = Math.max(0, totalParticipants - submittedGuessesCount);

  if (!isOfficiallyRevealed) {
    return {
      revealed: false,
      totalParticipants,
      submittedGuessesCount,
      notGuessedCount,
      correctGuessesCount: null,
      incorrectGuessesCount: null,
      accuracyPercentage: null,
      results: [],
    };
  }

  const rowsRes = await db.query<{
    participant_id: string;
    participant_name: string;
    actual_santa_id: string | null;
    actual_santa_name: string | null;
    guessed_santa_id: string | null;
    guessed_santa_name: string | null;
  }>(
    `SELECT
       ep.id AS participant_id,
       ep.display_name AS participant_name,
       santa.id AS actual_santa_id,
       santa.display_name AS actual_santa_name,
       guessed.id AS guessed_santa_id,
       guessed.display_name AS guessed_santa_name
     FROM event_participants ep
     LEFT JOIN draw_runs dr
       ON dr.event_id = ep.event_id AND dr.status = 'active'
     LEFT JOIN assignments a
       ON a.event_id = ep.event_id
      AND a.draw_run_id = dr.id
      AND a.recipient_participant_id = ep.id
     LEFT JOIN event_participants santa
       ON santa.id = a.giver_participant_id
     LEFT JOIN participant_guesses pg
       ON pg.event_id = ep.event_id AND pg.guesser_participant_id = ep.id
     LEFT JOIN event_participants guessed
       ON guessed.id = pg.guessed_santa_participant_id
     WHERE ep.event_id = $1
     ORDER BY ep.display_name ASC`,
    [eventId]
  );

  let correctGuessesCount = 0;
  let incorrectGuessesCount = 0;

  const results: GuessResultRow[] = rowsRes.rows.map((r) => {
    let isCorrect: boolean | null = null;
    if (r.guessed_santa_id && r.actual_santa_id) {
      isCorrect = r.guessed_santa_id === r.actual_santa_id;
      if (isCorrect) correctGuessesCount += 1;
      else incorrectGuessesCount += 1;
    }
    return {
      participantId: r.participant_id,
      participantName: r.participant_name,
      actualSantaName: r.actual_santa_name,
      guessedSantaName: r.guessed_santa_name,
      isCorrect,
    };
  });

  const totalEvaluated = correctGuessesCount + incorrectGuessesCount;
  const accuracyPercentage =
    totalEvaluated > 0 ? Math.round((correctGuessesCount / totalEvaluated) * 100) : 0;

  return {
    revealed: true,
    totalParticipants,
    submittedGuessesCount,
    notGuessedCount,
    correctGuessesCount,
    incorrectGuessesCount,
    accuracyPercentage,
    results,
  };
}
