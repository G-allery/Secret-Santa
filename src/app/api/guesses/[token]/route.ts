import { NextResponse } from 'next/server';
import { getGuessPageStateByToken, submitParticipantGuess } from '@/lib/services/guesses';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const state = await getGuessPageStateByToken(token);
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const body = await request.json().catch(() => ({}));
    const guessedSantaParticipantId =
      typeof body.guessedSantaParticipantId === 'string'
        ? body.guessedSantaParticipantId.trim()
        : '';

    if (!guessedSantaParticipantId) {
      return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
    }

    const result = await submitParticipantGuess(token, guessedSantaParticipantId);

    if (result.status === 'invalid_token') {
      return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 404 });
    }
    if (result.status === 'guessing_closed') {
      return NextResponse.json({ error: 'GUESSING_CLOSED' }, { status: 409 });
    }
    if (result.status === 'already_guessed') {
      return NextResponse.json({ error: 'ALREADY_GUESSED' }, { status: 409 });
    }
    if (result.status === 'cannot_guess_self' || result.status === 'invalid_candidate') {
      return NextResponse.json({ error: result.status.toUpperCase() }, { status: 400 });
    }

    // Never return correctness or actual assignments before reveal!
    return NextResponse.json(
      { guessedSantaName: result.guessedSantaName },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('POST /api/guesses/[token] error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
