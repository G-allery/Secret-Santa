import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getInvitationStateByToken } from '@/lib/services/invitations';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cookieStore = await cookies();
  const state = await getInvitationStateByToken(token, (name) => cookieStore.get(name)?.value);
  return NextResponse.json(state);
}
