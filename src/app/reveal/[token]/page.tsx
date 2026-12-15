import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { getInvitationStateByToken } from '@/lib/services/invitations';
import { getRequestBaseUrl } from '@/lib/site-url';
import { PrivateInviteClient } from '@/components/PrivateInviteClient';

export async function generateMetadata(context: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await context.params;
  const baseUrl = await getRequestBaseUrl();
  const pageUrl = `${baseUrl}/reveal/${encodeURIComponent(token)}`;
  const ogImageUrl = `${baseUrl}/og/play/card.png`;
  const title = '🎁 دعوتك السرية لسيكرت سانتا جاهزة! | Your Secret Santa Invite';
  const description =
    'افتح رابط دعوتك الخاص لما تكون لوحدك عشان تعرف هتجيب هدية لمين 🎄 | Open your private one-time invite when nobody is looking to reveal your match!';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: 'Secret Santa',
      type: 'website',
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 1200,
          height: 630,
          type: 'image/png',
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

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
