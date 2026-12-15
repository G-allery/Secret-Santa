import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { IBM_Plex_Sans_Arabic, Inter } from 'next/font/google';
import './globals.css';
import { getDirection, LOCALE_COOKIE_NAME, normalizeLocale, t } from '@/lib/i18n';
import { getResolvedDictionary } from '@/lib/i18n/server';
import { getRequestBaseUrl } from '@/lib/site-url';
import { SnowfallParticles } from '@/components/SnowfallParticles';
import { I18nProvider } from '@/components/I18nProvider';

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-arabic',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#14532D',
};

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const title = t('app.title', locale);
  const description = t('app.subtitle', locale);
  const baseUrl = await getRequestBaseUrl();
  const ogImageUrl = `${baseUrl}/og/home/card.png`;

  const ogTitle = 'السنة الجديدة قربت، فا ده وقت Secret Santa 🎅🏻🫰🏻';
  const ogDescription = 'اللي حابب يدخل ويلعب يخش يكتب اسمه هنا ❤️';

  return {
    metadataBase: new URL(baseUrl),
    title,
    description,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: baseUrl,
      siteName: 'Secret Santa',
      type: 'website',
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 1200,
          height: 630,
          type: 'image/png',
          alt: ogTitle,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: ogDescription,
      images: [ogImageUrl],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const dir = getDirection(locale);
  const dictionary = await getResolvedDictionary(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${ibmPlexArabic.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans text-[#1E2420] selection:bg-[#B91C1C]/20 relative">
        <SnowfallParticles />
        <div className="ss-garland-bar w-full shrink-0 relative z-30" />
        <I18nProvider locale={locale} dictionary={dictionary}>
          <div className="relative z-10 flex-1 flex flex-col">
            <div className="flex-1 flex flex-col">{children}</div>
            <footer
              className="py-2 text-center text-[11px] text-[#FBF7F0]/65 tracking-wide"
              dir="ltr"
            >
              Made by Mark .
            </footer>
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}
