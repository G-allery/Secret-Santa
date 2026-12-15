import { NextResponse } from 'next/server';
import { redeemInvitationByToken } from '@/lib/services/invitations';

export async function POST(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const result = await redeemInvitationByToken(token);

    if (result.status === 'invalid_or_revoked') {
      return NextResponse.json({ error: 'INVALID_OR_REVOKED' }, { status: 404 });
    }
    if (result.status === 'already_redeemed') {
      return NextResponse.json({ error: 'ALREADY_REDEEMED' }, { status: 409 });
    }

    const res = NextResponse.json({
      recipientName: result.recipientName,
      participantName: result.participantName,
      eventName: result.eventName,
    });

    res.cookies.set(result.cookieName, result.cookieValue, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 60,
    });

    return res;
  } catch (err) {
    console.error('POST /api/invitations/[token]/redeem error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
