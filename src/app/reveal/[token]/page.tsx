import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { getInvitationStateByToken } from '@/lib/services/invitations';
import { PrivateInviteClient } from '@/components/PrivateInviteClient';

export const metadata: Metadata = {
  title: '🎁 دعوتك السرية لسيكرت سانتا جاهزة! | Your Secret Santa Invite',
  description:
    'افتح رابط دعوتك الخاص لما تكون لوحدك عشان تعرف هتجيب هدية لمين 🎄 | Open your private one-time invite when nobody is looking to reveal your match!',
  openGraph: {
    title: '🎁 دعوتك السرية لسيكرت سانتا جاهزة! | Secret Santa Match',
    description:
      'رابط خاص لمرة واحدة — اضغط عشان تلعب وتكتشف الشخص اللي هتجيبلُه هديتك! 🎅',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '🎁 Secret Santa Private Invitation',
    description: 'Open your private one-time Secret Santa invite to reveal your match!',
  },
};

export default async function PrivateRevealPage(context: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await context.params;
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

  const initialState = await getInvitationStateByToken(
    token,
    (cookieName) => cookieStore.get(cookieName)?.value
  );

  return <PrivateInviteClient locale={locale} token={token} initialState={initialState} />;
}
