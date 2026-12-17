import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { getRequestBaseUrl } from '@/lib/site-url';
import { getGuessPageStateByToken } from '@/lib/services/guesses';
import { GuessClient } from '@/components/GuessClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata(context: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await context.params;
  const baseUrl = await getRequestBaseUrl();
  const pageUrl = `${baseUrl}/guess/${encodeURIComponent(token)}`;
  const ogImageUrl = `${baseUrl}/og/guess/card.png`;
  const title = 'مين السيكريت سانتا بتاعك؟ 👀🎅🏻';
  const description = 'يلا نشوف هتعرف تخمّن مين اللي جابلك الهدية ولا لأ ❤️';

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

export default async function GuessPage(context: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await context.params;
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

  const initialState = await getGuessPageStateByToken(token);

  return <GuessClient locale={locale} token={token} initialState={initialState} />;
}
