import { NextResponse } from 'next/server';
import { getInvitationStateByToken } from '@/lib/services/invitations';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const state = await getInvitationStateByToken(token);
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
  });
}
